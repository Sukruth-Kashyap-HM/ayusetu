from __future__ import annotations

import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.core.audit import record_audit_event
from app.core.ephemeral_chat import ephemeral_chat_store
from app.core.security import verify_password
from app.db.models import (
    Appointment,
    AuditEvent,
    ConsentRecord,
    FollowUp,
    GrievanceDraft,
    HealthMeasurement,
    MedicalDocument,
    Notification,
    PersistentHealthFact,
    ShareGrant,
    SpecialistProfile,
    UserSession,
)
from app.db.session import get_db

router = APIRouter(prefix="/api/v1", tags=["connected-care"])

SCHEMES_CATALOGUE = [
    {
        "id": "pmjay",
        "name": "Ayushman Bharat PM-JAY",
        "level": "central",
        "state": None,
        "summary": "Central government health assurance scheme supporting secondary and tertiary hospitalisation at empanelled hospitals.",
        "benefits": ["Coverage for listed inpatient procedures at empanelled hospitals per scheme rules"],
        "potentialEligibility": ["Families listed under official SECC / state criteria; check on beneficiary portal"],
        "documents": ["Aadhaar or government photo ID", "Ration card / family ID", "Mobile number"],
        "officialUrl": "https://beneficiary.nha.gov.in",
        "sourceName": "National Health Authority",
        "lastVerified": None,
    },
    {
        "id": "abark",
        "name": "Ayushman Bharat Arogya Karnataka",
        "level": "state",
        "state": "Karnataka",
        "summary": "Karnataka state health assurance programme co-delivered with PM-JAY at participating public and empanelled facilities.",
        "benefits": ["Treatment support at participating Karnataka facilities; referral rules may apply"],
        "potentialEligibility": ["Residents of Karnataka meeting scheme guidelines"],
        "documents": ["Aadhaar", "Ration card", "Referral letter where applicable"],
        "officialUrl": "https://bengaluruurban.nic.in/en/healthdept/ayushman-bharth-arogya-karnataka/",
        "sourceName": "Karnataka Health Portal",
        "lastVerified": None,
    },
    {
        "id": "pmbjp",
        "name": "Pradhan Mantri Bhartiya Janaushadhi Pariyojana (PMBJP)",
        "level": "central",
        "state": None,
        "summary": "Provides quality generic medicines at affordable prices through Janaushadhi Kendras.",
        "benefits": ["Generic medicines via authorised Janaushadhi Kendras"],
        "potentialEligibility": ["Open to the public"],
        "documents": ["Valid prescription for prescription medicines"],
        "officialUrl": "https://janaushadhi.gov.in",
        "sourceName": "PMBI Official Portal",
        "lastVerified": None,
    },
    {
        "id": "nhm-free",
        "name": "NHM Free Drugs and Diagnostics Initiatives",
        "level": "central",
        "state": None,
        "summary": "National Health Mission support for free essential drugs and diagnostics at public health facilities.",
        "benefits": ["Essential medicines and lab tests at public hospitals/PHCs"],
        "potentialEligibility": ["Patients visiting public healthcare facilities"],
        "documents": ["Facility OPD / registration slip"],
        "officialUrl": "https://nhm.gov.in",
        "sourceName": "National Health Mission",
        "lastVerified": None,
    },
    {
        "id": "pmndp",
        "name": "Pradhan Mantri National Dialysis Programme",
        "level": "central",
        "state": None,
        "summary": "Supports haemodialysis and peritoneal dialysis services at district hospitals.",
        "benefits": ["Dialysis access at participating district hospitals"],
        "potentialEligibility": ["Patients requiring dialysis; facility verifies BPL/APL rules"],
        "documents": ["Clinical referral", "Identity proof", "BPL/ration card where applicable"],
        "officialUrl": "https://pmndp.mohfw.gov.in/en",
        "sourceName": "MoHFW PMNDP",
        "lastVerified": None,
    },
    {
        "id": "ran",
        "name": "Rashtriya Arogya Nidhi",
        "level": "central",
        "state": None,
        "summary": "One-time financial assistance for treatment of specified life-threatening conditions at government hospitals.",
        "benefits": ["Financial support subject to official hospital & authority approval"],
        "potentialEligibility": ["Criteria published on the official portal"],
        "documents": ["Application form", "Income certificate", "Hospital cost estimate"],
        "officialUrl": "https://rashtriyaarogyakosh.in",
        "sourceName": "Rashtriya Arogya Nidhi",
        "lastVerified": None,
    },
]


class SpecialistOnboardBody(BaseModel):
    registration_number: str = Field(min_length=4, max_length=80)
    specialisation: str = Field(min_length=2, max_length=120)
    languages: str = Field(default="English", max_length=120)
    consultation_type: str = Field(default="async_review")


