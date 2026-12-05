from __future__ import annotations

import base64
import io
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.api.v1.documents import save_encrypted_document
from app.core.audit import record_audit_event
from app.db.models import AIJob
from app.db.session import get_db

ROOT_DIR = Path(__file__).resolve().parents[4]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

router = APIRouter(prefix="/api/v1", tags=["ai"])

AI_DISCLAIMER = "AI-assisted research output - requires qualified professional review. Not a diagnosis, rule-out, triage or treatment recommendation."


class AIJobCreateBody(BaseModel):
    task: str = Field(pattern="^(wound_segmentation|cxr_classification|image_quality|modality_routing|document_ocr|grounded_summary)$")
    input_ref: str = Field(min_length=1, max_length=255)
    model_id: str | None = None


class PDFReportBody(BaseModel):
    title: str = Field(default="AYUSETHU AI Research Analysis Report", max_length=160)
    input_ref: str = Field(min_length=1, max_length=255)
    model_id: str = Field(default="ayusethu-cv-quality")
    model_version: str = Field(default="1.0.0")
    task_name: str = Field(default="image_quality")
    findings: list[str] = Field(default_factory=list)
    quality_warnings: list[str] = Field(default_factory=list)
    uncertainty_note: str = Field(default="Research prototype output; requires qualified clinical review.")


def _evaluate_image_quality(raw: bytes) -> dict:
    arr = np.frombuffer(raw, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return {"valid": False, "warnings": ["Could not decode image bytes."], "blurScore": 0.0, "brightness": 0.0, "width": 0, "height": 0}
    h, w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))
    warnings: list[str] = []
    if w < 320 or h < 240:
        warnings.append(f"Low resolution ({w}x{h}); capture closer to subject.")
    if blur < 45.0:
        warnings.append(f"Motion or focus blur detected (Laplacian variance={blur:.1f}).")
    if brightness < 45.0:
        warnings.append("Image is underexposed; retake in brighter diffuse light.")
    elif brightness > 225.0:
        warnings.append("Image is overexposed; avoid direct glare.")
    return {
        "valid": len(warnings) == 0,
        "warnings": warnings,
        "blurScore": round(blur, 2),
        "brightness": round(brightness, 2),
        "width": w,
        "height": h,
    }


@router.get("/models")
def list_models():
    return [
        {
            "modelId": "ayusethu-cv-quality",
            "version": "1.0.0",
            "task": "image_quality",
            "status": "ready",
            "description": "OpenCV Laplacian blur, brightness, resolution & pre-check pipeline",
        },
        {
            "modelId": "ayusethu-wound-unet",
            "version": "0.1.0",
            "task": "wound_segmentation",
            "status": "blocked_by_dataset_access",
            "description": "PyTorch U-Net architecture ready; requires trained checkpoint from licensed wound dataset",
        },
        {
            "modelId": "ayusethu-cxr-densenet121",
            "version": "0.1.0",
            "task": "cxr_classification",
            "status": "blocked_by_dataset_access",
            "description": "DenseNet-121 + Grad-CAM pipeline ready; requires validated CXR dataset checkpoint",
        },
        {
            "modelId": "google/medgemma-2-e4b-it",
            "version": "2-e4b",
            "task": "grounded_summary",
            "status": "blocked_by_credentials",
            "description": "Requires HF_TOKEN + HAI-DEF licence or Vertex AI endpoint",
        },
    ]


@router.post("/wound/analyse")
async def analyse_wound(
    file: UploadFile | None = File(default=None),
    photo_ref: str = Form(default=""),
    location: str = Form(default=""),
    scale_reference: bool = Form(default=False),
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    quality = {"valid": False, "warnings": ["No image file uploaded for OpenCV quality inspection."], "blurScore": 0.0, "brightness": 0.0, "width": 0, "height": 0}
    if file is not None:
        raw = await file.read()
        quality = _evaluate_image_quality(raw)

    warnings = list(quality["warnings"])
    if not scale_reference:
        warnings.append("No calibrated scale reference confirmed — physical wound area is not estimated.")

    ckpt_path = ROOT_DIR / "checkpoints" / "wound_unet.pt"
    has_weights = ckpt_path.exists()
    if not has_weights:
        warnings.append("Trained WoundLens U-Net weights are not present (blocked by dataset access). Returning OpenCV technical quality evaluation only — no segmentation mask fabricated.")

    result = {
        "jobId": f"wound-{int(datetime.now(timezone.utc).timestamp())}",
        "modelId": "ayusethu-cv-quality" if not has_weights else "ayusethu-wound-unet",
        "modelVersion": "1.0.0",
        "taskName": "wound_segmentation",
        "inputRef": photo_ref or (file.filename if file else "unknown"),
        "preprocessingVersion": "opencv-v1",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": "succeeded" if has_weights else "model_unavailable",
        "findings": [
            {"label": f"OpenCV technical quality: {'acceptable' if quality['valid'] else 'retake suggested'} (blur={quality['blurScore']}, brightness={quality['brightness']})"}
        ],
        "outputArtifacts": [],
        "qualityWarnings": warnings,
        "disclaimer": AI_DISCLAIMER,
        "measurements": {"scaleReferenceDetected": scale_reference},
    }
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="wound.analyse", resource_type="ai", resource_id=result["jobId"], request_id=ctx.request_id)
    return result


