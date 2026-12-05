from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.core.audit import record_audit_event
from app.db.models import ConsentRecord, HealthMeasurement, PersistentHealthFact
from app.db.session import get_db

router = APIRouter(prefix="/api/v1", tags=["health"])


class MeasurementCreate(BaseModel):
    kind: str = Field(pattern="^(blood_pressure|glucose|weight|heart_rate|spo2)$")
    value_primary: float
    value_secondary: float | None = None
    unit: str = Field(min_length=1, max_length=24)
    source: str = Field(default="user_reported", pattern="^(user_reported|imported|clinician_verified)$")
    notes: str = Field(default="", max_length=255)
    recorded_at: datetime | None = None


class FactCreate(BaseModel):
    fact_type: str = Field(pattern="^(condition|allergy|medication|measurement|history)$")
    label: str = Field(min_length=1, max_length=160)
    value: str = Field(min_length=1, max_length=255)
    unit: str | None = None
    source: str = Field(default="user_confirmed", max_length=80)
    user_consented: bool = True


class ConsentUpdate(BaseModel):
    scope: str = Field(pattern="^(ai_processing|voice|terms|privacy)$")
    granted: bool


@router.get("/measurements")
def list_measurements(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(HealthMeasurement).filter(HealthMeasurement.user_id == ctx.user.id).order_by(HealthMeasurement.recorded_at.desc()).limit(100).all()
    return [
        {
            "id": r.id,
            "kind": r.kind,
            "valuePrimary": r.value_primary,
            "valueSecondary": r.value_secondary,
            "unit": r.unit,
            "source": r.source,
            "notes": r.notes,
            "recordedAt": r.recorded_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/measurements", status_code=201)
def create_measurement(body: MeasurementCreate, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    m = HealthMeasurement(
        user_id=ctx.user.id,
        kind=body.kind,
        value_primary=body.value_primary,
        value_secondary=body.value_secondary,
        unit=body.unit,
        source=body.source,
        notes=body.notes,
        recorded_at=body.recorded_at or datetime.now(timezone.utc),
    )
    db.add(m)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="measurement.create", resource_type="measurement", resource_id=m.id, request_id=ctx.request_id)
    return {
        "id": m.id,
        "kind": m.kind,
        "valuePrimary": m.value_primary,
        "valueSecondary": m.value_secondary,
        "unit": m.unit,
        "source": m.source,
        "notes": m.notes,
        "recordedAt": m.recorded_at.isoformat(),
    }


@router.delete("/measurements/{mid}")
def delete_measurement(mid: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    m = db.query(HealthMeasurement).filter(HealthMeasurement.id == mid, HealthMeasurement.user_id == ctx.user.id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Measurement not found.")
    db.delete(m)
    db.commit()
    return {"deleted": True}


@router.get("/health-facts")
def list_facts(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(PersistentHealthFact).filter(PersistentHealthFact.user_id == ctx.user.id).order_by(PersistentHealthFact.updated_at.desc()).all()
    return [
        {
            "id": r.id,
            "factType": r.fact_type,
            "label": r.label,
            "value": r.value,
            "unit": r.unit,
            "source": r.source,
            "verificationStatus": r.verification_status,
            "userConsented": r.user_consented,
            "updatedAt": r.updated_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/health-facts", status_code=201)
def create_fact(body: FactCreate, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if not body.user_consented:
        raise HTTPException(status_code=400, detail="Explicit user consent is required to save persistent health facts.")
    f = PersistentHealthFact(
        user_id=ctx.user.id,
        fact_type=body.fact_type,
        label=body.label,
        value=body.value,
        unit=body.unit,
        source=body.source,
        user_consented=True,
    )
    db.add(f)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="health_fact.create", resource_type="health_fact", resource_id=f.id, request_id=ctx.request_id)
    return {"id": f.id, "factType": f.fact_type, "label": f.label, "value": f.value, "unit": f.unit, "source": f.source, "verificationStatus": f.verification_status, "userConsented": f.user_consented, "updatedAt": f.updated_at.isoformat()}


@router.delete("/health-facts/{fid}")
def delete_fact(fid: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    f = db.query(PersistentHealthFact).filter(PersistentHealthFact.id == fid, PersistentHealthFact.user_id == ctx.user.id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Health fact not found.")
    db.delete(f)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="health_fact.delete", resource_type="health_fact", resource_id=fid, request_id=ctx.request_id)
    return {"deleted": True}


@router.get("/consents")
def list_consents(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(ConsentRecord).filter(ConsentRecord.user_id == ctx.user.id).order_by(ConsentRecord.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "scope": r.scope,
            "policyVersion": r.policy_version,
            "granted": r.granted,
            "sourcePolicy": r.source_policy,
            "createdAt": r.created_at.isoformat(),
            "withdrawnAt": r.withdrawn_at.isoformat() if r.withdrawn_at else None,
        }
        for r in rows
    ]


@router.post("/consents")
def update_consent(body: ConsentUpdate, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rec = ConsentRecord(user_id=ctx.user.id, scope=body.scope, granted=body.granted, withdrawn_at=None if body.granted else datetime.now(timezone.utc))
    db.add(rec)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="consent.update", resource_type="consent", resource_id=body.scope, request_id=ctx.request_id)
    return {"scope": body.scope, "granted": body.granted}
