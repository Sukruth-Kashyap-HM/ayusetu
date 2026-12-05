"""RFC 6238 TOTP & single-use backup-code utilities using Python standard library crypto."""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import struct
import time
import urllib.parse

from app.core.config import get_settings


def generate_totp_secret(n_bytes: int = 20) -> str:
    """Return an unpadded uppercase Base32 secret compatible with Google/Microsoft Authenticator."""
    raw = secrets.token_bytes(n_bytes)
    return base64.b32encode(raw).decode("ascii").rstrip("=")


def _normalize_b32(secret_b32: str) -> bytes:
    cleaned = secret_b32.strip().upper().replace(" ", "")
    padding = (-len(cleaned)) % 8
    return base64.b32decode(cleaned + ("=" * padding))


def compute_totp(secret_b32: str, *, for_time: int | None = None, step_seconds: int = 30, digits: int = 6) -> str:
    ts = int(time.time()) if for_time is None else int(for_time)
    counter = ts // step_seconds
    key = _normalize_b32(secret_b32)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = (struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF) % (10**digits)
    return str(code_int).zfill(digits)


def verify_totp_code(
    secret_b32: str,
    code: str,
    *,
    for_time: int | None = None,
    step_seconds: int = 30,
    window: int = 1,
) -> bool:
    candidate = code.strip()
    if not candidate.isdigit() or len(candidate) != 6:
        return False
    ts = int(time.time()) if for_time is None else int(for_time)
    for delta in range(-window, window + 1):
        expected = compute_totp(secret_b32, for_time=ts + (delta * step_seconds), step_seconds=step_seconds)
        if hmac.compare_digest(expected, candidate):
            return True
    return False


def build_provisioning_uri(*, account_email: str, secret_b32: str, issuer: str = "AYUSETHU") -> str:
    label = urllib.parse.quote(f"{issuer}:{account_email}")
    params = urllib.parse.urlencode({"secret": secret_b32, "issuer": issuer, "algorithm": "SHA1", "digits": "6", "period": "30"})
    return f"otpauth://totp/{label}?{params}"


def generate_backup_codes(count: int = 8) -> list[str]:
    """Generate human-readable 8-character backup recovery codes."""
    codes: list[str] = []
    for _ in range(count):
        token = secrets.token_hex(4).upper()
        codes.append(f"{token[:4]}-{token[4:]}")
    return codes


def hash_backup_code(user_id: str, code: str) -> str:
    normalized = code.strip().upper()
    return hmac.new(get_settings().signing_key_bytes, f"{user_id}:backup:{normalized}".encode("utf-8"), hashlib.sha256).hexdigest()


def verify_backup_code(user_id: str, code: str, expected_hmac: str) -> bool:
    return hmac.compare_digest(hash_backup_code(user_id, code), expected_hmac)
