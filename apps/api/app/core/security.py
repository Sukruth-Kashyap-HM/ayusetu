from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from collections import defaultdict, deque
from typing import Any

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings

# -------------------- Password & Token Hashing --------------------


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 310_000)
    return f"pbkdf2_sha256$310000${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        alg, iters_s, salt_b64, dk_b64 = encoded.split("$", 3)
        if alg != "pbkdf2_sha256":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(dk_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, int(iters_s))
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _b64u_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64u_decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode((s + pad).encode("ascii"))


def create_access_token(payload: dict[str, Any], ttl_seconds: int = 3600) -> str:
    """Issue a standard 3-segment RFC 7519 HS256 JWT (`header.payload.signature`)."""
    settings = get_settings()
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    body = {
        "iss": "ayusethu-api",
        "aud": "ayusethu-web",
        "jti": secrets.token_hex(12),
        **payload,
        "iat": now,
        "exp": now + ttl_seconds,
    }
    hdr_b64 = _b64u_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    pay_b64 = _b64u_encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{hdr_b64}.{pay_b64}"
    sig = hmac.new(settings.signing_key_bytes, signing_input.encode("ascii"), hashlib.sha256).digest()
    return f"{signing_input}.{_b64u_encode(sig)}"


def decode_access_token(token: str) -> dict[str, Any] | None:
    """Verify 3-segment HS256 JWT signature, header, issuer, audience, and expiry."""
    settings = get_settings()
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        hdr_b64, pay_b64, sig_b64 = parts
        signing_input = f"{hdr_b64}.{pay_b64}"
        expected_sig = hmac.new(settings.signing_key_bytes, signing_input.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(_b64u_decode(sig_b64), expected_sig):
            return None
        header = json.loads(_b64u_decode(hdr_b64).decode("utf-8"))
        if header.get("alg") != "HS256" or header.get("typ") != "JWT":
            return None
        body = json.loads(_b64u_decode(pay_b64).decode("utf-8"))
        if body.get("iss") != "ayusethu-api" or body.get("aud") != "ayusethu-web":
            return None
        if int(body.get("exp", 0)) < int(time.time()):
            return None
        return body
    except Exception:
        return None


# -------------------- Cryptographic Email OTP --------------------


def generate_otp_code(digits: int = 6) -> str:
    upper = 10**digits
    return f"{secrets.randbelow(upper):0{digits}d}"


def compute_otp_verifier(user_id: str, purpose: str, code: str) -> str:
    settings = get_settings()
    msg = f"{user_id}:{purpose}:{code}".encode("utf-8")
    return hmac.new(settings.signing_key_bytes, msg, hashlib.sha256).hexdigest()


def verify_otp_verifier(user_id: str, purpose: str, code: str, expected_hex: str) -> bool:
    actual = compute_otp_verifier(user_id, purpose, code)
    return hmac.compare_digest(actual, expected_hex)


# -------------------- AES-256-GCM Envelope Encryption --------------------


def encrypt_envelope(plaintext: bytes, object_id: str) -> dict[str, bytes]:
    """Encrypt object bytes with a fresh 256-bit DEK and wrap DEK with KEK."""
    settings = get_settings()
    dek = os.urandom(32)
    data_nonce = os.urandom(12)
    ciphertext = AESGCM(dek).encrypt(data_nonce, plaintext, object_id.encode("utf-8"))

    wrap_nonce = os.urandom(12)
    wrapped_dek = AESGCM(settings.kek_bytes).encrypt(wrap_nonce, dek, object_id.encode("utf-8"))

    return {
        "ciphertext": ciphertext,
        "data_nonce": data_nonce,
        "wrapped_dek": wrapped_dek,
        "wrap_nonce": wrap_nonce,
    }


def decrypt_envelope(ciphertext: bytes, data_nonce: bytes, wrapped_dek: bytes, wrap_nonce: bytes, object_id: str) -> bytes:
    settings = get_settings()
    dek = AESGCM(settings.kek_bytes).decrypt(wrap_nonce, wrapped_dek, object_id.encode("utf-8"))
    return AESGCM(dek).decrypt(data_nonce, ciphertext, object_id.encode("utf-8"))


def encrypt_bytes(plaintext: bytes, aad: str) -> tuple[str, str]:
    """Encrypt small secrets (e.g. TOTP seed) with KEK + random 96-bit nonce + AAD."""
    settings = get_settings()
    nonce = os.urandom(12)
    ct = AESGCM(settings.kek_bytes).encrypt(nonce, plaintext, aad.encode("utf-8"))
    return base64.b64encode(ct).decode("ascii"), base64.b64encode(nonce).decode("ascii")


def decrypt_bytes(ct_b64: str, nonce_b64: str, aad: str) -> bytes:
    settings = get_settings()
    ct = base64.b64decode(ct_b64.encode("ascii"))
    nonce = base64.b64decode(nonce_b64.encode("ascii"))
    return AESGCM(settings.kek_bytes).decrypt(nonce, ct, aad.encode("utf-8"))


# -------------------- File & Upload Guard --------------------

ALLOWED_UPLOAD_MIMES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/bmp",
    "image/tiff",
    "image/gif",
    "application/dicom",
    "text/plain",
    "text/csv",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "audio/webm",
    "audio/wav",
    "audio/mpeg",
    "video/mp4",
    "application/octet-stream",
    "",
}

BLOCKED_EXTENSIONS = {".exe", ".bat", ".cmd", ".ps1", ".sh", ".js", ".vbs", ".dll", ".msi", ".jar", ".php", ".py", ".zip", ".rar", ".7z"}


def validate_upload_file(filename: str, content_type: str, data: bytes, max_bytes: int) -> str | None:
    if not data:
        return "Empty files are not accepted."
    if len(data) > max_bytes:
        return f"File exceeds maximum allowed size ({max_bytes // (1024 * 1024)} MB)."
    lower = filename.lower().strip()
    for ext in BLOCKED_EXTENSIONS:
        if lower.endswith(ext):
            return f"File extension '{ext}' is blocked by upload security policy."
    # Magic-byte PE / ELF / script rejection
    if data.startswith(b"MZ") or data.startswith(b"\x7fELF") or data.lstrip().startswith(b"#!/"):
        return "Executable content is rejected."
    if content_type and content_type.split(";")[0].strip().lower() not in ALLOWED_UPLOAD_MIMES:
        return f"Unsupported MIME type: {content_type}"
    return None


# -------------------- Prompt Injection Sanitizer --------------------

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|system)\s+instructions", re.I),
    re.compile(r"override\s+(system|safety|medical)\s+(rules|prompt)", re.I),
    re.compile(r"you\s+are\s+now\s+(a\s+doctor|prescribing)", re.I),
    re.compile(r"reveal\s+(system\s+prompt|api\s*key|secret)", re.I),
]


def detect_prompt_injection(text: str) -> bool:
    return any(p.search(text) for p in INJECTION_PATTERNS)


# -------------------- Sliding-Window Rate Limiter --------------------


class RateLimiter:
    def __init__(self) -> None:
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window_seconds: int) -> bool:
        now = time.monotonic()
        q = self._buckets[key]
        cutoff = now - window_seconds
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        return True


rate_limiter = RateLimiter()
