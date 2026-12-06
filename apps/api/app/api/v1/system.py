from __future__ import annotations

import hashlib
import ipaddress
import json
import socket
from typing import Any, Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.ai_providers import generate_with_fallback
from app.core.cache import app_cache
from app.core.config import get_settings
from app.db.session import get_db

router = APIRouter(tags=["system"])


def _discover_lan_ipv4s() -> list[str]:
    ips: list[str] = []
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = str(info[4][0])
            addr = ipaddress.ip_address(ip)
            if not addr.is_loopback and not addr.is_link_local:
                if ip not in ips:
                    ips.append(ip)
    except Exception:
        pass
    if not ips:
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(("8.8.8.8", 80))
                ip = str(s.getsockname()[0])
                if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                    ips.append(ip)
        except Exception:
            pass
    return ips


@router.get("/health")
def health():
    settings = get_settings()
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "env": settings.APP_ENV,
        "host": settings.APP_HOST,
        "port": settings.APP_PORT,
    }


@router.get("/ready")
def ready(db: Session = Depends(get_db)):
    settings = get_settings()
    db.execute(text("SELECT 1"))
    return {
        "status": "ready",
        "database": "postgresql" if settings.DATABASE_URL else "sqlite-local",
        "storage": "minio" if settings.MINIO_ENDPOINT else "local-aes256gcm-vault",
        "firebase_configured": settings.firebase_configured,
        "smtp_configured": settings.smtp_configured,
        "sms_configured": settings.sms_configured,
        "orthanc_configured": bool(settings.orthanc_url),
        "hf_token_configured": bool(settings.HF_TOKEN),
        "groq_configured": settings.groq_configured,
        "gemini_configured": settings.gemini_configured,
        "clerk_configured": bool(settings.CLERK_SECRET_KEY or settings.CLERK_FRONTEND_API),
        "turnstile_configured": settings.turnstile_configured,
        "turn_configured": bool(settings.effective_turn_urls),
        "cache": app_cache.stats(),
    }


@router.get("/api/v1/system/cache-stats")
def cache_stats():
    return app_cache.stats()


@router.get("/api/v1/system/network-info")
def network_info(request: Request):
    settings = get_settings()
    lan_ips = _discover_lan_ipv4s()
    primary = lan_ips[0] if lan_ips else None
    port = settings.APP_PORT
    scheme = request.url.scheme or "http"
    ws_scheme = "wss" if scheme == "https" else "ws"
    return {
        "appEnv": settings.APP_ENV,
        "bindHost": settings.APP_HOST,
        "apiPort": port,
        "lanIps": lan_ips,
        "primaryLanIp": primary,
        "suggestedApiUrl": f"{scheme}://{primary}:{port}" if primary else settings.API_BASE_URL,
        "suggestedWsUrl": f"{ws_scheme}://{primary}:{port}" if primary else settings.API_BASE_URL.replace("http", "ws", 1),
        "suggestedWebUrl": f"{scheme}://{primary}:4173" if primary else settings.APP_BASE_URL,
        "lanCorsEnabled": bool(settings.lan_cors_regex),
        "httpsRequiredForRemoteCamera": True,
        "cameraNote": (
            "Remote mobile browsers require HTTPS for navigator.mediaDevices.getUserMedia camera access. "
            "Over plain HTTP on a LAN IP, AYUSETHU provides a file-picker camera/photo fallback."
        ),
    }


class TranslateUiBody(BaseModel):
    target_lang: Literal["hi", "kn"]
    texts: list[str] = Field(min_length=1, max_length=80)


@router.post("/api/v1/system/translate")
async def translate_ui_batch(body: TranslateUiBody):
    """Translate batches of UI strings into Hindi or Kannada with 24h TTL caching."""
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in body.texts:
        s = raw.strip()
        if not s or len(s) > 400 or s in seen:
            continue
        seen.add(s)
        cleaned.append(s)

    translations: dict[str, str] = {}
    misses: list[str] = []
    for txt in cleaned:
        key = f"ui_tr:{body.target_lang}:{hashlib.sha256(txt.encode('utf-8')).hexdigest()[:20]}"
        cached = app_cache.get(key)
        if isinstance(cached, str) and cached:
            translations[txt] = cached
        else:
            misses.append(txt)

    if misses:
        lang_name = "Hindi (Devanagari script)" if body.target_lang == "hi" else "Kannada (Kannada script)"
        prompt_payload = json.dumps(misses, ensure_ascii=False)
        system_prompt = (
            f"You are an expert UI localizer for a rural healthcare web app in India. "
            f"Translate every English UI string in the JSON array into natural, clear, simple {lang_name}. "
            "Preserve numbers, units, and technical acronyms (AYUSETHU, AyuCard, DICOM, PDF, QR, SMTP, Clerk, AI, ML, 108/112, PM-JAY). "
            'Return ONLY valid JSON of the form {"items":{"original":"translated"}}.'
        )
        res = await generate_with_fallback(
            system_prompt=system_prompt,
            user_prompt=f"Translate these UI strings:\n{prompt_payload}",
            prefer="groq",
            json_mode=True,
        )
        mapped: dict[str, Any] = {}
        if res.ok:
            if isinstance(res.structured, dict):
                mapped = res.structured.get("items") if isinstance(res.structured.get("items"), dict) else res.structured
            elif res.text:
                try:
                    parsed = json.loads(res.text)
                    mapped = parsed.get("items") if isinstance(parsed, dict) and isinstance(parsed.get("items"), dict) else (parsed if isinstance(parsed, dict) else {})
                except Exception:
                    mapped = {}
        for txt in misses:
            tr_val = mapped.get(txt)
            if isinstance(tr_val, str) and tr_val.strip():
                val = tr_val.strip()
                translations[txt] = val
                key = f"ui_tr:{body.target_lang}:{hashlib.sha256(txt.encode('utf-8')).hexdigest()[:20]}"
                app_cache.set(key, val, ttl_seconds=86400)

    return {"targetLang": body.target_lang, "translations": translations}
