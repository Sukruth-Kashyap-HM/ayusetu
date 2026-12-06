from __future__ import annotations

import hashlib
import json
import math
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.core.audit import record_audit_event
from app.core.config import get_settings
from app.core.security import verify_session_token
from app.db.models import Transfer, TransferChunk, TransferPairSession, UserSession
from app.db.session import SessionLocal, get_db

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
    path: str = Field(default="relay", pattern="^(relay|webrtc_p2p|turn_relay)$")


class AcknowledgeBody(BaseModel):
    note: str = Field(default="", max_length=500)
    review_status: str = Field(default="in_review", pattern="^(not_started|in_review|reviewed|needs_more_info)$")


class CancelBody(BaseModel):
    reason: str = Field(default="Cancelled by sender", max_length=300)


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
        "chunkSize": tx.chunk_size,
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


@router.get("/api/v1/transfers/ice-config")
def get_ice_config(ctx: AuthContext = Depends(get_current_auth)):
    """Returns WebRTC STUN/TURN ICE server configuration without exposing internal TURN secrets."""
    settings = get_settings()
    ice_servers: list[dict] = [{"urls": settings.effective_stun_urls}]
    turn_urls = settings.effective_turn_urls
    if turn_urls:
        entry: dict = {"urls": turn_urls}
        if settings.TURN_USERNAME:
            entry["username"] = settings.TURN_USERNAME
        if settings.TURN_CREDENTIAL:
            entry["credential"] = settings.TURN_CREDENTIAL
        ice_servers.append(entry)
    return {
        "iceServers": ice_servers,
        "turnConfigured": bool(turn_urls),
        "canonicalRelayFallback": True,
        "note": "Traffic traversing TURN is relayed rather than direct peer-to-peer.",
    }


@router.get("/api/v1/transfers")
def list_transfers(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    ctx: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Transfer)
        .filter(Transfer.sender_id == ctx.user.id)
        .order_by(Transfer.updated_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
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
        path=body.path,
        **({"idempotency_key": body.idempotency_key} if body.idempotency_key else {}),
    )
    db.add(tx)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.create", resource_type="transfer", resource_id=tx.id, request_id=ctx.request_id)
    return _tx_to_dict(db, tx)


