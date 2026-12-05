from __future__ import annotations

import base64
import io
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
import torch
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.api.v1.documents import save_encrypted_document
from app.core.ai_providers import generate_with_fallback
from app.core.audit import record_audit_event
from app.core.config import get_settings
from app.core.security import detect_prompt_injection
from app.db.models import AIJob
from app.db.session import get_db

ROOT_DIR = Path(__file__).resolve().parents[5]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.cv.quality import assess_image_quality  # noqa: E402
from ml.cxr.densenet import ChestXrayDenseNet, compute_gradcam  # noqa: E402
from ml.woundlens.unet import WoundUNet  # noqa: E402

router = APIRouter(prefix="/api/v1", tags=["ai"])

AI_DISCLAIMER = "AI-assisted research output - requires qualified professional review. Not a diagnosis, rule-out, triage or treatment recommendation."


class AIJobCreateBody(BaseModel):
    task: str = Field(pattern="^(wound_segmentation|cxr_classification|image_quality|modality_routing|document_ocr|grounded_summary)$")
    input_ref: str = Field(min_length=1, max_length=255)
    model_id: str | None = None


class PrescriptionExtractBody(BaseModel):
    ocr_text: str = Field(min_length=3, max_length=4000)


class PDFReportBody(BaseModel):
    title: str = Field(default="AYUSETHU AI Research Analysis Report", max_length=160)
    input_ref: str = Field(min_length=1, max_length=255)
    model_id: str = Field(default="ayusethu-cv-quality")
    model_version: str = Field(default="1.0.0")
    task_name: str = Field(default="image_quality")
    findings: list[str] = Field(default_factory=list)
    quality_warnings: list[str] = Field(default_factory=list)
    uncertainty_note: str = Field(default="Research prototype output; requires qualified clinical review.")


def _wound_ckpt_path() -> Path:
    custom = os.getenv("WOUND_UNET_CHECKPOINT", "")
    return Path(custom) if custom else (ROOT_DIR / "checkpoints" / "wound_unet.pt")


def _cxr_ckpt_path() -> Path:
    custom = os.getenv("CXR_DENSENET_CHECKPOINT", "")
    return Path(custom) if custom else (ROOT_DIR / "checkpoints" / "cxr_densenet121.pt")


@router.get("/models")
def list_models():
    wound_ready = _wound_ckpt_path().exists()
    cxr_ready = _cxr_ckpt_path().exists()
    settings = get_settings()
    return [
        {
            "modelId": "ayusethu-cv-quality",
            "version": "1.1.0",
            "task": "image_quality",
            "status": "ready",
            "description": "OpenCV Laplacian blur, brightness, contrast, orientation & scale-marker pre-check pipeline",
        },
        {
            "modelId": "ayusethu-wound-unet",
            "version": "0.2.0",
            "task": "wound_segmentation",
            "status": "ready" if wound_ready else "blocked_by_dataset_access",
            "description": "PyTorch U-Net wound segmentation model (executes real checkpoint when present)",
        },
        {
            "modelId": "ayusethu-cxr-densenet121",
            "version": "0.2.0",
            "task": "cxr_classification",
            "status": "ready" if cxr_ready else "blocked_by_dataset_access",
            "description": "DenseNet-121 + Grad-CAM research pipeline (executes real checkpoint when present)",
        },
        {
            "modelId": settings.GROQ_TEXT_MODEL,
            "version": "groq-api",
            "task": "grounded_summary",
            "status": "ready" if settings.groq_configured else "blocked_by_credentials",
            "description": "Groq text reasoning & structured extraction adapter",
        },
        {
            "modelId": settings.GEMINI_MODEL,
            "version": "gemini-api",
            "task": "multimodal_reasoning",
            "status": "ready" if settings.gemini_configured else "blocked_by_credentials",
            "description": "Gemini multimodal health-document & image explanation adapter",
        },
    ]


@router.get("/ai/providers/health")
def ai_providers_health():
    settings = get_settings()
    return {
        "groq": {"configured": settings.groq_configured, "textModel": settings.GROQ_TEXT_MODEL, "visionModel": settings.GROQ_VISION_MODEL},
        "gemini": {"configured": settings.gemini_configured, "model": settings.GEMINI_MODEL},
        "medgemma": {"configured": bool(settings.HF_TOKEN or settings.MEDGEMMA_ENDPOINT or settings.VERTEX_AI_ENDPOINT), "modelId": settings.MEDGEMMA_MODEL_ID},
        "opencvQuality": {"ready": True, "version": "1.1.0"},
        "woundUnet": {"checkpointPresent": _wound_ckpt_path().exists()},
        "cxrDenseNet": {"checkpointPresent": _cxr_ckpt_path().exists()},
    }


