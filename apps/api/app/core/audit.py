from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.db.models import AuditEvent


def record_audit_event(
    db: Session,
    *,
    actor_id: str,
    actor_label: str,
    action: str,
    resource_type: str,
    resource_id: str,
    outcome: str = "success",
    facility_id: str | None = None,
    request_id: str = "",
) -> AuditEvent:
    last = db.query(AuditEvent).order_by(AuditEvent.event_time.desc(), AuditEvent.id.desc()).first()
    prev_hash = last.event_hash if last else ("0" * 64)
    now = datetime.now(timezone.utc)
    payload = f"{prev_hash}|{actor_id}|{action}|{resource_type}|{resource_id}|{outcome}|{now.isoformat()}"
    ev_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    ev = AuditEvent(
        actor_id=actor_id,
        actor_label=actor_label,
        facility_id=facility_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        outcome=outcome,
        request_id=request_id,
        previous_hash=prev_hash,
        event_hash=ev_hash,
        event_time=now,
    )
    db.add(ev)
    db.commit()
    return ev
