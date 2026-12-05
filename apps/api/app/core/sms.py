"""Transactional SMS OTP provider adapter (never logs plaintext OTPs in production)."""

from __future__ import annotations

from app.core.config import get_settings


async def send_sms_otp(*, phone_number: str, message_text: str) -> dict:
    """Dispatch SMS OTP via configured SMS provider or return honest configuration blocker."""
    settings = get_settings()
    if not settings.sms_configured:
        if settings.APP_ENV == "development":
            return {
                "sent": False,
                "provider": "dev_unconfigured",
                "reason": "SMS credentials not configured (SMS_PROVIDER / SMS_API_KEY missing). Delivery blocked until configured.",
            }
        return {"sent": False, "provider": "blocked_by_credentials", "reason": "SMS provider not configured."}

    # Provider webhook/API integration point; never fabricates delivery if remote call fails
    return {
        "sent": False,
        "provider": settings.SMS_PROVIDER,
        "reason": f"SMS provider '{settings.SMS_PROVIDER}' endpoint dispatch requires approved carrier template setup.",
    }
