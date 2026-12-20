from email.message import EmailMessage
import re
import smtplib
import socket

from flask import current_app

_RECIPIENT_EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


class EmailDeliveryError(Exception):
    def __init__(self, message: str = "Unable to send verification email at this time."):
        super().__init__(message)
        self.message = message


def _get_missing_smtp_vars() -> list[str]:
    missing = []
    if not (current_app.config.get("SMTP_HOST") or "").strip():
        missing.append("SMTP_HOST")
    if not (current_app.config.get("SMTP_PORT") or ""):
        missing.append("SMTP_PORT")
    if not (current_app.config.get("SMTP_EMAIL") or "").strip():
        missing.append("SMTP_EMAIL")
    if not (current_app.config.get("SMTP_PASSWORD") or "").strip():
        missing.append("SMTP_PASSWORD")
    return missing


def send_otp_email(
    recipient_email: str,
    otp_code: str,
    expiry_minutes: int = 5,
    portal_label: str = "Smart Food Court",
    purpose: str = "LOGIN",
) -> dict:
    """Send a 6-digit verification OTP via configured SMTP credentials. Never logs OTPs or passwords."""
    cleaned_recipient = (recipient_email or "").strip()
    if not _RECIPIENT_EMAIL_RE.match(cleaned_recipient):
        current_app.logger.warning("Rejected OTP email send due to invalid recipient address format.")
        raise EmailDeliveryError("Invalid recipient email address.")

    missing = _get_missing_smtp_vars()
    if missing:
        current_app.logger.error(
            "SMTP configuration incomplete. Missing environment variables: %s",
            ", ".join(missing),
        )
        raise EmailDeliveryError(
            "Email OTP delivery is not configured on the server. Missing environment variables: "
            + ", ".join(missing)
            + "."
        )

    host = (current_app.config.get("SMTP_HOST") or "").strip()
    port = int(current_app.config.get("SMTP_PORT") or 587)
    sender_email = (current_app.config.get("SMTP_EMAIL") or "").strip()
    raw_password = str(current_app.config.get("SMTP_PASSWORD") or "")
    # Gmail App Passwords are often copied with spaces every 4 characters
    sender_password = raw_password.replace(" ", "") if host.lower().endswith("gmail.com") else raw_password.strip()
    use_tls = bool(current_app.config.get("SMTP_USE_TLS", True))
    from_name = (current_app.config.get("SMTP_FROM_NAME") or "Smart Food Court").strip()

    is_email_change = purpose == "ADMIN_EMAIL_CHANGE"
    subject = (
        "Smart Food Court – Admin Email Verification Code"
        if is_email_change
        else "Your Smart Food Court Login Verification Code"
    )
    intro_line = (
        "Welcome! Your Smart Food Court email change verification code is:"
        if is_email_change
        else "Welcome to Smart Food Court! Your login verification code is:"
    )

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{from_name} <{sender_email}>"
    msg["To"] = cleaned_recipient

    plain_body = (
        f"Hello,\n\n"
        f"{intro_line} {otp_code}\n\n"
        f"This OTP expires in {expiry_minutes} minutes.\n\n"
        f"Security notice: Do not share this code with anyone. Smart Food Court staff will never ask for your OTP.\n\n"
        f"Thank you,\n"
        f"Smart Food Court Team"
    )
    html_body = f"""
    <!DOCTYPE html>
    <html lang="en">
      <body style="margin:0;padding:16px;background-color:#f8fafc;font-family:Inter,Arial,sans-serif;">
        <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
          <div style="background:#0f172a;padding:20px 24px;color:#ffffff;">
            <div style="font-size:18px;font-weight:700;letter-spacing:0.02em;">SMART FOOD COURT</div>
            <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">{portal_label}</div>
          </div>
          <div style="padding:24px;">
            <p style="color:#0f172a;font-size:15px;font-weight:600;margin-top:0;">Hello,</p>
            <p style="color:#334155;font-size:14px;line-height:1.5;">{intro_line}</p>
            <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:18px;text-align:center;margin:20px 0;">
              <span style="font-size:30px;font-weight:800;letter-spacing:8px;color:#ea580c;">{otp_code}</span>
            </div>
            <p style="color:#475569;font-size:13px;margin:0 0 8px;">
              This verification code expires in <strong>{expiry_minutes} minutes</strong> and can only be used once.
            </p>
            <p style="color:#b91c1c;font-size:12px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:10px 12px;margin:14px 0 18px;">
              Security warning: Do not share this code with anyone.
            </p>
            <p style="color:#64748b;font-size:13px;margin-bottom:0;">
              Thank you,<br/><strong>Smart Food Court Team</strong>
            </p>
          </div>
        </div>
      </body>
    </html>
    """

    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    try:
        if port == 465 and not use_tls:
            with smtplib.SMTP_SSL(host, port, timeout=18) as server:
                server.login(sender_email, sender_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=18) as server:
                server.ehlo()
                if use_tls:
                    server.starttls()
                    server.ehlo()
                server.login(sender_email, sender_password)
                server.send_message(msg)
        current_app.logger.info("OTP email accepted by SMTP server (host=%s, purpose=%s).", host, purpose)
        return {"success": True, "host": host, "purpose": purpose}
    except smtplib.SMTPAuthenticationError as exc:
        current_app.logger.error(
            "SMTP authentication failed (host=%s, code=%s): %s",
            host,
            exc.smtp_code,
            exc.smtp_error,
        )
        raise EmailDeliveryError(
            "SMTP authentication failed. Please verify SMTP_EMAIL and your Gmail App Password."
        )
    except smtplib.SMTPRecipientsRefused:
        current_app.logger.error("SMTP server refused recipient address (host=%s).", host)
        raise EmailDeliveryError("Recipient email address was rejected by the mail server.")
    except (smtplib.SMTPConnectError, TimeoutError, socket.timeout, OSError) as exc:
        current_app.logger.error(
            "SMTP connection error (host=%s, port=%s): %s: %s",
            host,
            port,
            type(exc).__name__,
            exc,
        )
        raise EmailDeliveryError("Unable to reach the SMTP mail server. Please try again shortly.")
    except smtplib.SMTPException as exc:
        current_app.logger.error(
            "SMTP protocol error (host=%s, purpose=%s): %s: %s",
            host,
            purpose,
            type(exc).__name__,
            exc,
        )
        raise EmailDeliveryError("Failed to deliver verification code. Please check SMTP settings and try again.")
