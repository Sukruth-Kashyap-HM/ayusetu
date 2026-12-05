from __future__ import annotations

import hashlib
import math
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.core.audit import record_audit_event
from app.core.config import get_settings
from app.core.security import decode_access_token
from app.db.models import Transfer, TransferChunk
from app.db.session import get_db

router = APIRouter(tags=["carelink"])


class TransferCreateBody(BaseModel):
    study_id: str | None = None
    study_description: str = Field(min_length=2, max_length=255)
    source_facility: str = Field(default="Sending Facility", max_length=160)
    destination: str = Field(min_length=2, max_length=160)
    recipient_name: str = Field(min_length=2, max_length=160)
    total_bytes: int = Field(gt=0)
    chunk_size: int = Field(default=65536, ge=64, le=10 * 1024 * 1024)
    expected_sha256: str = Field(min_length=64, max_length=64)
    consent: bool
    idempotency_key: str | None = None


class AcknowledgeBody(BaseModel):
    note: str = Field(default="", max_length=500)
    review_status: str = Field(default="in_review", pattern="^(not_started|in_review|reviewed|needs_more_info)$")


def _tx_to_dict(db: Session, tx: Transfer) -> dict:
    accepted = db.query(TransferChunk).filter(TransferChunk.transfer_id == tx.id, TransferChunk.accepted.is_(True)).count()
    return {
        "id": tx.id,
        "studyId": tx.study_id or tx.id,
        "studyDescription": tx.study_description,
        "sourceFacility": tx.source_facility,
        "destination": tx.destination,
        "recipientName": tx.recipient_name,
        "status": tx.status,
        "totalBytes": tx.total_bytes,
        "transferredBytes": tx.transferred_bytes,
        "verifiedBytes": tx.verified_bytes,
        "missingChunks": max(0, tx.total_chunks - accepted),
        "totalChunks": tx.total_chunks,
        "retryCount": tx.retry_count,
        "expectedSha256": tx.expected_sha256,
        "computedSha256": tx.computed_sha256,
        "integrity": tx.integrity,
        "receiptAcknowledgedAt": tx.receipt_acknowledged_at.isoformat() if tx.receipt_acknowledged_at else None,
        "receiptAcknowledgedBy": tx.receipt_acknowledged_by,
        "reviewStatus": tx.review_status,
        "path": tx.path,
        "createdAt": tx.created_at.isoformat(),
        "updatedAt": tx.updated_at.isoformat(),
    }


