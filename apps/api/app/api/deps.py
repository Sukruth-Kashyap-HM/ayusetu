from __future__ import annotations

from datetime import datetime, timezone

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.models import User, UserSession
from app.db.session import get_db


class AuthContext:
    def __init__(self, user: User, session_id: str, request_id: str) -> None:
        self.user = user
        self.session_id = session_id
        self.request_id = request_id


def get_current_auth(
    request: Request,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthContext:
    rid = getattr(request.state, "request_id", "")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    token = authorization.split(" ", 1)[1].strip()
    claims = decode_access_token(token)
    if not claims:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token.")

    user_id = str(claims.get("sub", ""))
    session_id = str(claims.get("sid", ""))
    sess = db.query(UserSession).filter(UserSession.id == session_id, UserSession.user_id == user_id).first()
    now = datetime.now(timezone.utc)
    exp = sess.expires_at if sess else None
    if exp is not None and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if not sess or sess.revoked_at is not None or (exp and exp < now):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session revoked or expired.")

    user = db.query(User).filter(User.id == user_id, User.deleted_at.is_(None)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account unavailable.")

    return AuthContext(user=user, session_id=session_id, request_id=rid)


def get_optional_auth(
    request: Request,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthContext | None:
    """Return AuthContext when a valid Bearer session exists, otherwise None (for stateless AI/preview routes)."""
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    try:
        return get_current_auth(request=request, authorization=authorization, db=db)
    except HTTPException:
        return None


def require_roles(*allowed: str):
    def _dep(ctx: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if ctx.user.role not in allowed:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions for this resource.")
        return ctx

    return _dep