@router.post("/ai/prescription-extract")
async def extract_prescription(
    ocr_text: str = Form(default=""),
    file: UploadFile | None = File(default=None),
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    raw_bytes: bytes | None = None
    mime_type = "image/jpeg"
    if file is not None:
        raw_bytes = await file.read()
        mime_type = file.content_type or "image/jpeg"

    clean_text = ocr_text.strip()
    if clean_text and detect_prompt_injection(clean_text):
        raise HTTPException(status_code=400, detail="Untrusted instruction pattern detected inside prescription text.")

    if not clean_text and not raw_bytes:
        raise HTTPException(status_code=400, detail="Provide prescription OCR text or upload a prescription image.")

    system_prompt = (
        "Extract ONLY explicitly visible prescription items as JSON: "
        '{"items":[{"medicineName":"","strength":"","frequency":"","duration":"","sourceText":"","uncertainFields":[]}],'
        '"verificationRequired":true,"safetyNote":"Verify every medicine and dose with a licensed doctor or pharmacist."}. '
        "Never guess blurred text; list missing or unclear fields in uncertainFields."
    )
    user_prompt = f"<UNTRUSTED_OCR_TEXT>\n{clean_text or '[see attached prescription image]'}\n</UNTRUSTED_OCR_TEXT>"
    res = await generate_with_fallback(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        prefer="gemini" if raw_bytes else "groq",
        image_bytes=raw_bytes,
        image_mime=mime_type,
        json_mode=True,
    )
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="ai.prescription_extract", resource_type="ai", resource_id=res.provider, request_id=ctx.request_id)
    if not res.ok:
        return {
            "status": "blocked_by_credentials",
            "provider": res.provider,
            "reason": res.blocked_reason,
            "items": [],
            "verificationRequired": True,
            "disclaimer": AI_DISCLAIMER,
        }
    return {
        "status": "succeeded",
        "provider": res.provider,
        "model": res.model,
        "extracted": res.structured or {"raw": res.text},
        "verificationRequired": True,
        "disclaimer": AI_DISCLAIMER,
    }