@router.get("/api/v1/transfers")
def list_transfers(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(Transfer).filter(Transfer.sender_id == ctx.user.id).order_by(Transfer.updated_at.desc()).all()
    return [_tx_to_dict(db, r) for r in rows]


@router.post("/api/v1/transfers", status_code=201)
def create_transfer(body: TransferCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if not body.consent:
        raise HTTPException(status_code=400, detail="Explicit share consent is required before initiating a transfer.")
    if body.idempotency_key:
        existing = db.query(Transfer).filter(Transfer.idempotency_key == body.idempotency_key, Transfer.sender_id == ctx.user.id).first()
        if existing:
            return _tx_to_dict(db, existing)

    total_chunks = max(1, math.ceil(body.total_bytes / body.chunk_size))
    tx = Transfer(
        sender_id=ctx.user.id,
        study_id=body.study_id,
        study_description=body.study_description,
        source_facility=body.source_facility,
        destination=body.destination,
        recipient_name=body.recipient_name,
        status="MANIFEST",
        total_bytes=body.total_bytes,
        chunk_size=body.chunk_size,
        total_chunks=total_chunks,
        expected_sha256=body.expected_sha256.lower(),
        **({"idempotency_key": body.idempotency_key} if body.idempotency_key else {}),
    )
    db.add(tx)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.create", resource_type="transfer", resource_id=tx.id, request_id=ctx.request_id)
    return _tx_to_dict(db, tx)


@router.get("/api/v1/transfers/{tx_id}")
def get_transfer(tx_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    if tx.sender_id != ctx.user.id and ctx.user.role not in {"clinician", "facility_admin"}:
        record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.read_denied", resource_type="transfer", resource_id=tx_id, outcome="denied", request_id=ctx.request_id)
        raise HTTPException(status_code=403, detail="Access denied.")
    return _tx_to_dict(db, tx)


@router.put("/api/v1/transfers/{tx_id}/objects/{oid}/chunks/{chunk_idx}")
async def upload_chunk(
    tx_id: str,
    oid: str,
    chunk_idx: int,
    request: Request,
    x_chunk_sha256: str = Header(...),
    idempotency_key: str = Header(default=""),
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    tx = db.query(Transfer).filter(Transfer.id == tx_id, Transfer.sender_id == ctx.user.id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    if chunk_idx < 0 or chunk_idx >= tx.total_chunks:
        raise HTTPException(status_code=400, detail="Chunk index out of manifest range.")

    data = await request.body()
    actual_sha = hashlib.sha256(data).hexdigest()
    if actual_sha.lower() != x_chunk_sha256.lower():
        tx.retry_count += 1
        tx.status = "RETRYABLE_ERROR"
        db.commit()
        record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.chunk_corrupted", resource_type="transfer", resource_id=tx.id, outcome="failure", request_id=ctx.request_id)
        raise HTTPException(status_code=400, detail="Chunk SHA-256 mismatch; retransmission required.")

    existing = (
        db.query(TransferChunk)
        .filter(TransferChunk.transfer_id == tx.id, TransferChunk.object_id == oid, TransferChunk.chunk_index == chunk_idx, TransferChunk.accepted.is_(True))
        .first()
    )
    if existing:
        return {"accepted": True, "duplicate": True, "chunkIndex": chunk_idx}

    chunk_dir = get_settings().vault_dir / "chunks" / tx.id
    chunk_dir.mkdir(parents=True, exist_ok=True)
    storage_key = f"{oid}_{chunk_idx}.bin"
    (chunk_dir / storage_key).write_bytes(data)

    db.add(
        TransferChunk(
            transfer_id=tx.id,
            object_id=oid,
            chunk_index=chunk_idx,
            byte_size=len(data),
            sha256_hex=actual_sha,
            idempotency_key=idempotency_key or f"{tx.id}:{oid}:{chunk_idx}",
            storage_key=storage_key,
            accepted=True,
        )
    )
    tx.transferred_bytes = min(tx.total_bytes, tx.transferred_bytes + len(data))
    tx.verified_bytes = tx.transferred_bytes
    tx.status = "TRANSFERRING"
    db.commit()
    return {"accepted": True, "duplicate": False, "chunkIndex": chunk_idx}


@router.post("/api/v1/transfers/{tx_id}/resume")
def resume_transfer(tx_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id, Transfer.sender_id == ctx.user.id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    accepted = {c.chunk_index for c in db.query(TransferChunk).filter(TransferChunk.transfer_id == tx.id, TransferChunk.accepted.is_(True)).all()}
    missing = [i for i in range(tx.total_chunks) if i not in accepted]
    tx.status = "RESUMING" if missing else "VERIFYING"
    db.commit()
    return {"missingChunks": missing, "acceptedCount": len(accepted), "totalChunks": tx.total_chunks}


@router.post("/api/v1/transfers/{tx_id}/verify")
def verify_transfer(tx_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id, Transfer.sender_id == ctx.user.id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")

    chunks = (
        db.query(TransferChunk)
        .filter(TransferChunk.transfer_id == tx.id, TransferChunk.accepted.is_(True))
        .order_by(TransferChunk.chunk_index.asc())
        .all()
    )
    if len(chunks) < tx.total_chunks:
        raise HTTPException(status_code=409, detail=f"Cannot verify: {tx.total_chunks - len(chunks)} chunks still missing.")

    chunk_dir = get_settings().vault_dir / "chunks" / tx.id
    h = hashlib.sha256()
    for ch in chunks:
        p = chunk_dir / ch.storage_key
        if not p.exists():
            raise HTTPException(status_code=500, detail="Stored chunk missing during assembly.")
        h.update(p.read_bytes())

    computed = h.hexdigest()
    tx.computed_sha256 = computed
    if computed.lower() != tx.expected_sha256.lower():
        tx.integrity = "failed"
        tx.status = "INTEGRITY_FAILED"
        db.commit()
        record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.integrity_failed", resource_type="transfer", resource_id=tx.id, outcome="failure", request_id=ctx.request_id)
        return {"integrity": "failed", "computedSha256": computed}

    tx.integrity = "verified"
    tx.status = "RECEIVED"
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.verify", resource_type="transfer", resource_id=tx.id, request_id=ctx.request_id)
    return {"integrity": "verified", "computedSha256": computed}


@router.post("/api/v1/transfers/{tx_id}/acknowledge")
def acknowledge_transfer(tx_id: str, body: AcknowledgeBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    if tx.sender_id != ctx.user.id and ctx.user.role not in {"clinician", "facility_admin"}:
        raise HTTPException(status_code=403, detail="Not authorised to acknowledge this transfer.")
    if tx.integrity != "verified":
        raise HTTPException(status_code=409, detail="Transfer must pass SHA-256 verification before acknowledgement.")

    tx.receipt_acknowledged_at = datetime.now(timezone.utc)
    tx.receipt_acknowledged_by = ctx.user.display_name
    tx.status = "ACKNOWLEDGED"
    tx.review_status = body.review_status
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.acknowledge", resource_type="transfer", resource_id=tx.id, request_id=ctx.request_id)
    return _tx_to_dict(db, tx)


# -------------------- WebRTC P2P Signalling --------------------

_ws_rooms: dict[str, list[WebSocket]] = {}


@router.websocket("/ws/carelink/{session_id}")
async def carelink_signalling(ws: WebSocket, session_id: str, token: str = ""):
    claims = decode_access_token(token) if token else None
    if not claims:
        await ws.close(code=4401)
        return
    await ws.accept()
    room = _ws_rooms.setdefault(session_id, [])
    room.append(ws)
    try:
        while True:
            msg = await ws.receive_text()
            for peer in list(room):
                if peer is not ws:
                    await peer.send_text(msg)
    except WebSocketDisconnect:
        if ws in room:
            room.remove(ws)
        if not room:
            _ws_rooms.pop(session_id, None)
