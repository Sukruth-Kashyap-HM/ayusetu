from __future__ import annotations

from email.message import EmailMessage

import aiosmtplib

from app.core.config import get_settings


async def send_transactional_email(to_email: str, subject: str, body_text: str) -> dict[str, str | bool]:
    return await send_email_with_attachment(to_email=to_email, subject=subject, body_text=body_text)


async def send_email_with_attachment(
    *,
    to_email: str,
    subject: str,
    body_text: str,
    attachment_bytes: bytes | None = None,
    attachment_filename: str | None = None,
    attachment_mime: str | None = None,
) -> dict[str, str | bool]:
    settings = get_settings()
    if not settings.smtp_configured:
        return {"sent": False, "reason": "SMTP credentials not configured in environment."}

    msg = EmailMessage()
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body_text)

    if attachment_bytes is not None and attachment_filename:
        mime = (attachment_mime or "application/octet-stream").split(";")[0].strip()
        maintype, _, subtype = mime.partition("/")
        msg.add_attachment(
            attachment_bytes,
            maintype=maintype or "application",
            subtype=subtype or "octet-stream",
            filename=attachment_filename,
        )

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
