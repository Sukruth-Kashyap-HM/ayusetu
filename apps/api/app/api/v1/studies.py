from __future__ import annotations

import base64
import io
import json
from datetime import datetime, timezone

import cv2
import numpy as np
import pydicom
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.core.audit import record_audit_event
from app.db.models import Study
from app.db.session import get_db

router = APIRouter(prefix="/api/v1/studies", tags=["studies"])


def _study_to_dict(s: Study) -> dict:
    return {
        "id": s.id,
        "facilityId": s.facility_id or "local-facility",
        "patientRef": s.patient_ref,
        "studyInstanceUid": s.study_instance_uid,
        "modalitySummary": [m for m in s.modality_summary.split(",") if m],
        "bodyPart": s.body_part,
        "studyDate": s.study_date.isoformat(),
        "description": s.description,
        "seriesCount": s.series_count,
        "instanceCount": s.instance_count,
        "totalBytes": s.total_bytes,
        "status": s.status,
        "validationWarnings": json.loads(s.validation_warnings_json or "[]"),
        "series": json.loads(s.series_json or "[]"),
    }


@router.get("")
def list_studies(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(Study).filter(Study.owner_id == ctx.user.id).order_by(Study.study_date.desc()).all()
    return [_study_to_dict(r) for r in rows]


@router.post("/import", status_code=201)
async def import_study(
    files: list[UploadFile] = File(...),
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one DICOM file.")

    warnings: list[str] = []
    modalities: set[str] = set()
    series_map: dict[str, dict] = {}
    study_uid: str | None = None
    body_part: str | None = None
    study_desc = "Imported DICOM Study"
    patient_ref = "PSEUDO-LOCAL"
    total_bytes = 0
    instance_count = 0

    for up in files:
        raw = await up.read()
        total_bytes += len(raw)
        try:
            ds = pydicom.dcmread(io.BytesIO(raw), force=False)
        except Exception:
            raise HTTPException(status_code=400, detail=f"File '{up.filename}' is not a valid DICOM Part 10 object.")

        suid = str(getattr(ds, "StudyInstanceUID", "") or "")
        ser_uid = str(getattr(ds, "SeriesInstanceUID", "") or "")
        sop_uid = str(getattr(ds, "SOPInstanceUID", "") or "")
        mod = str(getattr(ds, "Modality", "") or "OT")
        if not suid or not sop_uid:
            warnings.append(f"Missing StudyInstanceUID or SOPInstanceUID in {up.filename}.")
        if not study_uid and suid:
            study_uid = suid
        if getattr(ds, "BodyPartExamined", None):
            body_part = str(ds.BodyPartExamined)
        if getattr(ds, "StudyDescription", None):
            study_desc = str(ds.StudyDescription)
        if getattr(ds, "PatientID", None):
            patient_ref = str(ds.PatientID)[:32]
        modalities.add(mod)
        instance_count += 1

        key = ser_uid or f"series-{mod}"
        if key not in series_map:
            series_map[key] = {
                "id": key,
                "seriesInstanceUid": ser_uid or key,
                "modality": mod,
                "description": str(getattr(ds, "SeriesDescription", f"{mod} Series")),
                "instanceCount": 0,
            }
        series_map[key]["instanceCount"] += 1

    if not body_part:
        warnings.append("Missing optional tag: BodyPartExamined")

    st = Study(
        owner_id=ctx.user.id,
        patient_ref=patient_ref,
        study_instance_uid=study_uid or f"1.2.826.0.1.3680043.8.498.{int(datetime.now(timezone.utc).timestamp())}",
        modality_summary=",".join(sorted(modalities)) or "OT",
        body_part=body_part,
        description=study_desc,
        series_count=max(1, len(series_map)),
        instance_count=instance_count,
        total_bytes=total_bytes,
        status="warnings" if warnings else "complete",
        validation_warnings_json=json.dumps(warnings),
        series_json=json.dumps(list(series_map.values())),
    )
    db.add(st)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="study.import", resource_type="study", resource_id=st.id, request_id=ctx.request_id)
    return _study_to_dict(st)


@router.get("/{study_id}")
def get_study(study_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    st = db.query(Study).filter(Study.id == study_id).first()
    if not st:
        raise HTTPException(status_code=404, detail="Study not found.")
    if st.owner_id != ctx.user.id:
        record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="study.read_denied", resource_type="study", resource_id=study_id, outcome="denied", request_id=ctx.request_id)
        raise HTTPException(status_code=403, detail="Cross-user / cross-facility study access denied.")
    return _study_to_dict(st)


@router.post("/preview-dicom")
async def preview_dicom_slice(file: UploadFile = File(...), ctx: AuthContext | None = Depends(get_optional_auth)):
    """Extract normalized 8-bit PNG pixels + DICOM metadata from an uploaded .dcm slice."""
    raw = await file.read()
    try:
        ds = pydicom.dcmread(io.BytesIO(raw), force=True)
        arr = ds.pixel_array.astype(np.float32)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to decode DICOM pixel data: {exc}")

    # Handle multi-frame / RGB safely by choosing middle slice when 3D grayscale
    if arr.ndim == 3 and arr.shape[-1] not in {3, 4}:
        arr = arr[arr.shape[0] // 2]
    slope = float(getattr(ds, "RescaleSlope", 1.0) or 1.0)
    intercept = float(getattr(ds, "RescaleIntercept", 0.0) or 0.0)
    arr = arr * slope + intercept

    lo, hi = float(np.percentile(arr, 1)), float(np.percentile(arr, 99))
    if hi <= lo:
        lo, hi = float(arr.min()), float(arr.max())
    scaled = np.clip((arr - lo) / max(1e-5, hi - lo), 0.0, 1.0) * 255.0
    if str(getattr(ds, "PhotometricInterpretation", "")) == "MONOCHROME1":
        scaled = 255.0 - scaled
    u8 = scaled.astype(np.uint8)
    ok, png_buf = cv2.imencode(".png", u8)
    if not ok:
        raise HTTPException(status_code=500, detail="Failed to encode DICOM preview PNG.")

    h, w = u8.shape[:2]
    return {
        "filename": file.filename or "slice.dcm",
        "pngBase64": base64.b64encode(png_buf.tobytes()).decode("ascii"),
        "width": w,
        "height": h,
        "modality": str(getattr(ds, "Modality", "OT") or "OT"),
        "studyDescription": str(getattr(ds, "StudyDescription", "DICOM Slice") or "DICOM Slice"),
        "seriesDescription": str(getattr(ds, "SeriesDescription", "") or ""),
        "bodyPart": str(getattr(ds, "BodyPartExamined", "") or ""),
        "studyInstanceUid": str(getattr(ds, "StudyInstanceUID", "") or ""),
        "patientRef": str(getattr(ds, "PatientID", "PSEUDO") or "PSEUDO")[:32],
    }
