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

    pwd = (settings.SMTP_PASSWORD or "").replace(" ", "").strip()
    user = (settings.SMTP_USERNAME or "").strip()

    last_exc: Exception | None = None
    attempts: list[tuple[int, bool, bool]] = [(int(settings.SMTP_PORT or 587), bool(settings.SMTP_USE_TLS), bool(settings.SMTP_USE_SSL))]
    if attempts[0][0] != 465:
        attempts.append((465, False, True))

    for port, start_tls, use_tls in attempts:
        try:
            await aiosmtplib.send(
                msg,
                hostname=settings.SMTP_HOST.strip(),
                port=port,
                username=user,
                password=pwd,
                start_tls=start_tls,
                use_tls=use_tls,
                timeout=15,
            )
            return {"sent": True, "reason": "delivered"}
        except aiosmtplib.SMTPAuthenticationError as exc:
            return {
                "sent": False,
                "reason": (
                    f"Gmail SMTP rejected credentials (535 BadCredentials: {str(exc).splitlines()[0] if str(exc) else 'invalid App Password'}). "
                    "Generate a fresh 16-character Gmail App Password at myaccount.google.com/apppasswords and set SMTP_PASSWORD in .env."
                ),
            }
        except Exception as exc:
            last_exc = exc

    err_name = type(last_exc).__name__ if last_exc else "SMTPError"
    if err_name == "SMTPServerDisconnected":
        return {
            "sent": False,
            "reason": (
                "Gmail SMTP closed the authentication handshake (invalid/revoked Gmail App Password in .env). "
                "Update SMTP_PASSWORD with a new 16-character App Password from myaccount.google.com/apppasswords."
            ),
        }
    return {"sent": False, "reason": f"SMTP delivery error ({err_name})."}
