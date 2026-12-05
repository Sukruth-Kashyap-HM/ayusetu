from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.core.audit import record_audit_event
from app.core.config import get_settings
from app.core.ephemeral_chat import ephemeral_chat_store
from app.core.mailer import send_transactional_email
from app.core.security import (
    compute_otp_verifier,
    create_access_token,
    generate_otp_code,
    hash_password,
    rate_limiter,
    verify_otp_verifier,
    verify_password,
)
from app.db.models import ConsentRecord, FacilityMembership, OtpChallenge, User, UserSession
from app.db.session import get_db

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


class SignupBody(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    requested_role: str = Field(default="patient")
    accept_terms: bool
    accept_privacy: bool
    ai_consent: bool = False


class LoginBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class OtpRequestBody(BaseModel):
    email: EmailStr
    purpose: str = Field(default="email_verification", pattern="^(email_verification|mfa|recovery|device)$")


class OtpVerifyBody(BaseModel):
    email: EmailStr
    purpose: str = Field(default="email_verification")
    code: str = Field(min_length=4, max_length=8)


def _serialize_user(db: Session, user: User) -> dict:
    memberships = db.query(FacilityMembership).filter(FacilityMembership.user_id == user.id, FacilityMembership.approved.is_(True)).all()
    return {
        "id": user.id,
        "displayName": user.display_name,
        "email": user.email,
        "emailVerified": user.email_verified,
        "roles": [user.role],
        "requestedRole": user.requested_role,
        "facilities": [{"facilityId": m.facility_id, "facilityName": "Authorised Facility", "roles": [m.role]} for m in memberships],
        "mfaEnrolled": user.mfa_enrolled,
        "language": user.language,
    }


def _issue_session(db: Session, user: User, request: Request) -> tuple[str, str]:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=12)
    sess = UserSession(
        user_id=user.id,
        user_agent=(request.headers.get("user-agent") or "")[:250],
        ip_address=(request.client.host if request.client else ""),
        expires_at=expires,
    )
    db.add(sess)
    db.commit()
    token = create_access_token({"sub": user.id, "sid": sess.id, "role": user.role}, ttl_seconds=12 * 3600)
    return token, expires.isoformat()


@router.post("/signup", status_code=201)
def signup(body: SignupBody, request: Request, db: Session = Depends(get_db)):
    if not body.accept_terms or not body.accept_privacy:
        raise HTTPException(status_code=400, detail="Terms and Privacy Policy acknowledgement are required.")
    email = body.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    # Never allow self-granting of privileged roles; record requested_role for admin review.
    safe_req_role = body.requested_role if body.requested_role in {"patient", "clinician", "chw", "facility_operator", "caregiver"} else "patient"
    user = User(
        email=email,
        display_name=body.full_name.strip(),
        password_hash=hash_password(body.password),
        role="patient",
        requested_role=safe_req_role if safe_req_role != "patient" else None,
        email_verified=False,
    )
    db.add(user)
    db.flush()

    db.add(ConsentRecord(user_id=user.id, scope="terms", policy_version="1.0", granted=True))
    db.add(ConsentRecord(user_id=user.id, scope="privacy", policy_version="1.0", granted=True))
    if body.ai_consent:
        db.add(ConsentRecord(user_id=user.id, scope="ai_processing", policy_version="1.0", granted=True))
    db.commit()

    token, expires_at = _issue_session(db, user, request)
    record_audit_event(db, actor_id=user.id, actor_label=user.email, action="auth.signup", resource_type="user", resource_id=user.id, request_id=getattr(request.state, "request_id", ""))
    return {"accessToken": token, "expiresAt": expires_at, "user": _serialize_user(db, user)}


