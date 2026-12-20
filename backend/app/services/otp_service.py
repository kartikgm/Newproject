import re
import secrets
from datetime import timedelta

from flask import current_app
from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db
from app.models import CustomerOTP, Portal, Role, User, VendorApprovalStatus, utcnow
from app.services.audit_service import record_audit
from app.services.auth_service import AuthError, issue_token_pair
from app.services.email_service import EmailDeliveryError, send_otp_email
from app.utils.rate_limiter import rate_limiter

OTP_PATTERN = re.compile(r"^\d{6}$")
GENERIC_OTP_SENT_MESSAGE = (
    "If a registered account exists for this email, a 6-digit verification code has been sent."
)

OTP_PURPOSE_LOGIN = "LOGIN"
OTP_PURPOSE_ADMIN_EMAIL_CHANGE = "ADMIN_EMAIL_CHANGE"

PORTAL_LABELS = {
    Portal.CUSTOMER: "Customer Portal",
    Portal.VENDOR: "Vendor Partner Portal",
    Portal.ADMIN: "Administration Portal",
}


class OTPCooldownError(AuthError):
    def __init__(self, retry_after_seconds: int):
        super().__init__(
            f"Please wait {retry_after_seconds} seconds before requesting another verification code.",
            status_code=429,
            code="OTP_COOLDOWN",
        )
        self.retry_after_seconds = retry_after_seconds


def _generate_six_digit_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _enforce_email_rate_limit(bucket: str, email: str) -> None:
    max_attempts = int(current_app.config.get("AUTH_RATE_LIMIT_MAX_ATTEMPTS", 20))
    window_seconds = int(current_app.config.get("AUTH_RATE_LIMIT_WINDOW_SECONDS", 60))
    allowed, retry_after = rate_limiter.is_allowed(f"{bucket}:{email}", max_attempts, window_seconds)
    if not allowed:
        raise OTPCooldownError(retry_after)


def _is_user_eligible_for_portal(user: User | None, target_portal: str) -> bool:
    expected_role = Portal.ROLE_BY_PORTAL.get(target_portal)
    if user is None or not user.is_active or user.role != expected_role:
        return False
    if target_portal == Portal.VENDOR:
        vu = user.vendor_user
        if not vu or not vu.vendor or vu.vendor.approval_status != VendorApprovalStatus.APPROVED:
            return False
    return True


def _build_portal_context(user: User, target_portal: str) -> dict:
    context_data = {}
    if target_portal == Portal.CUSTOMER and user.customer_profile:
        context_data["customer_profile"] = user.customer_profile.to_dict()
    elif target_portal == Portal.VENDOR and user.vendor_user and user.vendor_user.vendor:
        context_data["vendor"] = user.vendor_user.vendor.to_admin_dict()
    return context_data