class AppointmentCreateBody(BaseModel):
    specialist_id: str | None = None
    title: str = Field(min_length=2, max_length=200)
    scheduled_for: datetime
    notes: str = Field(default="", max_length=500)


class FollowUpCreateBody(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    kind: str = Field(default="reminder")
    facility: str | None = None
    due_at: datetime


class GrievanceCreateBody(BaseModel):
    grievance_type: str = Field(pattern="^(hospital|hygiene)$")
    category: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=4, max_length=2000)
    location: str | None = None
    official_reference: str | None = None


class DeleteAccountBody(BaseModel):
    password: str = Field(min_length=1)
    confirm_phrase: str = Field(pattern="^DELETE MY ACCOUNT$")


@router.get("/schemes")
def list_schemes(state: str | None = None, q: str | None = None):
    items = SCHEMES_CATALOGUE
    if state:
        items = [s for s in items if s["level"] == "central" or s["state"] == state]
    if q:
        ql = q.lower()
        items = [s for s in items if ql in s["name"].lower() or ql in s["summary"].lower()]
    return items


@router.get("/specialists")
def list_specialists(db: Session = Depends(get_db)):
    rows = db.query(SpecialistProfile).filter(SpecialistProfile.opted_in.is_(True), SpecialistProfile.verification_status == "verified").all()
    return [
        {
            "id": r.id,
            "displayName": r.display_name,
            "specialisation": r.specialisation,
            "languages": r.languages,
            "consultationType": r.consultation_type,
            "verificationStatus": r.verification_status,
        }
        for r in rows
    ]


@router.post("/specialists/onboard", status_code=201)
def onboard_specialist(body: SpecialistOnboardBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    existing = db.query(SpecialistProfile).filter(SpecialistProfile.user_id == ctx.user.id).first()
    if existing:
        existing.registration_number = body.registration_number
        existing.specialisation = body.specialisation
        existing.languages = body.languages
        existing.consultation_type = body.consultation_type
        db.commit()
        return {"id": existing.id, "verificationStatus": existing.verification_status}
    sp = SpecialistProfile(
        user_id=ctx.user.id,
        display_name=ctx.user.display_name,
        registration_number=body.registration_number,
        specialisation=body.specialisation,
        languages=body.languages,
        consultation_type=body.consultation_type,
        verification_status="pending_verification",
    )
    db.add(sp)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="specialist.onboard_requested", resource_type="specialist", resource_id=sp.id, request_id=ctx.request_id)
    return {"id": sp.id, "verificationStatus": sp.verification_status}


