from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db

router = APIRouter(tags=["system"])


@router.get("/health")
def health():
    settings = get_settings()
    return {"status": "ok", "app": settings.APP_NAME, "env": settings.APP_ENV}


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
        "orthanc_configured": bool(settings.ORTHANC_BASE_URL),
        "hf_token_configured": bool(settings.HF_TOKEN),
    }