def request_portal_otp(target_portal: str, email: str) -> dict:
    """Request a 6-digit login OTP for CUSTOMER, VENDOR, or ADMIN portal."""
    if target_portal not in Portal.ROLE_BY_PORTAL:
        raise AuthError("Unsupported login portal.", 400, "INVALID_PORTAL")

    normalized_email = email.strip().lower()
    _enforce_email_rate_limit(f"otp_req_{target_portal}", normalized_email)

    cooldown_seconds = int(current_app.config.get("OTP_RESEND_COOLDOWN_SECONDS", 60))
    expiry_minutes = int(current_app.config.get("OTP_EXPIRY_MINUTES", 5))
    user = User.query.filter_by(email=normalized_email).first()

    # Prevent email enumeration and strictly disallow cross-role OTP issuance
    if not _is_user_eligible_for_portal(user, target_portal):
        record_audit(
            action=f"{target_portal.upper()}_OTP_REQUEST_IGNORED",
            resource_type="auth",
            details={"reason": "ineligible_or_unknown_account", "portal": target_portal},
            commit=True,
        )
        return {
            "message": GENERIC_OTP_SENT_MESSAGE,
            "cooldown_seconds": cooldown_seconds,
            "expires_in_minutes": expiry_minutes,
        }

    now = utcnow()
    latest_open = (
        CustomerOTP.query.filter_by(
            user_id=user.id,
            purpose=OTP_PURPOSE_LOGIN,
            consumed_at=None,
            invalidated_at=None,
        )
        .order_by(CustomerOTP.created_at.desc())
        .first()
    )
    if latest_open is not None:
        elapsed = (now - latest_open.created_at).total_seconds()
        if elapsed < cooldown_seconds:
            remaining = max(1, int(cooldown_seconds - elapsed) + 1)
            raise OTPCooldownError(remaining)

    # Invalidate any prior unconsumed login OTPs for this user
    CustomerOTP.query.filter_by(
        user_id=user.id,
        purpose=OTP_PURPOSE_LOGIN,
        consumed_at=None,
        invalidated_at=None,
    ).update({"invalidated_at": now})

    otp_code = _generate_six_digit_otp()
    otp_record = CustomerOTP(
        user_id=user.id,
        email=normalized_email,
        purpose=OTP_PURPOSE_LOGIN,
        otp_hash=generate_password_hash(otp_code),
        expires_at=now + timedelta(minutes=expiry_minutes),
        attempts=0,
    )
    db.session.add(otp_record)
    db.session.flush()

    try:
        send_otp_email(
            normalized_email,
            otp_code,
            expiry_minutes=expiry_minutes,
            portal_label=PORTAL_LABELS.get(target_portal, "Smart Food Court"),
            purpose=OTP_PURPOSE_LOGIN,
        )
    except EmailDeliveryError as exc:
        db.session.rollback()
        raise AuthError(exc.message, status_code=503, code="EMAIL_DELIVERY_FAILED")

    record_audit(
        action=f"{target_portal.upper()}_OTP_SENT",
        resource_type="auth",
        resource_id=user.id,
        actor_user_id=user.id,
        actor_role=user.role,
        details={"portal": target_portal},
        commit=False,
    )
    db.session.commit()

    return {
        "message": GENERIC_OTP_SENT_MESSAGE,
        "cooldown_seconds": cooldown_seconds,
        "expires_in_minutes": expiry_minutes,
    }


def verify_portal_otp(target_portal: str, email: str, otp_code: str) -> dict:
    """Verify a 6-digit login OTP for CUSTOMER, VENDOR, or ADMIN portal."""
    if target_portal not in Portal.ROLE_BY_PORTAL:
        raise AuthError("Unsupported login portal.", 400, "INVALID_PORTAL")

    normalized_email = email.strip().lower()
    _enforce_email_rate_limit(f"otp_verify_{target_portal}", normalized_email)

    cleaned_code = (otp_code or "").strip()
    if not OTP_PATTERN.match(cleaned_code):
        raise AuthError("Verification code must be a 6-digit number.", 400, "OTP_FORMAT_INVALID")

    user = User.query.filter_by(email=normalized_email).first()
    if user is None or not user.is_active:
        raise AuthError("Invalid or expired verification code.", 401, "OTP_INVALID")

    expected_role = Portal.ROLE_BY_PORTAL[target_portal]
    if user.role != expected_role:
        record_audit(
            action="AUTH_PORTAL_CROSS_ACCESS_BLOCKED",
            resource_type="auth",
            resource_id=user.id,
            actor_user_id=user.id,
            actor_role=user.role,
            details={"attempted_portal": f"{target_portal}_otp", "actual_role": user.role},
            commit=True,
        )
        raise AuthError(
            f"Access denied: {PORTAL_LABELS[target_portal]} OTP login is restricted to {expected_role} accounts only.",
            403,
            "PORTAL_ACCESS_DENIED",
        )

    if target_portal == Portal.VENDOR:
        vu = user.vendor_user
        if not vu or not vu.vendor or vu.vendor.approval_status != VendorApprovalStatus.APPROVED:
            raise AuthError("Vendor account is not approved for login.", 403, "VENDOR_NOT_APPROVED")

    now = utcnow()
    otp_record = (
        CustomerOTP.query.filter_by(
            user_id=user.id,
            purpose=OTP_PURPOSE_LOGIN,
            consumed_at=None,
            invalidated_at=None,
        )
        .order_by(CustomerOTP.created_at.desc())
        .first()
    )
    if otp_record is None:
        raise AuthError("Invalid or expired verification code.", 401, "OTP_INVALID")

    if now > otp_record.expires_at:
        otp_record.invalidated_at = now
        db.session.commit()
        raise AuthError("Verification code has expired. Please request a new code.", 401, "OTP_EXPIRED")

    max_attempts = int(current_app.config.get("OTP_MAX_VERIFY_ATTEMPTS", 5))
    if otp_record.attempts >= max_attempts:
        otp_record.invalidated_at = now
        db.session.commit()
        raise AuthError("Too many incorrect verification attempts. Please request a new code.", 429, "OTP_MAX_ATTEMPTS")

    if not check_password_hash(otp_record.otp_hash, cleaned_code):
        otp_record.attempts += 1
        exhausted = otp_record.attempts >= max_attempts
        if exhausted:
            otp_record.invalidated_at = now
        record_audit(
            action=f"{target_portal.upper()}_OTP_FAILED",
            resource_type="auth",
            resource_id=user.id,
            actor_user_id=user.id,
            actor_role=user.role,
            details={"attempts": otp_record.attempts, "portal": target_portal},
            commit=False,
        )
        db.session.commit()
        if exhausted:
            raise AuthError(
                "Too many incorrect verification attempts. Please request a new code.",
                429,
                "OTP_MAX_ATTEMPTS",
            )
        raise AuthError("Invalid or expired verification code.", 401, "OTP_INVALID")

    # Single-use: consume OTP and invalidate any other open login OTPs
    otp_record.consumed_at = now
    CustomerOTP.query.filter(
        CustomerOTP.user_id == user.id,
        CustomerOTP.purpose == OTP_PURPOSE_LOGIN,
        CustomerOTP.id != otp_record.id,
        CustomerOTP.consumed_at.is_(None),
        CustomerOTP.invalidated_at.is_(None),
    ).update({"invalidated_at": now})

    user.last_login_at = now
    tokens = issue_token_pair(user, target_portal)
    context_data = _build_portal_context(user, target_portal)

    record_audit(
        action=f"{target_portal.upper()}_OTP_LOGIN_SUCCESS",
        resource_type="auth",
        resource_id=user.id,
        actor_user_id=user.id,
        actor_role=user.role,
        details={"portal": target_portal},
        commit=False,
    )
    db.session.commit()

    return {
        "user": user.to_safe_dict(),
        "context": context_data,
        "tokens": tokens,
    }


