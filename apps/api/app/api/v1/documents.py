from __future__ import annotations

import base64
import hashlib
import json
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.core.audit import record_audit_event
from app.core.config import get_settings
from app.core.mailer import send_email_with_attachment
from app.core.security import decrypt_envelope, encrypt_envelope, validate_upload_file
from app.db.models import MedicalDocument, Notification, ShareGrant
from app.db.session import get_db

router = APIRouter(prefix="/api/v1", tags=["healthbridge"])


class RecordPatchBody(BaseModel):
    title: str | None = None
    folder: str | None = None
    extracted_fields: list[dict] | None = None


class ShareCreateBody(BaseModel):
    document_id: str
    recipient_email: EmailStr
    recipient_role: str = Field(default="clinician", pattern="^(clinician|caregiver|chw)$")
    purpose: str = Field(min_length=2, max_length=200)
    expires_hours: int = Field(default=48, ge=1, le=720)


class RecordEmailBody(BaseModel):
    recipient_email: EmailStr
    note: str = Field(default="", max_length=400)


def _doc_to_dict(doc: MedicalDocument) -> dict:
    return {
        "id": doc.id,
        "title": doc.title,
        "category": doc.category,
        "folder": doc.folder,
        "facility": doc.facility_name,
        "recordDate": doc.record_date.isoformat(),
        "uploadedAt": doc.created_at.isoformat(),
        "mimeType": doc.mime_type,
        "byteSize": doc.byte_size,
        "sha256": doc.sha256_hex,
        "ocrStatus": doc.ocr_status,
        "extractedFields": json.loads(doc.extracted_fields_json or "[]"),
        "tags": [],
    }


def save_encrypted_document(
    db: Session,
    *,
    owner_id: str,
    title: str,
    category: str,
    folder: str,
    mime_type: str,
    plaintext: bytes,
    facility_name: str | None = None,
    ocr_status: str = "not_requested",
    extracted_fields: list[dict] | None = None,
) -> MedicalDocument:
    settings = get_settings()
    doc = MedicalDocument(
        owner_id=owner_id,
        title=title,
        category=category,
        folder=folder,
        facility_name=facility_name,
        mime_type=mime_type,
        byte_size=len(plaintext),
        sha256_hex=hashlib.sha256(plaintext).hexdigest(),
        storage_key="",
        wrapped_dek_b64="",
        wrap_nonce_b64="",
        data_nonce_b64="",
        ocr_status=ocr_status,
        extracted_fields_json=json.dumps(extracted_fields or []),
    )
    db.add(doc)
    db.flush()

    env = encrypt_envelope(plaintext, doc.id)
    storage_key = f"{doc.id}.enc"
    (settings.vault_dir / storage_key).write_bytes(env["ciphertext"])

    doc.storage_key = storage_key
    doc.wrapped_dek_b64 = base64.b64encode(env["wrapped_dek"]).decode("ascii")
    doc.wrap_nonce_b64 = base64.b64encode(env["wrap_nonce"]).decode("ascii")
    doc.data_nonce_b64 = base64.b64encode(env["data_nonce"]).decode("ascii")
    db.commit()
    return doc


@router.get("/records")
def list_records(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(MedicalDocument).filter(MedicalDocument.owner_id == ctx.user.id).order_by(MedicalDocument.created_at.desc()).all()
    return [_doc_to_dict(r) for r in rows]


@router.post("/records/upload", status_code=201)
async def upload_record(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    category: str = Form(default="report"),
    folder: str = Form(default="Hospital visits"),
    facility_name: str = Form(default=""),
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    data = await file.read()
    fname = file.filename or "document.bin"
    ctype = file.content_type or "application/octet-stream"
    err = validate_upload_file(fname, ctype, data, settings.MAX_UPLOAD_BYTES)
    if err:
        record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="document.upload_rejected", resource_type="document", resource_id=fname, outcome="denied", request_id=ctx.request_id)
        raise HTTPException(status_code=400, detail=err)

    doc = save_encrypted_document(
        db,
        owner_id=ctx.user.id,
        title=title.strip() or fname,
        category=category,
        folder=folder,
        mime_type=ctype,
        plaintext=data,
        facility_name=facility_name.strip() or None,
    )
    db.add(
        Notification(
            user_id=ctx.user.id,
            kind="record_shared",
            title=f"Encrypted record stored: {doc.title}",
            body=f"Stored with AES-256-GCM encryption inside '{doc.folder}'.",
        )
    )
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="document.upload", resource_type="document", resource_id=doc.id, request_id=ctx.request_id)
    return _doc_to_dict(doc)


