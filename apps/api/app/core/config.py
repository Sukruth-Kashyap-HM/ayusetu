from __future__ import annotations

import base64
import os
import secrets
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

API_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = API_ROOT / "data"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(API_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_ENV: str = "development"
    APP_NAME: str = "AYUSETHU"
    APP_BASE_URL: str = "http://127.0.0.1:4173"
    API_BASE_URL: str = "http://127.0.0.1:8000"
    CORS_ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://127.0.0.1:4173,http://localhost:4173"

    DATABASE_URL: str = ""
    DATABASE_MIGRATION_URL: str = ""

    REDIS_URL: str = ""
    CHAT_REDIS_URL: str = ""
    CHAT_TTL_SECONDS: int = 1800

    AUTH_SIGNING_SECRET: str = ""
    KEY_ENCRYPTION_CONFIGURATION: str = ""
    KMS_KEY_ID: str = "local-dev-kek"

    FIREBASE_PROJECT_ID: str = ""
    FIREBASE_CLIENT_EMAIL: str = ""
    FIREBASE_PRIVATE_KEY: str = ""
    GOOGLE_APPLICATION_CREDENTIALS: str = ""

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@ayusethu.local"
    SMTP_FROM_NAME: str = "AYUSETHU"
    SMTP_USE_TLS: bool = True
    SMTP_USE_SSL: bool = False

    MINIO_ENDPOINT: str = ""
    MINIO_ACCESS_KEY: str = ""
    MINIO_SECRET_KEY: str = ""
    MINIO_SECURE: bool = False
    MINIO_DOCUMENT_BUCKET: str = "ayusethu-documents"
    MINIO_ARTIFACT_BUCKET: str = "ayusethu-artifacts"

    ORTHANC_BASE_URL: str = ""
    ORTHANC_USERNAME: str = ""
    ORTHANC_PASSWORD: str = ""
    DICOMWEB_BASE_URL: str = ""

    STUN_URLS: str = "stun:stun.l.google.com:19302"
    TURN_URLS: str = ""
    TURN_SHARED_SECRET: str = ""

    HF_TOKEN: str = ""
    MEDGEMMA_MODEL_ID: str = "google/medgemma-2-e4b-it"
    MEDGEMMA_ENDPOINT: str = ""
    VERTEX_AI_ENDPOINT: str = ""
    MODEL_CACHE_DIR: str = str(DATA_DIR / "models")
    MODEL_DEVICE: str = "cpu"

    MAX_UPLOAD_BYTES: int = 50 * 1024 * 1024

    @field_validator("CHAT_TTL_SECONDS")
    @classmethod
    def check_ttl(cls, v: int) -> int:
        if v < 60 or v > 86400:
            raise ValueError("CHAT_TTL_SECONDS must be between 60 and 86400")
        return v

    @property
    def cors_origins_list(self) -> list[str]:
        return [x.strip() for x in self.CORS_ALLOWED_ORIGINS.split(",") if x.strip()]

    @property
    def effective_database_url(self) -> str:
        if self.DATABASE_URL:
            return self.DATABASE_URL
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{(DATA_DIR / 'ayusethu.db').as_posix()}"

    @property
    def vault_dir(self) -> Path:
        p = DATA_DIR / "vault"
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def signing_key_bytes(self) -> bytes:
        if self.AUTH_SIGNING_SECRET:
            return self.AUTH_SIGNING_SECRET.encode("utf-8")
        key_file = DATA_DIR / ".dev_signing_key"
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        if not key_file.exists():
            key_file.write_text(secrets.token_urlsafe(48), encoding="utf-8")
        return key_file.read_text(encoding="utf-8").strip().encode("utf-8")

    @property
    def kek_bytes(self) -> bytes:
        if self.KEY_ENCRYPTION_CONFIGURATION:
            raw = base64.urlsafe_b64decode(self.KEY_ENCRYPTION_CONFIGURATION.encode("utf-8"))
            if len(raw) == 32:
                return raw
        kek_file = DATA_DIR / ".vault_kek"
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        if not kek_file.exists():
            kek_file.write_bytes(base64.urlsafe_b64encode(os.urandom(32)))
        return base64.urlsafe_b64decode(kek_file.read_bytes().strip())

    @property
    def smtp_configured(self) -> bool:
        return bool(self.SMTP_HOST and self.SMTP_USERNAME and self.SMTP_PASSWORD)

    @property
    def firebase_configured(self) -> bool:
        return bool(self.FIREBASE_PROJECT_ID and (self.GOOGLE_APPLICATION_CREDENTIALS or self.FIREBASE_PRIVATE_KEY))


@lru_cache
def get_settings() -> Settings:
    return Settings()
