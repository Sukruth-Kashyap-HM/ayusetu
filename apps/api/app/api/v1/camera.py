from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.api.v1.documents import save_encrypted_document
from app.core.audit import record_audit_event
from app.core.config import get_settings
from app.core.security import validate_upload_file
from app.db.models import CameraPairSession
from app.db.session import get_db

router = APIRouter(prefix="/api/v1/camera", tags=["camera-pairing"])


class PairCreateBody(BaseModel):
    target_module: str = "woundlens"
    ttl_seconds: int = 300


@router.post("/pair", status_code=201)
def create_camera_pair(body: PairCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    token = secrets.token_urlsafe(24)
    expires = datetime.now(timezone.utc) + timedelta(seconds=max(60, min(900, body.ttl_seconds)))
    sess = CameraPairSession(token=token, user_id=ctx.user.id, target_module=body.target_module, expires_at=expires)
    db.add(sess)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="camera_pair.create", resource_type="camera_pair", resource_id=token[:10])
    return {"token": token, "targetModule": sess.target_module, "expiresAt": expires.isoformat(), "status": sess.status}


@router.get("/pair/{token}")
def get_camera_pair(token: str, db: Session = Depends(get_db)):
    sess = db.query(CameraPairSession).filter(CameraPairSession.token == token).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Pairing session not found.")
    exp = sess.expires_at.replace(tzinfo=timezone.utc) if sess.expires_at.tzinfo is None else sess.expires_at
    if exp < datetime.now(timezone.utc) and sess.status == "pending":
        sess.status = "expired"
        db.commit()
    return {
        "token": sess.token,
        "targetModule": sess.target_module,
        "status": sess.status,
        "documentId": sess.document_id,
        "expiresAt": exp.isoformat(),
    }


@router.post("/pair/{token}/upload")
async def upload_paired_capture(token: str, file: UploadFile = File(...), db: Session = Depends(get_db)):
    sess = db.query(CameraPairSession).filter(CameraPairSession.token == token).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Pairing session not found.")
    exp = sess.expires_at.replace(tzinfo=timezone.utc) if sess.expires_at.tzinfo is None else sess.expires_at
    if sess.status != "pending" or exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=403, detail="Pairing token is expired, revoked, or already used.")

    raw = await file.read()
    err = validate_upload_file(file.filename or "capture.jpg", file.content_type or "image/jpeg", raw, get_settings().MAX_UPLOAD_BYTES)
    if err:
        raise HTTPException(status_code=400, detail=err)

    doc = save_encrypted_document(
        db,
        owner_id=sess.user_id,
        title=file.filename or "Mobile Camera Capture",
        category="image",
        folder="WoundLens" if sess.target_module == "woundlens" else "Hospital visits",
        mime_type=file.content_type or "image/jpeg",
        plaintext=raw,
    )
    sess.status = "uploaded"
    sess.document_id = doc.id
    db.commit()
    record_audit_event(db, actor_id=sess.user_id, actor_label="mobile-camera-pair", action="camera_pair.upload", resource_type="document", resource_id=doc.id)
    return {"uploaded": True, "documentId": doc.id, "sha256": doc.sha256_hex}


@router.delete("/pair/{token}")
def revoke_camera_pair(token: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    sess = db.query(CameraPairSession).filter(CameraPairSession.token == token, CameraPairSession.user_id == ctx.user.id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Pairing session not found.")
    sess.status = "revoked"
    db.commit()
    return {"revoked": True}
