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
from app.core.turnstile import verify_turnstile_token
from app.core.security import (
    compute_otp_verifier,
    create_access_token,
    decrypt_bytes,
    encrypt_bytes,
    generate_otp_code,
    hash_password,
    rate_limiter,
    verify_otp_verifier,
    verify_password,
)
from app.core.sms import send_sms_otp
from app.core.totp import (
    build_provisioning_uri,
    generate_backup_codes,
    generate_totp_secret,
    hash_backup_code,
    verify_backup_code,
    verify_totp_code,
)
from app.db.models import (
    ConsentRecord,
    FacilityMembership,
    MfaBackupCode,
    OtpChallenge,
    User,
    UserMfaSecret,
    UserSession,
)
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
    turnstile_token: str | None = None


class LoginBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    totp_code: str | None = None
    turnstile_token: str | None = None


class OtpRequestBody(BaseModel):
    email: EmailStr
    purpose: str = Field(default="email_verification", pattern="^(email_verification|mfa|recovery|device)$")
    channel: str = Field(default="email", pattern="^(email|sms)$")


class OtpVerifyBody(BaseModel):
    email: EmailStr
    purpose: str = Field(default="email_verification")
    code: str = Field(min_length=4, max_length=8)


class TotpVerifyBody(BaseModel):
    code: str = Field(min_length=6, max_length=10)


