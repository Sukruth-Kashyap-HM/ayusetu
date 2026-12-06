from __future__ import annotations

import httpx
from fastapi import HTTPException

from app.core.config import get_settings

TURNSTILE_SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


async def verify_turnstile_token(token: str | None, *, expected_action: str, remote_ip: str = "") -> None:
    """Validate Cloudflare Turnstile human-verification token server-side (fail-closed when configured)."""
    settings = get_settings()
    if not settings.turnstile_configured:
        return

    tok = (token or "").strip()
    if not tok or len(tok) > 2048:
        raise HTTPException(
            status_code=403,
            detail="Cloudflare human verification required. Complete the 'I am not a robot' check first.",
        )

    payload = {
        "secret": settings.TURNSTILE_SECRET.strip(),
        "response": tok,
    }
    if remote_ip and remote_ip not in {"unknown", "testclient"}:
        payload["remoteip"] = remote_ip

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(TURNSTILE_SITEVERIFY_URL, data=payload)
        if resp.status_code != 200:
            raise HTTPException(status_code=403, detail=f"Cloudflare bot verification rejected request ({resp.status_code}).")
        data = resp.json()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=403, detail=f"Cloudflare bot verification unavailable ({type(exc).__name__}).")

    if not data.get("success"):
        codes = ", ".join(data.get("error-codes") or []) or "challenge-failed"
        raise HTTPException(status_code=403, detail=f"Cloudflare verification failed ({codes}). Please retry the check.")

    ret_action = str(data.get("action") or "").strip()
    if ret_action and ret_action != expected_action:
        raise HTTPException(status_code=403, detail="Cloudflare verification action mismatch.")

    allowed_hosts = settings.turnstile_hostnames_set
    ret_host = str(data.get("hostname") or "").strip().lower()
    if allowed_hosts and ret_host and ret_host not in allowed_hosts:
        raise HTTPException(status_code=403, detail="Cloudflare verification hostname is not allowlisted.")