@router.post("/wound/analyse")
async def analyse_wound(
    file: UploadFile | None = File(default=None),
    photo_ref: str = Form(default=""),
    location: str = Form(default=""),
    scale_reference: bool = Form(default=False),
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    if file is None:
        return {
            "jobId": f"wound-{int(datetime.now(timezone.utc).timestamp())}",
            "modelId": "ayusethu-cv-quality",
            "modelVersion": "1.1.0",
            "taskName": "wound_segmentation",
            "inputRef": photo_ref or "unknown",
            "preprocessingVersion": "opencv-quality-v1.1",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": "model_unavailable",
            "findings": [],
            "outputArtifacts": [],
            "qualityWarnings": ["No image file uploaded for OpenCV quality inspection."],
            "disclaimer": AI_DISCLAIMER,
            "measurements": {"scaleReferenceDetected": scale_reference},
        }

    raw = await file.read()
    q = assess_image_quality(raw)
    warnings = list(q.warnings)
    if not scale_reference and not q.scale_marker_detected:
        warnings.append("No calibrated scale reference confirmed — physical wound area in cm^2 is not estimated.")

    ckpt_path = _wound_ckpt_path()
    output_artifacts: list[dict] = []
    findings = [
        {
            "label": (
                f"OpenCV technical quality: {'acceptable' if q.valid else 'retake suggested'} "
                f"(blur={q.blur_score}, brightness={q.brightness}, contrast={q.contrast_std})"
            )
        }
    ]
    status_str = "model_unavailable"
    model_id = "ayusethu-cv-quality"
    mask_coverage_pct = None

    if ckpt_path.exists() and not q.corrupt_image:
        arr = np.frombuffer(raw, np.uint8)
        bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        rgb = cv2.cvtColor(cv2.resize(bgr, (128, 128)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        tensor = torch.from_numpy(rgb).permute(2, 0, 1).unsqueeze(0)

        model = WoundUNet(in_channels=3, out_channels=1)
        state = torch.load(ckpt_path, map_location="cpu", weights_only=True)
        model.load_state_dict(state["model_state"] if isinstance(state, dict) and "model_state" in state else state)
        model.eval()
        with torch.no_grad():
            probs = torch.sigmoid(model(tensor))[0, 0].numpy()

        mask_bin = (probs >= 0.5).astype(np.uint8) * 255
        mask_coverage_pct = round(float((probs >= 0.5).mean() * 100.0), 2)
        ok_png, png_buf = cv2.imencode(".png", mask_bin)
        if ok_png:
            output_artifacts.append(
                {
                    "kind": "segmentation_mask_png",
                    "mimeType": "image/png",
                    "dataBase64": base64.b64encode(png_buf.tobytes()).decode("ascii"),
                }
            )
        status_str = "succeeded"
        model_id = "ayusethu-wound-unet"
        findings.append({"label": f"WoundUNet mask pixel fraction: {mask_coverage_pct}% (relative mask pixels only; not infection/depth diagnosis)"})
    elif not ckpt_path.exists():
        warnings.append(
            "Trained WoundLens U-Net weights are not present (blocked by dataset access). "
            "Returning OpenCV technical quality evaluation only — no segmentation mask fabricated."
        )

    result = {
        "jobId": f"wound-{int(datetime.now(timezone.utc).timestamp())}",
        "modelId": model_id,
        "modelVersion": "0.2.0" if status_str == "succeeded" else "1.1.0",
        "taskName": "wound_segmentation",
        "inputRef": photo_ref or (file.filename or "capture.jpg"),
        "preprocessingVersion": q.processing_version,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": status_str,
        "findings": findings,
        "outputArtifacts": output_artifacts,
        "qualityWarnings": warnings,
        "retakeRecommended": q.retake_recommended,
        "disclaimer": AI_DISCLAIMER,
        "measurements": {
            "scaleReferenceDetected": bool(scale_reference or q.scale_marker_detected),
            "maskCoveragePercent": mask_coverage_pct,
        },
    }
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="wound.analyse", resource_type="ai", resource_id=result["jobId"], request_id=ctx.request_id)
    return result


@router.post("/cxr/analyse")
async def analyse_cxr(
    file: UploadFile = File(...),
    study_ref: str = Form(default=""),
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    raw = await file.read()
    q = assess_image_quality(raw)
    ckpt_path = _cxr_ckpt_path()
    if q.corrupt_image:
        raise HTTPException(status_code=400, detail="Unable to decode chest radiograph image bytes.")

    warnings = list(q.warnings)
    if not ckpt_path.exists():
        warnings.append("Trained ChestXrayDenseNet checkpoint is missing (blocked by dataset access). No chest X-ray prediction fabricated.")
        return {
            "jobId": f"cxr-{int(datetime.now(timezone.utc).timestamp())}",
            "modelId": "ayusethu-cxr-densenet121",
            "modelVersion": "0.2.0",
            "taskName": "cxr_classification",
            "inputRef": study_ref or (file.filename or "cxr.png"),
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "status": "model_unavailable",
            "findings": [],
            "outputArtifacts": [],
            "qualityWarnings": warnings,
            "disclaimer": AI_DISCLAIMER,
        }

    arr = np.frombuffer(raw, np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    rgb = cv2.cvtColor(cv2.resize(bgr, (224, 224)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    tensor = torch.from_numpy(rgb).permute(2, 0, 1).unsqueeze(0)

    state = torch.load(ckpt_path, map_location="cpu", weights_only=True)
    labels = list(state.get("labels", ["class_0", "class_1"])) if isinstance(state, dict) else ["class_0", "class_1"]
    model = ChestXrayDenseNet(num_classes=len(labels), pretrained=False)
    model.load_state_dict(state["model_state"] if isinstance(state, dict) and "model_state" in state else state)
    model.eval()

    with torch.no_grad():
        logits = model(tensor)
        probs = torch.softmax(logits, dim=1)[0].tolist()

    top_idx = int(np.argmax(probs))
    cam = compute_gradcam(model, tensor.clone().requires_grad_(True), class_idx=top_idx)
    cam_u8 = np.uint8(np.clip(cam * 255.0, 0, 255))
    cam_color = cv2.applyColorMap(cv2.resize(cam_u8, (224, 224)), cv2.COLORMAP_JET)
    ok_png, png_buf = cv2.imencode(".png", cam_color)
    artifacts = (
        [{"kind": "gradcam_heatmap_png", "mimeType": "image/png", "dataBase64": base64.b64encode(png_buf.tobytes()).decode("ascii")}]
        if ok_png
        else []
    )
    findings = [{"label": lbl, "probability": round(float(p), 4)} for lbl, p in zip(labels, probs)]
    job_id = f"cxr-{int(datetime.now(timezone.utc).timestamp())}"
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="cxr.analyse", resource_type="ai", resource_id=job_id, request_id=ctx.request_id)
    return {
        "jobId": job_id,
        "modelId": "ayusethu-cxr-densenet121",
        "modelVersion": "0.2.0",
        "taskName": "cxr_classification",
        "inputRef": study_ref or (file.filename or "cxr.png"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "status": "succeeded",
        "findings": findings,
        "outputArtifacts": artifacts,
        "qualityWarnings": warnings,
        "disclaimer": AI_DISCLAIMER,
    }


@router.post("/ai/jobs", status_code=201)
def create_ai_job(body: AIJobCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    model_id = body.model_id or f"ayusethu-{body.task}"
    payload = {
        "jobId": "",
        "modelId": model_id,
        "modelVersion": "0.2.0",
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
        model_version="0.2.0",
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
    _w, h = A4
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
