from __future__ import annotations

import base64
import importlib.util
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
    APP_HOST: str = "0.0.0.0"
    APP_PORT: int = 8000
    APP_BASE_URL: str = "http://127.0.0.1:4173"
    API_BASE_URL: str = "http://127.0.0.1:8000"
    APP_SECRET_KEY: str = ""
    CORS_ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://127.0.0.1:4173,http://localhost:4173"
    CORS_ALLOW_PRIVATE_LAN_DEV: bool = True
    CORS_ALLOW_LAN_PRIVATE_ORIGINS: bool = True

    DATABASE_URL: str = ""
    DATABASE_HOSTADDR: str = ""
    DATABASE_MIGRATION_URL: str = ""

    REDIS_URL: str = ""
    CHAT_REDIS_URL: str = ""
    CHAT_TTL_SECONDS: int = 1800

    AUTH_SIGNING_SECRET: str = ""
    KEY_ENCRYPTION_CONFIGURATION: str = ""
    VAULT_KEK: str = ""
    VAULT_STORAGE_PATH: str = ""
    KMS_KEY_ID: str = "local-dev-kek"

    FIREBASE_PROJECT_ID: str = ""
    FIREBASE_CLIENT_EMAIL: str = ""
    FIREBASE_PRIVATE_KEY: str = ""
    GOOGLE_APPLICATION_CREDENTIALS: str = ""
    CLERK_SECRET_KEY: str = ""
    CLERK_FRONTEND_API: str = ""

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@ayusethu.local"
    SMTP_FROM_NAME: str = "AYUSETHU"
    SMTP_USE_TLS: bool = True
    SMTP_USE_SSL: bool = False

    SMS_PROVIDER: str = ""
    SMS_API_KEY: str = ""
    SMS_SENDER_ID: str = "AYUSETHU"

    MINIO_ENDPOINT: str = ""
    MINIO_ACCESS_KEY: str = ""
    MINIO_SECRET_KEY: str = ""
    MINIO_SECURE: bool = False
    MINIO_BUCKET: str = "ayusethu-documents"
    MINIO_DOCUMENT_BUCKET: str = "ayusethu-documents"
    MINIO_ARTIFACT_BUCKET: str = "ayusethu-artifacts"

    ORTHANC_URL: str = ""
    ORTHANC_BASE_URL: str = ""
    ORTHANC_USERNAME: str = ""
    ORTHANC_PASSWORD: str = ""
    DICOMWEB_BASE_URL: str = ""

    STUN_URL: str = "stun:stun.l.google.com:19302"
    STUN_URLS: str = "stun:stun.l.google.com:19302"
    TURN_URL: str = ""
    TURN_URLS: str = ""
    TURN_USERNAME: str = ""
    TURN_CREDENTIAL: str = ""
    TURN_SHARED_SECRET: str = ""

    GROQ_API_KEY: str = ""
    GROQ_TEXT_MODEL: str = "llama-3.3-70b-versatile"
    GROQ_VISION_MODEL: str = "llama-3.2-11b-vision-preview"

    GEMINI_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    TURNSTILE_SECRET: str = ""
    TURNSTILE_HOSTNAMES: str = "localhost,127.0.0.1"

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
    def lan_cors_regex(self) -> str | None:
        """Allow private RFC1918 LAN HTTP/HTTPS origins strictly during local development."""
        if self.APP_ENV == "development" and (self.CORS_ALLOW_PRIVATE_LAN_DEV or self.CORS_ALLOW_LAN_PRIVATE_ORIGINS):
            return r"^https?://(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$"
        return None

    @property
    def effective_database_url(self) -> str:
        if self.DATABASE_URL:
            url = self.DATABASE_URL.strip()
            if url.startswith("postgresql://") and importlib.util.find_spec("psycopg") and not importlib.util.find_spec("psycopg2"):
                return "postgresql+psycopg://" + url[len("postgresql://") :]
            return url
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{(DATA_DIR / 'ayusethu.db').as_posix()}"

    @property
    def vault_dir(self) -> Path:
        p = Path(self.VAULT_STORAGE_PATH) if self.VAULT_STORAGE_PATH else (DATA_DIR / "vault")
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def signing_key_bytes(self) -> bytes:
        secret = self.AUTH_SIGNING_SECRET or self.APP_SECRET_KEY
        if secret:
            return secret.encode("utf-8")
        key_file = DATA_DIR / ".dev_signing_key"
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        if not key_file.exists():
            key_file.write_text(secrets.token_urlsafe(48), encoding="utf-8")
        return key_file.read_text(encoding="utf-8").strip().encode("utf-8")

    @property
    def kek_bytes(self) -> bytes:
        raw_kek = self.KEY_ENCRYPTION_CONFIGURATION or self.VAULT_KEK
        if raw_kek:
            raw = base64.urlsafe_b64decode(raw_kek.encode("utf-8"))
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
    def sms_configured(self) -> bool:
        return bool(self.SMS_PROVIDER and self.SMS_API_KEY)

    @property
    def firebase_configured(self) -> bool:
        return bool(self.FIREBASE_PROJECT_ID and (self.GOOGLE_APPLICATION_CREDENTIALS or self.FIREBASE_PRIVATE_KEY))

    @property
    def groq_configured(self) -> bool:
        return bool(self.GROQ_API_KEY)

    @property
    def effective_gemini_api_key(self) -> str:
        return self.GEMINI_API_KEY or self.GOOGLE_API_KEY

    @property
    def gemini_configured(self) -> bool:
        return bool(self.effective_gemini_api_key)

    @property
    def turnstile_configured(self) -> bool:
        return bool(self.TURNSTILE_SECRET.strip())

    @property
    def turnstile_hostnames_set(self) -> set[str]:
        return {h.strip().lower() for h in self.TURNSTILE_HOSTNAMES.split(",") if h.strip()}

    @property
    def orthanc_url(self) -> str:
        return self.ORTHANC_URL or self.ORTHANC_BASE_URL

    @property
    def effective_stun_urls(self) -> list[str]:
        raw = self.STUN_URLS or self.STUN_URL
        return [u.strip() for u in raw.split(",") if u.strip()]

    @property
    def effective_turn_urls(self) -> list[str]:
        raw = self.TURN_URLS or self.TURN_URL
        return [u.strip() for u in raw.split(",") if u.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