def _authorize_document_read(db: Session, doc: MedicalDocument | None, ctx: AuthContext) -> MedicalDocument:
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    if doc.owner_id == ctx.user.id:
        return doc
    now = datetime.now(timezone.utc)
    grants = (
        db.query(ShareGrant)
        .filter(
            ShareGrant.document_id == doc.id,
            ShareGrant.recipient_email == ctx.user.email,
            ShareGrant.revoked_at.is_(None),
        )
        .all()
    )
    for g in grants:
        exp = g.expires_at.replace(tzinfo=timezone.utc) if g.expires_at.tzinfo is None else g.expires_at
        if exp > now:
            return doc
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="document.read_denied", resource_type="document", resource_id=doc.id, outcome="denied", request_id=ctx.request_id)
    raise HTTPException(status_code=403, detail="Access denied or share grant expired/revoked.")


@router.get("/records/{doc_id}/download")
def download_record(doc_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    doc = _authorize_document_read(db, db.query(MedicalDocument).filter(MedicalDocument.id == doc_id).first(), ctx)
    settings = get_settings()
    enc_path = settings.vault_dir / doc.storage_key
    if not enc_path.exists():
        raise HTTPException(status_code=404, detail="Encrypted object missing from vault.")
    plaintext = decrypt_envelope(
        enc_path.read_bytes(),
        base64.b64decode(doc.data_nonce_b64),
        base64.b64decode(doc.wrapped_dek_b64),
        base64.b64decode(doc.wrap_nonce_b64),
        doc.id,
    )
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="document.download", resource_type="document", resource_id=doc.id, request_id=ctx.request_id)
    safe_name = doc.title.replace('"', "").replace("\n", "")
    return Response(content=plaintext, media_type=doc.mime_type, headers={"Content-Disposition": f'attachment; filename="{safe_name}"'})


@router.post("/records/{doc_id}/email-transfer")
async def email_decrypted_record(
    doc_id: str,
    body: RecordEmailBody,
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    """Decrypt an owned medical document strictly in-memory and attach it to a transactional SMTP email."""
    doc = _authorize_document_read(db, db.query(MedicalDocument).filter(MedicalDocument.id == doc_id).first(), ctx)
    settings = get_settings()
    enc_path = settings.vault_dir / doc.storage_key
    if not enc_path.exists():
        raise HTTPException(status_code=404, detail="Encrypted object missing from vault.")
    plaintext = decrypt_envelope(
        enc_path.read_bytes(),
        base64.b64decode(doc.data_nonce_b64),
        base64.b64decode(doc.wrapped_dek_b64),
        base64.b64decode(doc.wrap_nonce_b64),
        doc.id,
    )
    note_txt = f"\nMessage from {ctx.user.display_name}: {body.note.strip()}\n" if body.note.strip() else ""
    delivery = await send_email_with_attachment(
        to_email=body.recipient_email.lower().strip(),
        subject=f"AYUSETHU Medical Record: {doc.title}",
        body_text=(
            f"Hello,\n\n{ctx.user.display_name} ({ctx.user.email}) shared a decrypted medical record from AYUSETHU.\n"
            f"Document: {doc.title} ({doc.category})\n"
            f"SHA-256: {doc.sha256_hex}\n"
            f"{note_txt}\n"
            "Please handle confidentially and consult a qualified doctor for medical interpretation."
        ),
        attachment_bytes=plaintext,
        attachment_filename=doc.title,
        attachment_mime=doc.mime_type,
    )
    db.add(
        Notification(
            user_id=ctx.user.id,
            kind="record_shared",
            title=f"Document email transfer {'sent' if delivery.get('sent') else 'attempted'}: {doc.title}",
            body=f"Recipient: {body.recipient_email} ({delivery.get('reason', 'delivered')}).",
        )
    )
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="document.email_transfer", resource_type="document", resource_id=doc.id, request_id=ctx.request_id)
    return {"sent": bool(delivery.get("sent")), "reason": delivery.get("reason", "delivered"), "recipient": body.recipient_email, "filename": doc.title}