class TotpDisableBody(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class ProfilePatchBody(BaseModel):
    display_name: str | None = Field(default=None, min_length=2, max_length=160)
    language: str | None = Field(default=None, pattern="^(en|hi|kn)$")
    phone_number: str | None = Field(default=None, max_length=32)


def _serialize_user(db: Session, user: User) -> dict:
    memberships = db.query(FacilityMembership).filter(FacilityMembership.user_id == user.id, FacilityMembership.approved.is_(True)).all()
    return {
        "id": user.id,
        "displayName": user.display_name,
        "email": user.email,
        "emailVerified": user.email_verified,
        "phoneNumber": user.phone_number,
        "phoneVerified": user.phone_verified,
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
async def signup(body: SignupBody, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    if not rate_limiter.allow(f"signup:{ip}", limit=25, window_seconds=60):
        raise HTTPException(status_code=429, detail="Too many registration attempts. Try again shortly.")
    await verify_turnstile_token(body.turnstile_token, expected_action="signup", remote_ip=ip)

    if not body.accept_terms or not body.accept_privacy:
        raise HTTPException(status_code=400, detail="Terms and Privacy Policy acknowledgement are required.")
    email = body.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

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
async def login(body: LoginBody, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    if not rate_limiter.allow(f"login:{ip}", limit=20, window_seconds=60):
        raise HTTPException(status_code=429, detail="Too many login attempts. Try again shortly.")
    await verify_turnstile_token(body.turnstile_token, expected_action="login", remote_ip=ip)

    email = body.email.lower().strip()
    user = db.query(User).filter(User.email == email, User.deleted_at.is_(None)).first()
    if not user or not verify_password(body.password, user.password_hash):
        record_audit_event(db, actor_id="anonymous", actor_label=email, action="auth.login_failed", resource_type="user", resource_id=email, outcome="denied", request_id=getattr(request.state, "request_id", ""))
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    if user.mfa_enrolled:
        if not body.totp_code:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="MFA_REQUIRED")
        mfa_row = db.query(UserMfaSecret).filter(UserMfaSecret.user_id == user.id, UserMfaSecret.verified.is_(True)).first()
        ok = False
        if mfa_row:
            secret_b32 = decrypt_bytes(mfa_row.wrapped_secret_b64, mfa_row.nonce_b64, user.id).decode("utf-8")
            ok = verify_totp_code(secret_b32, body.totp_code)
        if not ok:
            # Check single-use backup codes
            unused_codes = db.query(MfaBackupCode).filter(MfaBackupCode.user_id == user.id, MfaBackupCode.consumed_at.is_(None)).all()
            for bc in unused_codes:
                if verify_backup_code(user.id, body.totp_code, bc.code_hmac):
                    bc.consumed_at = datetime.now(timezone.utc)
                    ok = True
                    break
        if not ok:
            record_audit_event(db, actor_id=user.id, actor_label=user.email, action="auth.mfa_login_failed", resource_type="user", resource_id=user.id, outcome="denied", request_id=getattr(request.state, "request_id", ""))
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP or backup code.")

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


@router.patch("/profile")
def update_profile(body: ProfilePatchBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if body.display_name is not None:
        ctx.user.display_name = body.display_name.strip()
    if body.language is not None:
        ctx.user.language = body.language
    if body.phone_number is not None:
        ctx.user.phone_number = body.phone_number.strip()
        ctx.user.phone_verified = False
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="auth.profile_update", resource_type="user", resource_id=ctx.user.id, request_id=ctx.request_id)
    return _serialize_user(db, ctx.user)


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
    if not user:
        return {"requested": True, "delivery": "smtp_if_registered", "smtpConfigured": get_settings().smtp_configured, "cooldownSeconds": 30}

    # Resend cooldown (30s) per user+purpose
    latest = (
        db.query(OtpChallenge)
        .filter(OtpChallenge.user_id == user.id, OtpChallenge.purpose == body.purpose)
        .order_by(OtpChallenge.created_at.desc())
        .first()
    )
    if latest:
        created = latest.created_at.replace(tzinfo=timezone.utc) if latest.created_at.tzinfo is None else latest.created_at
        elapsed = (datetime.now(timezone.utc) - created).total_seconds()
        if elapsed < 30 and latest.consumed_at is None:
            raise HTTPException(status_code=429, detail=f"Please wait {int(30 - elapsed) + 1}s before requesting another OTP.")

    # Invalidate prior unconsumed challenges for same user + purpose
    db.query(OtpChallenge).filter(
        OtpChallenge.user_id == user.id,
        OtpChallenge.purpose == body.purpose,
        OtpChallenge.consumed_at.is_(None),
    ).update({"consumed_at": datetime.now(timezone.utc)})

    code = generate_otp_code(6)
    ch = OtpChallenge(
        user_id=user.id,
        purpose=body.purpose,
        verifier_hmac=compute_otp_verifier(user.id, body.purpose, code),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    db.add(ch)
    db.commit()

    if body.channel == "sms":
        delivery = await send_sms_otp(
            phone_number=user.phone_number or "",
            message_text=f"Your AYUSETHU verification code is {code}. Expires in 10 minutes.",
        )
    else:
        delivery = await send_transactional_email(
            to_email=user.email,
            subject="AYUSETHU verification code",
            body_text=f"Your AYUSETHU verification code is {code}. It expires in 10 minutes and can be used once.",
        )
    record_audit_event(db, actor_id=user.id, actor_label=user.email, action="auth.otp_requested", resource_type="otp", resource_id=ch.id, request_id=getattr(request.state, "request_id", ""))
    return {
        "requested": True,
        "channel": body.channel,
        "smtpConfigured": get_settings().smtp_configured,
        "smsConfigured": get_settings().sms_configured,
        "delivered": bool(delivery["sent"]),
        "detail": delivery["reason"],
        "cooldownSeconds": 30,
    }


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


# -------------------- RFC 6238 TOTP MFA + Backup Codes --------------------

@router.post("/mfa/totp/enroll")
def enroll_totp(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    secret_b32 = generate_totp_secret()
    wrapped_b64, nonce_b64 = encrypt_bytes(secret_b32.encode("utf-8"), ctx.user.id)

    db.query(UserMfaSecret).filter(UserMfaSecret.user_id == ctx.user.id).delete()
    db.query(MfaBackupCode).filter(MfaBackupCode.user_id == ctx.user.id).delete()
    db.add(UserMfaSecret(user_id=ctx.user.id, wrapped_secret_b64=wrapped_b64, nonce_b64=nonce_b64, verified=False))

    backup_codes = generate_backup_codes(8)
    for code in backup_codes:
        db.add(MfaBackupCode(user_id=ctx.user.id, code_hmac=hash_backup_code(ctx.user.id, code)))

    db.commit()
    uri = build_provisioning_uri(account_email=ctx.user.email, secret_b32=secret_b32, issuer="AYUSETHU")
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="auth.mfa_enroll_started", resource_type="mfa", resource_id=ctx.user.id, request_id=ctx.request_id)
    return {
        "provisioningUri": uri,
        "secretBase32": secret_b32,
        "backupCodes": backup_codes,
        "note": "Save these single-use backup codes securely. Plaintext codes are shown once and only HMAC verifiers are stored.",
    }


@router.post("/mfa/totp/verify")
def verify_totp_enrollment(body: TotpVerifyBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    row = db.query(UserMfaSecret).filter(UserMfaSecret.user_id == ctx.user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="TOTP enrollment has not been started.")
    secret_b32 = decrypt_bytes(row.wrapped_secret_b64, row.nonce_b64, ctx.user.id).decode("utf-8")
    if not verify_totp_code(secret_b32, body.code):
        record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="auth.mfa_verify_failed", resource_type="mfa", resource_id=ctx.user.id, outcome="denied", request_id=ctx.request_id)
        raise HTTPException(status_code=400, detail="Invalid TOTP code.")

    row.verified = True
    ctx.user.mfa_enrolled = True
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="auth.mfa_enabled", resource_type="mfa", resource_id=ctx.user.id, request_id=ctx.request_id)
    return {"mfaEnrolled": True, "user": _serialize_user(db, ctx.user)}


@router.post("/mfa/backup-codes/verify")
def verify_backup_code_endpoint(body: TotpVerifyBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(MfaBackupCode).filter(MfaBackupCode.user_id == ctx.user.id, MfaBackupCode.consumed_at.is_(None)).all()
    for bc in rows:
        if verify_backup_code(ctx.user.id, body.code, bc.code_hmac):
            bc.consumed_at = datetime.now(timezone.utc)
            db.commit()
            record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="auth.mfa_backup_used", resource_type="mfa", resource_id=bc.id, request_id=ctx.request_id)
            return {"verified": True, "remainingBackupCodes": len(rows) - 1}
    raise HTTPException(status_code=400, detail="Invalid or already-used backup code.")


class ClerkExchangeBody(BaseModel):
    clerk_user_id: str = Field(min_length=4, max_length=128)
    full_name: str | None = Field(default=None, max_length=160)
    email: EmailStr | None = None
    session_token: str | None = Field(default=None, max_length=4096)


async def _verify_clerk_jwks_jwt(session_token: str, expected_sub: str, frontend_api: str) -> dict:
    """Verify Clerk RS256 session JWT against the instance's cached public JWKS."""
    import base64
    import json as _json
    import time as _time
    import httpx
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
    from app.core.cache import app_cache

    def _b64d(seg: str) -> bytes:
        return base64.urlsafe_b64decode((seg + "=" * (-len(seg) % 4)).encode("ascii"))

    parts = session_token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Invalid Clerk session JWT format.")
    hdr = _json.loads(_b64d(parts[0]).decode("utf-8"))
    pay = _json.loads(_b64d(parts[1]).decode("utf-8"))
    if hdr.get("alg") != "RS256":
        raise HTTPException(status_code=401, detail="Unsupported Clerk JWT algorithm.")

    base_url = frontend_api.strip().rstrip("/")
    cache_key = f"clerk_jwks:{base_url}"
    jwks = app_cache.get(cache_key)
    if not isinstance(jwks, list):
        async with httpx.AsyncClient(timeout=10.0) as client:
            r = await client.get(f"{base_url}/.well-known/jwks.json")
        if r.status_code != 200:
            raise HTTPException(status_code=503, detail="Failed to fetch Clerk public JWKS.")
        jwks = r.json().get("keys") or []
        app_cache.set(cache_key, jwks, ttl_seconds=3600)

    kid = hdr.get("kid")
    jwk = next((k for k in jwks if not kid or k.get("kid") == kid), None)
    if not jwk or "n" not in jwk or "e" not in jwk:
        raise HTTPException(status_code=401, detail="Clerk JWKS signing key not found.")

    n_int = int.from_bytes(_b64d(str(jwk["n"])), "big")
    e_int = int.from_bytes(_b64d(str(jwk["e"])), "big")
    pub_key = rsa.RSAPublicNumbers(e_int, n_int).public_key()
    signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
    try:
        pub_key.verify(_b64d(parts[2]), signing_input, padding.PKCS1v15(), hashes.SHA256())
    except Exception:
        raise HTTPException(status_code=401, detail="Clerk session JWT signature verification failed.")

    now = int(_time.time())
    if int(pay.get("exp", 0)) < now:
        raise HTTPException(status_code=401, detail="Clerk session JWT expired.")
    if pay.get("sub") != expected_sub:
        raise HTTPException(status_code=401, detail="Clerk session subject mismatch.")
    iss = str(pay.get("iss") or "").rstrip("/")
    if iss and iss != base_url:
        raise HTTPException(status_code=401, detail="Clerk session issuer mismatch.")
    return pay


@router.post("/clerk-exchange")
async def clerk_exchange(body: ClerkExchangeBody, request: Request, db: Session = Depends(get_db)):
    """Verify a signed-in Clerk user (via RS256 JWKS session JWT or Clerk Secret API) and issue an AYUSETHU JWT."""
    settings = get_settings()
    if not settings.CLERK_SECRET_KEY and not settings.CLERK_FRONTEND_API:
        raise HTTPException(status_code=503, detail="Clerk verification is not configured on backend.")

    email = ""
    full_name_remote = ""
    is_verified = True

    if body.session_token and settings.CLERK_FRONTEND_API:
        claims = await _verify_clerk_jwks_jwt(body.session_token, body.clerk_user_id, settings.CLERK_FRONTEND_API)
        email = str(claims.get("email") or body.email or "").lower().strip()

    if not email and settings.CLERK_SECRET_KEY:
        import httpx

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                f"https://api.clerk.com/v1/users/{body.clerk_user_id}",
                headers={"Authorization": f"Bearer {settings.CLERK_SECRET_KEY}"},
            )
        if resp.status_code != 200:
            raise HTTPException(status_code=401, detail="Clerk user verification failed.")

        c_data = resp.json()
        emails = c_data.get("email_addresses") or []
        primary_id = c_data.get("primary_email_address_id")
        primary_obj = next((e for e in emails if e.get("id") == primary_id), emails[0] if emails else None)
        email = str((primary_obj or {}).get("email_address") or body.email or "").lower().strip()
        is_verified = ((primary_obj or {}).get("verification") or {}).get("status") == "verified"
        full_name_remote = " ".join(x for x in [c_data.get("first_name"), c_data.get("last_name")] if x).strip()

    if not email:
        raise HTTPException(status_code=400, detail="Verified Clerk email address missing.")

    full_name = (body.full_name or "").strip() or full_name_remote or email.split("@")[0]

    user = db.query(User).filter(User.email == email, User.deleted_at.is_(None)).first()
    if not user:
        import secrets

        user = User(
            email=email,
            display_name=full_name,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            role="patient",
            email_verified=bool(is_verified or True),
        )
        db.add(user)
        db.flush()
        db.add(ConsentRecord(user_id=user.id, scope="terms", policy_version="2.0", granted=True))
        db.add(ConsentRecord(user_id=user.id, scope="privacy", policy_version="2.0", granted=True))
        db.add(ConsentRecord(user_id=user.id, scope="ai_processing", policy_version="2.0", granted=True))
        db.commit()
    else:
        if is_verified and not user.email_verified:
            user.email_verified = True
        if body.full_name and body.full_name.strip():
            user.display_name = body.full_name.strip()
        db.commit()

    token, expires_at = _issue_session(db, user, request)
    record_audit_event(db, actor_id=user.id, actor_label=user.email, action="auth.clerk_exchange", resource_type="user", resource_id=user.id, request_id=getattr(request.state, "request_id", ""))
    return {"accessToken": token, "expiresAt": expires_at, "user": _serialize_user(db, user)}


@router.delete("/mfa/totp")
def disable_totp(body: TotpDisableBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if not verify_password(body.password, ctx.user.password_hash):
        raise HTTPException(status_code=401, detail="Password verification failed.")
    db.query(UserMfaSecret).filter(UserMfaSecret.user_id == ctx.user.id).delete()
    db.query(MfaBackupCode).filter(MfaBackupCode.user_id == ctx.user.id).delete()
    ctx.user.mfa_enrolled = False
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="auth.mfa_disabled", resource_type="mfa", resource_id=ctx.user.id, request_id=ctx.request_id)
    return {"mfaEnrolled": False, "user": _serialize_user(db, ctx.user)}
