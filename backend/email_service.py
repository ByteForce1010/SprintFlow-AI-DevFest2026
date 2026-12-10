"""Email delivery service for SprintFlow AI (password reset verification codes)."""
from __future__ import annotations

import os
import smtplib
import ssl
from email.message import EmailMessage
from html import escape
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")


def is_smtp_configured() -> bool:
    """Return True when SMTP host, username, and password are all configured."""
    return bool(
        (os.getenv("SMTP_HOST") or "").strip()
        and (os.getenv("SMTP_USER") or "").strip()
        and (os.getenv("SMTP_PASSWORD") or "").strip()
    )


def send_password_reset_code(
    to_email: str,
    full_name: str,
    code: str,
    expires_minutes: int = 10,
) -> tuple[str, str | None]:
    """Send a 6-digit password reset code via SMTP, or log a local dev preview when unconfigured.

    Returns ``(delivery_mode, dev_code)`` where ``delivery_mode`` is ``"smtp"``,
    ``"dev_preview"``, or ``"dev_console"``.
    """
    if is_smtp_configured():
        host = (os.getenv("SMTP_HOST") or "").strip()
        port = int((os.getenv("SMTP_PORT") or "587").strip())
        user = (os.getenv("SMTP_USER") or "").strip()
        password = (os.getenv("SMTP_PASSWORD") or "").strip()
        sender = (os.getenv("SMTP_FROM") or f"SprintFlow AI <{user}>").strip()
        use_tls = (os.getenv("SMTP_USE_TLS") or "true").strip().lower() in ("1", "true", "yes")

        safe_name = (full_name or "there").strip()
        msg = EmailMessage()
        msg["Subject"] = f"Your SprintFlow AI verification code: {code}"
        msg["From"] = sender
        msg["To"] = to_email
        msg.set_content(
            f"Hi {safe_name},\n\n"
            f"Use this 6-digit verification code to reset your SprintFlow AI password:\n\n"
            f"    {code}\n\n"
            f"This code expires in {expires_minutes} minutes. "
            f"If you did not request a password reset, you can safely ignore this email.\n\n"
            f"— SprintFlow AI Security"
        )
        msg.add_alternative(
            f"""<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background-color:#070816;font-family:Inter,Arial,sans-serif;color:#e2e8f0;">
    <div style="max-width:520px;margin:0 auto;background:#0f122a;border:1px solid #2b2f5e;border-radius:16px;padding:28px;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#a5b4fc;font-weight:700;">
        SprintFlow AI Security
      </p>
      <h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">Reset your password</h2>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Hi {escape(safe_name)}, enter the 6-digit verification code below in the Sign In portal to choose a new password.
      </p>
      <div style="margin:0 0 20px;padding:16px;border-radius:12px;background:#161a3b;border:1px solid #4f46e5;text-align:center;">
        <span style="font-family:'Courier New',monospace;font-size:30px;font-weight:800;letter-spacing:0.3em;color:#ffffff;">{escape(code)}</span>
      </div>
      <p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.5;">
        This code expires in <strong>{expires_minutes} minutes</strong>. If you did not request a reset, ignore this email.
      </p>
    </div>
  </body>
</html>""",
            subtype="html",
        )

        context = ssl.create_default_context()
        try:
            if port == 465:
                with smtplib.SMTP_SSL(host, port, timeout=15, context=context) as server:
                    server.login(user, password)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(host, port, timeout=15) as server:
                    if use_tls:
                        server.starttls(context=context)
                    server.login(user, password)
                    server.send_message(msg)
        except Exception as exc:
            raise RuntimeError(f"SMTP delivery failed: {exc}") from exc

        return "smtp", None

    print(
        f"[email_service] DEV MODE (SMTP not configured) — "
        f"password reset code for {to_email}: {code} (valid {expires_minutes}m)"
    )
    if os.getenv("DEV_SHOW_RESET_CODE", "true").strip().lower() in ("1", "true", "yes"):
        return "dev_preview", code
    return "dev_console", None