@router.patch("/records/{doc_id}")
def patch_record(doc_id: str, body: RecordPatchBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    doc = db.query(MedicalDocument).filter(MedicalDocument.id == doc_id, MedicalDocument.owner_id == ctx.user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    if body.title is not None:
        doc.title = body.title.strip() or doc.title
    if body.folder is not None:
        doc.folder = body.folder
    if body.extracted_fields is not None:
        doc.extracted_fields_json = json.dumps(body.extracted_fields)
        doc.ocr_status = "extracted"
    db.commit()
    return _doc_to_dict(doc)


@router.delete("/records/{doc_id}")
def delete_record(doc_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    doc = db.query(MedicalDocument).filter(MedicalDocument.id == doc_id, MedicalDocument.owner_id == ctx.user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    enc_path = get_settings().vault_dir / doc.storage_key
    if enc_path.exists():
        enc_path.unlink()
    db.delete(doc)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="document.delete", resource_type="document", resource_id=doc_id, request_id=ctx.request_id)
    return {"deleted": True}


@router.get("/shares")
def list_shares(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(ShareGrant).filter(ShareGrant.owner_id == ctx.user.id).order_by(ShareGrant.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "recordIds": [r.document_id],
            "recipient": r.recipient_email,
            "recipientRole": r.recipient_role,
            "purpose": r.purpose,
            "createdAt": r.created_at.isoformat(),
            "expiresAt": r.expires_at.isoformat(),
            "revokedAt": r.revoked_at.isoformat() if r.revoked_at else None,
        }
        for r in rows
    ]


@router.post("/shares", status_code=201)
def create_share(body: ShareCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    doc = db.query(MedicalDocument).filter(MedicalDocument.id == body.document_id, MedicalDocument.owner_id == ctx.user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Owned document not found.")
    grant = ShareGrant(
        owner_id=ctx.user.id,
        document_id=doc.id,
        recipient_email=body.recipient_email.lower().strip(),
        recipient_role=body.recipient_role,
        purpose=body.purpose,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=body.expires_hours),
    )
    db.add(grant)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="share.create", resource_type="share", resource_id=grant.id, request_id=ctx.request_id)
    return {
        "id": grant.id,
        "recordIds": [grant.document_id],
        "recipient": grant.recipient_email,
        "recipientRole": grant.recipient_role,
        "purpose": grant.purpose,
        "createdAt": grant.created_at.isoformat(),
        "expiresAt": grant.expires_at.isoformat(),
        "revokedAt": None,
    }


@router.post("/shares/{sid}/revoke")
def revoke_share(sid: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    grant = db.query(ShareGrant).filter(ShareGrant.id == sid, ShareGrant.owner_id == ctx.user.id).first()
    if not grant:
        raise HTTPException(status_code=404, detail="Share grant not found.")
    grant.revoked_at = datetime.now(timezone.utc)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="share.revoke", resource_type="share", resource_id=sid, request_id=ctx.request_id)
    return {"revoked": True, "revokedAt": grant.revoked_at.isoformat()}
