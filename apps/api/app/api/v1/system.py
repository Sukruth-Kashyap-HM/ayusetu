from __future__ import annotations

import ipaddress
import socket

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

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
        "clerk_configured": bool(settings.CLERK_SECRET_KEY),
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