def request_admin_email_change_otp(admin_user: User, new_email: str) -> dict:
    """Send a 6-digit OTP to verify ownership of a new Admin email address."""
    normalized_email = new_email.strip().lower()
    if normalized_email == admin_user.email.lower():
        raise AuthError("New email address must be different from your current email.", 400, "EMAIL_UNCHANGED")

    existing = User.query.filter(User.email == normalized_email, User.id != admin_user.id).first()
    if existing is not None:
        raise AuthError("An account with this email address already exists.", 409, "EMAIL_ALREADY_EXISTS")

    _enforce_email_rate_limit("admin_email_otp", normalized_email)

    cooldown_seconds = int(current_app.config.get("OTP_RESEND_COOLDOWN_SECONDS", 60))
    expiry_minutes = int(current_app.config.get("OTP_EXPIRY_MINUTES", 5))
    now = utcnow()

    latest_open = (
        CustomerOTP.query.filter_by(
            user_id=admin_user.id,
            purpose=OTP_PURPOSE_ADMIN_EMAIL_CHANGE,
            consumed_at=None,
            invalidated_at=None,
        )
        .order_by(CustomerOTP.created_at.desc())
        .first()
    )
    if latest_open is not None:
        elapsed = (now - latest_open.created_at).total_seconds()
        if elapsed < cooldown_seconds:
            remaining = max(1, int(cooldown_seconds - elapsed) + 1)
            raise OTPCooldownError(remaining)

    CustomerOTP.query.filter_by(
        user_id=admin_user.id,
        purpose=OTP_PURPOSE_ADMIN_EMAIL_CHANGE,
        consumed_at=None,
        invalidated_at=None,
    ).update({"invalidated_at": now})

    otp_code = _generate_six_digit_otp()
    otp_record = CustomerOTP(
        user_id=admin_user.id,
        email=normalized_email,
        purpose=OTP_PURPOSE_ADMIN_EMAIL_CHANGE,
        otp_hash=generate_password_hash(otp_code),
        expires_at=now + timedelta(minutes=expiry_minutes),
        attempts=0,
    )
    db.session.add(otp_record)
    db.session.flush()

    try:
        send_otp_email(
            normalized_email,
            otp_code,
            expiry_minutes=expiry_minutes,
            portal_label="Administration Portal – Email Change",
            purpose=OTP_PURPOSE_ADMIN_EMAIL_CHANGE,
        )
    except EmailDeliveryError as exc:
        db.session.rollback()
        raise AuthError(exc.message, status_code=503, code="EMAIL_DELIVERY_FAILED")

    record_audit(
        action="ADMIN_EMAIL_CHANGE_OTP_SENT",
        resource_type="user",
        resource_id=admin_user.id,
        actor_user_id=admin_user.id,
        actor_role=Role.ADMIN,
        details={"new_email": normalized_email},
        commit=False,
    )
    db.session.commit()

    return {
        "message": f"A 6-digit verification code has been sent to {normalized_email}.",
        "cooldown_seconds": cooldown_seconds,
        "expires_in_minutes": expiry_minutes,
    }