@router.post("/ai/jobs", status_code=201)
def create_ai_job(body: AIJobCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    model_id = body.model_id or f"ayusethu-{body.task}"
    payload = {
        "jobId": "",
        "modelId": model_id,
        "modelVersion": "0.1.0",
        "taskName": body.task,
        "inputRef": body.input_ref,
        "preprocessingVersion": "v1",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": "model_unavailable",
        "findings": [],
        "outputArtifacts": [],
        "qualityWarnings": [f"Model weights or external endpoint for '{model_id}' are not configured in this environment. No diagnostic findings fabricated."],
        "disclaimer": AI_DISCLAIMER,
    }
    job = AIJob(
        user_id=ctx.user.id,
        task_name=body.task,
        model_id=model_id,
        model_version="0.1.0",
        input_ref=body.input_ref,
        status="model_unavailable",
        result_json=json.dumps(payload),
    )
    db.add(job)
    db.commit()
    payload["jobId"] = job.id
    job.result_json = json.dumps(payload)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="ai_job.create", resource_type="ai_job", resource_id=job.id, request_id=ctx.request_id)
    return {"jobId": job.id, "status": job.status}


@router.get("/ai/jobs/{job_id}")
def get_ai_job(job_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    job = db.query(AIJob).filter(AIJob.id == job_id, AIJob.user_id == ctx.user.id).first()
    if not job:
        raise HTTPException(status_code=404, detail="AI job not found.")
    return json.loads(job.result_json)


@router.post("/reports/pdf")
def generate_pdf_report(body: PDFReportBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    w, h = A4
    y = h - 54
    c.setFont("Helvetica-Bold", 16)
    c.drawString(48, y, "AYUSETHU — AI-Assisted Research Report")
    y -= 20
    c.setFont("Helvetica", 9)
    c.drawString(48, y, AI_DISCLAIMER)
    y -= 26
    c.setFont("Helvetica-Bold", 11)
    c.drawString(48, y, f"Report Title: {body.title}")
    y -= 18
    c.setFont("Helvetica", 10)
    for line in [
        f"Generated At (UTC): {datetime.now(timezone.utc).isoformat()}",
        f"Authorised User: {ctx.user.display_name} ({ctx.user.email})",
        f"Input Reference: {body.input_ref}",
        f"Model / Version: {body.model_id} ({body.model_version})",
        f"Task: {body.task_name}",
        f"Uncertainty: {body.uncertainty_note}",
    ]:
        c.drawString(48, y, line[:95])
        y -= 16

    y -= 10
    c.setFont("Helvetica-Bold", 11)
    c.drawString(48, y, "Recorded Findings:")
    y -= 16
    c.setFont("Helvetica", 10)
    for f in (body.findings or ["No automated diagnostic findings generated (research model unavailable or quality-check only)."]):
        c.drawString(58, y, f"- {f[:88]}")
        y -= 15

    if body.quality_warnings:
        y -= 10
        c.setFont("Helvetica-Bold", 11)
        c.drawString(48, y, "Quality Warnings & Limitations:")
        y -= 16
        c.setFont("Helvetica", 10)
        for qw in body.quality_warnings:
            c.drawString(58, y, f"! {qw[:88]}")
            y -= 15

    c.showPage()
    c.save()
    pdf_bytes = buf.getvalue()

    doc = save_encrypted_document(
        db,
        owner_id=ctx.user.id,
        title=f"{body.title}.pdf",
        category="report",
        folder="Hospital visits",
        mime_type="application/pdf",
        plaintext=pdf_bytes,
    )
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="report.pdf_generated", resource_type="document", resource_id=doc.id, request_id=ctx.request_id)
    return {"documentId": doc.id, "pdfBase64": base64.b64encode(pdf_bytes).decode("ascii"), "byteSize": len(pdf_bytes)}
