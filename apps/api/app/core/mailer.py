from __future__ import annotations

from email.message import EmailMessage

import aiosmtplib

from app.core.config import get_settings


async def send_transactional_email(to_email: str, subject: str, body_text: str) -> dict[str, str | bool]:
    settings = get_settings()
    if not settings.smtp_configured:
        return {"sent": False, "reason": "SMTP credentials not configured in environment."}

    msg = EmailMessage()
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body_text)

    try:
        await aiosmtplib.send(
            msg,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USERNAME,
            password=settings.SMTP_PASSWORD,
            start_tls=settings.SMTP_USE_TLS,
            use_tls=settings.SMTP_USE_SSL,
            timeout=15,
        )
        return {"sent": True, "reason": "delivered"}
    except Exception as exc:
        return {"sent": False, "reason": f"SMTP delivery error ({type(exc).__name__})."}