def verify_admin_email_change(admin_user: User, new_email: str, otp_code: str) -> dict:
    """Verify OTP and atomically update the authenticated Admin account's email address."""
    normalized_email = new_email.strip().lower()
    cleaned_code = (otp_code or "").strip()
    if not OTP_PATTERN.match(cleaned_code):
        raise AuthError("Verification code must be a 6-digit number.", 400, "OTP_FORMAT_INVALID")

    _enforce_email_rate_limit("admin_email_verify", normalized_email)

    now = utcnow()
    otp_record = (
        CustomerOTP.query.filter_by(
            user_id=admin_user.id,
            email=normalized_email,
            purpose=OTP_PURPOSE_ADMIN_EMAIL_CHANGE,
            consumed_at=None,
            invalidated_at=None,
        )
        .order_by(CustomerOTP.created_at.desc())
        .first()
    )
    if otp_record is None:
        raise AuthError("Invalid or expired verification code.", 401, "OTP_INVALID")

    if now > otp_record.expires_at:
        otp_record.invalidated_at = now
        db.session.commit()
        raise AuthError("Verification code has expired. Please request a new code.", 401, "OTP_EXPIRED")

    max_attempts = int(current_app.config.get("OTP_MAX_VERIFY_ATTEMPTS", 5))
    if otp_record.attempts >= max_attempts:
        otp_record.invalidated_at = now
        db.session.commit()
        raise AuthError("Too many incorrect verification attempts. Please request a new code.", 429, "OTP_MAX_ATTEMPTS")

    if not check_password_hash(otp_record.otp_hash, cleaned_code):
        otp_record.attempts += 1
        exhausted = otp_record.attempts >= max_attempts
        if exhausted:
            otp_record.invalidated_at = now
        db.session.commit()
        if exhausted:
            raise AuthError(
                "Too many incorrect verification attempts. Please request a new code.",
                429,
                "OTP_MAX_ATTEMPTS",
            )
        raise AuthError("Invalid or expired verification code.", 401, "OTP_INVALID")

    existing = User.query.filter(User.email == normalized_email, User.id != admin_user.id).first()
    if existing is not None:
        otp_record.invalidated_at = now
        db.session.commit()
        raise AuthError("An account with this email address already exists.", 409, "EMAIL_ALREADY_EXISTS")

    old_email = admin_user.email
    admin_user.email = normalized_email
    otp_record.consumed_at = now
    CustomerOTP.query.filter(
        CustomerOTP.user_id == admin_user.id,
        CustomerOTP.purpose == OTP_PURPOSE_ADMIN_EMAIL_CHANGE,
        CustomerOTP.id != otp_record.id,
        CustomerOTP.consumed_at.is_(None),
        CustomerOTP.invalidated_at.is_(None),
    ).update({"invalidated_at": now})

    tokens = issue_token_pair(admin_user, Portal.ADMIN)
    record_audit(
        action="ADMIN_EMAIL_CHANGED",
        resource_type="user",
        resource_id=admin_user.id,
        actor_user_id=admin_user.id,
        actor_role=Role.ADMIN,
        details={"old_email": old_email, "new_email": normalized_email},
        commit=False,
    )
    db.session.commit()

    return {
        "user": admin_user.to_safe_dict(),
        "tokens": tokens,
        "message": "Administrator email address updated successfully.",
    }


# Backwards-compatible aliases for existing Customer OTP callers
def request_customer_otp(email: str) -> dict:
    return request_portal_otp(Portal.CUSTOMER, email)


def verify_customer_otp(email: str, otp_code: str) -> dict:
    return verify_portal_otp(Portal.CUSTOMER, email, otp_code)