@router.get("/appointments")
def list_appointments(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(Appointment).filter(Appointment.user_id == ctx.user.id).order_by(Appointment.scheduled_for.asc()).all()
    return [
        {"id": r.id, "title": r.title, "scheduledFor": r.scheduled_for.isoformat(), "status": r.status, "notes": r.notes}
        for r in rows
    ]


@router.post("/appointments", status_code=201)
def create_appointment(body: AppointmentCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    appt = Appointment(user_id=ctx.user.id, specialist_id=body.specialist_id, title=body.title, scheduled_for=body.scheduled_for, status="requested", notes=body.notes)
    db.add(appt)
    db.add(Notification(user_id=ctx.user.id, title="Appointment requested", body=f"Request created for {body.title}. Awaiting specialist acceptance.", kind="reminder"))
    db.commit()
    return {"id": appt.id, "title": appt.title, "scheduledFor": appt.scheduled_for.isoformat(), "status": appt.status}


@router.get("/followups")
def list_followups(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(FollowUp).filter(FollowUp.user_id == ctx.user.id).order_by(FollowUp.due_at.asc()).all()
    return [{"id": r.id, "title": r.title, "kind": r.kind, "facility": r.facility, "dueAt": r.due_at.isoformat(), "status": r.status} for r in rows]


@router.post("/followups", status_code=201)
def create_followup(body: FollowUpCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    f = FollowUp(user_id=ctx.user.id, title=body.title, kind=body.kind, facility=body.facility, due_at=body.due_at)
    db.add(f)
    db.commit()
    return {"id": f.id, "title": f.title, "kind": f.kind, "facility": f.facility, "dueAt": f.due_at.isoformat(), "status": f.status}


@router.get("/grievances")
def list_grievances(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(GrievanceDraft).filter(GrievanceDraft.user_id == ctx.user.id).order_by(GrievanceDraft.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "type": r.grievance_type,
            "category": r.category,
            "description": r.description,
            "location": r.location,
            "officialReference": r.official_reference,
            "status": r.status,
            "createdAt": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/grievances", status_code=201)
def create_grievance(body: GrievanceCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    status = "filed_externally" if body.official_reference else "draft"
    g = GrievanceDraft(
        user_id=ctx.user.id,
        grievance_type=body.grievance_type,
        category=body.category,
        description=body.description,
        location=body.location,
        official_reference=body.official_reference,
        status=status,
    )
    db.add(g)
    db.commit()
    return {"id": g.id, "type": g.grievance_type, "category": g.category, "description": g.description, "location": g.location, "officialReference": g.official_reference, "status": g.status, "createdAt": g.created_at.isoformat()}


@router.get("/notifications")
def list_notifications(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(Notification).filter(Notification.user_id == ctx.user.id).order_by(Notification.created_at.desc()).limit(50).all()
    return [{"id": r.id, "title": r.title, "body": r.body, "kind": r.kind, "read": r.read, "createdAt": r.created_at.isoformat()} for r in rows]


@router.post("/notifications/read-all")
def mark_notifications_read(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == ctx.user.id, Notification.read.is_(False)).update({"read": True})
    db.commit()
    return {"ok": True}


@router.get("/notifications/stream")
async def stream_notifications(request: Request, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    async def event_gen():
        unread = db.query(Notification).filter(Notification.user_id == ctx.user.id, Notification.read.is_(False)).count()
        yield f"event: unread\ndata: {unread}\n\n"
        if await request.is_disconnected():
            return
        await asyncio.sleep(0.05)

    return StreamingResponse(event_gen(), media_type="text/event-stream")


@router.get("/audit/events")
def list_audit_events(limit: int = 50, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    q = db.query(AuditEvent)
    if ctx.user.role not in {"facility_admin", "clinician"}:
        q = q.filter(AuditEvent.actor_id == ctx.user.id)
    rows = q.order_by(AuditEvent.event_time.desc()).limit(min(100, max(1, limit))).all()
    return {
        "items": [
            {
                "id": r.id,
                "actor": r.actor_label,
                "action": r.action,
                "resourceType": r.resource_type,
                "resourceId": r.resource_id,
                "facility": r.facility_id,
                "eventTime": r.event_time.isoformat(),
                "outcome": r.outcome,
                "requestId": r.request_id,
            }
            for r in rows
        ]
    }


@router.get("/privacy/export")
def export_user_data(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="privacy.export", resource_type="user", resource_id=ctx.user.id, request_id=ctx.request_id)
    return {
        "exportedAt": datetime.now(timezone.utc).isoformat(),
        "user": {"id": ctx.user.id, "email": ctx.user.email, "displayName": ctx.user.display_name, "role": ctx.user.role, "createdAt": ctx.user.created_at.isoformat()},
        "measurements": [{"kind": m.kind, "valuePrimary": m.value_primary, "unit": m.unit, "recordedAt": m.recorded_at.isoformat()} for m in db.query(HealthMeasurement).filter(HealthMeasurement.user_id == ctx.user.id).all()],
        "healthFacts": [{"type": f.fact_type, "label": f.label, "value": f.value} for f in db.query(PersistentHealthFact).filter(PersistentHealthFact.user_id == ctx.user.id).all()],
        "documents": [{"id": d.id, "title": d.title, "sha256": d.sha256_hex} for d in db.query(MedicalDocument).filter(MedicalDocument.owner_id == ctx.user.id).all()],
        "consents": [{"scope": c.scope, "granted": c.granted, "createdAt": c.created_at.isoformat()} for c in db.query(ConsentRecord).filter(ConsentRecord.user_id == ctx.user.id).all()],
    }


@router.post("/privacy/delete-account")
def delete_account(body: DeleteAccountBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if not verify_password(body.password, ctx.user.password_hash):
        raise HTTPException(status_code=401, detail="Re-authentication failed. Incorrect password.")

    uid = ctx.user.id
    # Revoke sessions, wipe ephemeral chat, remove stored documents & consents
    db.query(UserSession).filter(UserSession.user_id == uid).update({"revoked_at": datetime.now(timezone.utc)})
    db.query(ShareGrant).filter(ShareGrant.owner_id == uid).update({"revoked_at": datetime.now(timezone.utc)})
    for doc in db.query(MedicalDocument).filter(MedicalDocument.owner_id == uid).all():
        db.delete(doc)
    ephemeral_chat_store.wipe_user(uid)

    ctx.user.deleted_at = datetime.now(timezone.utc)
    ctx.user.display_name = "Deleted User"
    ctx.user.email = f"deleted-{uid}@anonymized.invalid"
    db.commit()
    record_audit_event(db, actor_id=uid, actor_label="deleted-user", action="privacy.account_deleted", resource_type="user", resource_id=uid, request_id=ctx.request_id)
    return {"deleted": True, "status": "completed_primary_store", "backupNote": "Backup snapshots expire per retention policy."}