@router.post("/api/v1/transfers/pair/{token}/confirm")
def confirm_transfer_pair(token: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    sess = db.query(TransferPairSession).filter(TransferPairSession.token == token).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Transfer pairing session not found.")
    exp = sess.expires_at.replace(tzinfo=timezone.utc) if sess.expires_at.tzinfo is None else sess.expires_at
    if sess.status != "pending" or exp < datetime.now(timezone.utc):
        if exp < datetime.now(timezone.utc) and sess.status == "pending":
            sess.status = "expired"
            db.commit()
        raise HTTPException(status_code=403, detail="Transfer pairing token is expired, revoked, or already confirmed.")

    sess.status = "confirmed"
    sess.confirmed_by_user_id = ctx.user.id
    sess.confirmed_by_label = ctx.user.display_name
    db.commit()
    tx = db.query(Transfer).filter(Transfer.id == sess.transfer_id).first()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.pair_confirmed", resource_type="transfer", resource_id=sess.transfer_id, request_id=ctx.request_id)
    return {
        "confirmed": True,
        "transferId": sess.transfer_id,
        "confirmedBy": ctx.user.display_name,
        "transfer": _tx_to_dict(db, tx) if tx else None,
    }


@router.get("/api/v1/transfers/{tx_id}")
def get_transfer(tx_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    paired = db.query(TransferPairSession).filter(TransferPairSession.transfer_id == tx.id, TransferPairSession.confirmed_by_user_id == ctx.user.id).first()
    if tx.sender_id != ctx.user.id and not paired and ctx.user.role not in {"clinician", "facility_admin"}:
        record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.read_denied", resource_type="transfer", resource_id=tx_id, outcome="denied", request_id=ctx.request_id)
        raise HTTPException(status_code=403, detail="Access denied.")
    return _tx_to_dict(db, tx)


@router.post("/api/v1/transfers/{tx_id}/pair", status_code=201)
def create_transfer_pair(tx_id: str, ttl_seconds: int = 300, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id, Transfer.sender_id == ctx.user.id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    token = secrets.token_urlsafe(24)
    exp = datetime.now(timezone.utc) + timedelta(seconds=max(60, min(900, ttl_seconds)))
    sess = TransferPairSession(token=token, transfer_id=tx.id, created_by_user_id=ctx.user.id, expires_at=exp)
    db.add(sess)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.pair_created", resource_type="transfer", resource_id=tx.id, request_id=ctx.request_id)
    return {"token": token, "transferId": tx.id, "expiresAt": exp.isoformat(), "status": sess.status}


@router.post("/api/v1/transfers/{tx_id}/cancel")
def cancel_transfer(tx_id: str, body: CancelBody | None = None, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id, Transfer.sender_id == ctx.user.id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    if tx.status == "ACKNOWLEDGED":
        raise HTTPException(status_code=409, detail="Acknowledged transfers cannot be cancelled.")
    tx.status = "CANCELLED"
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="transfer.cancel", resource_type="transfer", resource_id=tx.id, request_id=ctx.request_id)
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
    if tx.status == "CANCELLED":
        raise HTTPException(status_code=409, detail="Transfer has been cancelled.")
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
    if tx.status == "CANCELLED":
        raise HTTPException(status_code=409, detail="Cancelled transfer cannot be resumed.")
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


@router.get("/api/v1/transfers/{tx_id}/download")
def download_verified_transfer(tx_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    paired = db.query(TransferPairSession).filter(TransferPairSession.transfer_id == tx.id, TransferPairSession.confirmed_by_user_id == ctx.user.id).first()
    if tx.sender_id != ctx.user.id and not paired and ctx.user.role not in {"clinician", "facility_admin"}:
        raise HTTPException(status_code=403, detail="Access denied.")
    if tx.integrity != "verified":
        raise HTTPException(status_code=409, detail="Transfer has not passed SHA-256 verification yet.")
    chunks = (
        db.query(TransferChunk)
        .filter(TransferChunk.transfer_id == tx.id, TransferChunk.accepted.is_(True))
        .order_by(TransferChunk.chunk_index.asc())
        .all()
    )
    chunk_dir = get_settings().vault_dir / "chunks" / tx.id
    buf = bytearray()
    for ch in chunks:
        p = chunk_dir / ch.storage_key
        if not p.exists():
            raise HTTPException(status_code=500, detail="Stored chunk missing.")
        buf.extend(p.read_bytes())
    return Response(content=bytes(buf), media_type="application/octet-stream")


@router.post("/api/v1/transfers/{tx_id}/acknowledge")
def acknowledge_transfer(tx_id: str, body: AcknowledgeBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tx = db.query(Transfer).filter(Transfer.id == tx_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transfer not found.")
    paired = db.query(TransferPairSession).filter(TransferPairSession.transfer_id == tx.id, TransferPairSession.confirmed_by_user_id == ctx.user.id).first()
    if tx.sender_id != ctx.user.id and not paired and ctx.user.role not in {"clinician", "facility_admin"}:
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


# -------------------- WebRTC P2P Signalling Room Broker --------------------

_ws_rooms: dict[str, list[tuple[WebSocket, str]]] = {}


@router.websocket("/ws/carelink/{session_id}")
async def carelink_signalling(ws: WebSocket, session_id: str, token: str = ""):
    db_sid = verify_session_token(token) if token else None
    if not db_sid:
        await ws.close(code=4401)
        return
    peer_id = "peer"
    with SessionLocal() as db:
        sess = db.query(UserSession).filter(UserSession.id == db_sid, UserSession.revoked_at.is_(None)).first()
        exp = sess.expires_at if sess else None
        if exp is not None and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if not sess or (exp and exp < datetime.now(timezone.utc)):
            await ws.close(code=4401)
            return
        peer_id = sess.user_id
    await ws.accept()
    room = _ws_rooms.setdefault(session_id, [])
    entry = (ws, peer_id)
    room.append(entry)

    # Notify existing peers that a peer joined and tell newcomer peer count
    await ws.send_text(json.dumps({"type": "room_ready", "sessionId": session_id, "peers": len(room)}))
    for peer_ws, _pid in list(room):
        if peer_ws is not ws:
            try:
                await peer_ws.send_text(json.dumps({"type": "peer_joined", "peerId": peer_id, "peers": len(room)}))
            except Exception:
                pass
    try:
        while True:
            msg = await ws.receive_text()
            # Forward SDP offers/answers, ICE candidates, and transfer telemetry cleanly
            for peer_ws, _pid in list(room):
                if peer_ws is not ws:
                    await peer_ws.send_text(msg)
    except WebSocketDisconnect:
        if entry in room:
            room.remove(entry)
        for peer_ws, _pid in list(room):
            try:
                await peer_ws.send_text(json.dumps({"type": "peer_left", "peerId": peer_id, "peers": len(room)}))
            except Exception:
                pass
        if not room:
            _ws_rooms.pop(session_id, None)