@router.post("/login")
def login(body: LoginBody, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    if not rate_limiter.allow(f"login:{ip}", limit=20, window_seconds=60):
        raise HTTPException(status_code=429, detail="Too many login attempts. Try again shortly.")

    email = body.email.lower().strip()
    user = db.query(User).filter(User.email == email, User.deleted_at.is_(None)).first()
    if not user or not verify_password(body.password, user.password_hash):
        record_audit_event(db, actor_id="anonymous", actor_label=email, action="auth.login_failed", resource_type="user", resource_id=email, outcome="denied", request_id=getattr(request.state, "request_id", ""))
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    token, expires_at = _issue_session(db, user, request)
    record_audit_event(db, actor_id=user.id, actor_label=user.email, action="auth.login", resource_type="user", resource_id=user.id, request_id=getattr(request.state, "request_id", ""))
    return {"accessToken": token, "expiresAt": expires_at, "user": _serialize_user(db, user)}


@router.post("/logout")
def logout(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    sess = db.query(UserSession).filter(UserSession.id == ctx.session_id).first()
    if sess:
        sess.revoked_at = datetime.now(timezone.utc)
        db.commit()
    ephemeral_chat_store.wipe_user(ctx.user.id)
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="auth.logout", resource_type="session", resource_id=ctx.session_id, request_id=ctx.request_id)
    return {"revoked": True}


@router.post("/session")
def validate_session(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    return {"user": _serialize_user(db, ctx.user), "expiresAt": (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()}


@router.get("/sessions")
def list_sessions(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(UserSession).filter(UserSession.user_id == ctx.user.id, UserSession.revoked_at.is_(None)).order_by(UserSession.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "userAgent": r.user_agent,
            "ipAddress": r.ip_address,
            "createdAt": r.created_at.isoformat(),
            "expiresAt": r.expires_at.isoformat(),
            "current": r.id == ctx.session_id,
        }
        for r in rows
    ]


@router.delete("/sessions/{sid}")
def revoke_session(sid: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    sess = db.query(UserSession).filter(UserSession.id == sid, UserSession.user_id == ctx.user.id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")
    sess.revoked_at = datetime.now(timezone.utc)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="auth.session_revoke", resource_type="session", resource_id=sid, request_id=ctx.request_id)
    return {"revoked": True}


@router.post("/otp/request")
async def request_otp(body: OtpRequestBody, request: Request, db: Session = Depends(get_db)):
    email = body.email.lower().strip()
    if not rate_limiter.allow(f"otp:{email}", limit=5, window_seconds=300):
        raise HTTPException(status_code=429, detail="OTP rate limit exceeded. Wait before requesting another code.")

    user = db.query(User).filter(User.email == email, User.deleted_at.is_(None)).first()
    # Prevent account enumeration: respond uniformly even if email is unknown.
    if not user:
        return {"requested": True, "delivery": "smtp_if_registered", "smtpConfigured": get_settings().smtp_configured}

    # Invalidate prior unconsumed challenges for same user + purpose
    db.query(OtpChallenge).filter(OtpChallenge.user_id == user.id, OtpChallenge.purpose == body.purpose, OtpChallenge.consumed_at.is_(None)).update({"consumed_at": datetime.now(timezone.utc)})

    code = generate_otp_code(6)
    ch = OtpChallenge(
        user_id=user.id,
        purpose=body.purpose,
        verifier_hmac=compute_otp_verifier(user.id, body.purpose, code),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    db.add(ch)
    db.commit()

    delivery = await send_transactional_email(
        to_email=user.email,
        subject="AYUSETHU verification code",
        body_text=f"Your AYUSETHU verification code is {code}. It expires in 10 minutes and can be used once.",
    )
    # NEVER return or log the OTP value.
    record_audit_event(db, actor_id=user.id, actor_label=user.email, action="auth.otp_requested", resource_type="otp", resource_id=ch.id, request_id=getattr(request.state, "request_id", ""))
    return {"requested": True, "smtpConfigured": get_settings().smtp_configured, "delivered": bool(delivery["sent"]), "detail": delivery["reason"]}


@router.post("/otp/verify")
def verify_otp(body: OtpVerifyBody, request: Request, db: Session = Depends(get_db)):
    email = body.email.lower().strip()
    user = db.query(User).filter(User.email == email, User.deleted_at.is_(None)).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")

    ch = (
        db.query(OtpChallenge)
        .filter(OtpChallenge.user_id == user.id, OtpChallenge.purpose == body.purpose, OtpChallenge.consumed_at.is_(None))
        .order_by(OtpChallenge.created_at.desc())
        .first()
    )
    now = datetime.now(timezone.utc)
    exp = ch.expires_at.replace(tzinfo=timezone.utc) if (ch and ch.expires_at.tzinfo is None) else (ch.expires_at if ch else None)
    if not ch or (exp and exp < now) or ch.attempts >= ch.max_attempts:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")

    ch.attempts += 1
    if not verify_otp_verifier(user.id, body.purpose, body.code.strip(), ch.verifier_hmac):
        db.commit()
        record_audit_event(db, actor_id=user.id, actor_label=user.email, action="auth.otp_failed", resource_type="otp", resource_id=ch.id, outcome="denied", request_id=getattr(request.state, "request_id", ""))
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")

    ch.consumed_at = now
    if body.purpose == "email_verification":
        user.email_verified = True
    db.commit()
    record_audit_event(db, actor_id=user.id, actor_label=user.email, action="auth.otp_verified", resource_type="otp", resource_id=ch.id, request_id=getattr(request.state, "request_id", ""))
    return {"verified": True, "user": _serialize_user(db, user)}
