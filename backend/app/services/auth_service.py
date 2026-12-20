import uuid
from datetime import datetime, timezone

import jwt
from flask import current_app

from app.extensions import db
from app.models import (
    AccountStatus,
    CustomerProfile,
    Portal,
    Role,
    TokenBlocklist,
    User,
    Vendor,
    VendorApprovalStatus,
    VendorUser,
    utcnow,
)
from app.services.audit_service import record_audit
from app.validators.common import slugify


class AuthError(Exception):
    def __init__(self, message: str, status_code: int = 401, code: str = "UNAUTHORIZED"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def _issue_token(user: User, portal: str, token_type: str, expires_delta) -> tuple[str, dict]:
    now = datetime.now(timezone.utc)
    exp = now + expires_delta
    jti = uuid.uuid4().hex
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "portal": portal,
        "token_type": token_type,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(
        payload,
        current_app.config["JWT_SECRET_KEY"],
        algorithm=current_app.config["JWT_ALGORITHM"],
    )
    return token, {"jti": jti, "exp": exp.replace(tzinfo=None)}


def issue_token_pair(user: User, portal: str) -> dict:
    access_token, access_meta = _issue_token(
        user, portal, "access", current_app.config["JWT_ACCESS_EXPIRES"]
    )
    refresh_token, refresh_meta = _issue_token(
        user, portal, "refresh", current_app.config["JWT_REFRESH_EXPIRES"]
    )
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "Bearer",
        "portal": portal,
        "role": user.role,
        "access_expires_at": access_meta["exp"].isoformat(),
        "refresh_expires_at": refresh_meta["exp"].isoformat(),
    }


def decode_and_verify_token(token: str, expected_type: str = "access") -> tuple[dict, User]:
    try:
        payload = jwt.decode(
            token,
            current_app.config["JWT_SECRET_KEY"],
            algorithms=[current_app.config["JWT_ALGORITHM"]],
        )
    except jwt.ExpiredSignatureError:
        raise AuthError("Authentication token has expired.", 401, "TOKEN_EXPIRED")
    except jwt.InvalidTokenError:
        raise AuthError("Invalid authentication token.", 401, "TOKEN_INVALID")

    if payload.get("token_type") != expected_type:
        raise AuthError("Invalid token type.", 401, "TOKEN_TYPE_INVALID")

    jti = payload.get("jti")
    sub = payload.get("sub")
    token_role = payload.get("role")
    token_portal = payload.get("portal")
    if not jti or not sub or not token_role or not token_portal:
        raise AuthError("Malformed authentication token.", 401, "TOKEN_MALFORMED")

    revoked = TokenBlocklist.query.filter_by(jti=jti).first()
    if revoked is not None:
        raise AuthError("Session has been logged out or revoked.", 401, "TOKEN_REVOKED")

    try:
        user_id = int(sub)
    except (TypeError, ValueError):
        raise AuthError("Malformed subject in token.", 401, "TOKEN_MALFORMED")

    user = db.session.get(User, user_id)
    if user is None:
        raise AuthError("Authenticated user no longer exists.", 401, "USER_NOT_FOUND")

    if not user.is_active:
        status = user.effective_status
        if status == AccountStatus.PENDING:
            raise AuthError("Your account is pending administrator approval.", 403, "ACCOUNT_PENDING")
        if status == AccountStatus.REJECTED:
            raise AuthError("Your account application has been rejected.", 403, "ACCOUNT_REJECTED")
        raise AuthError("Your account is blocked or deactivated.", 403, "ACCOUNT_BLOCKED")

    # Never trust tampered role or portal claims against persisted user role
    if user.role != token_role or Portal.PORTAL_BY_ROLE.get(user.role) != token_portal:
        raise AuthError("Token role or portal mismatch.", 403, "ROLE_PORTAL_MISMATCH")

    return payload, user


def revoke_token_payload(payload: dict) -> None:
    jti = payload.get("jti")
    if not jti:
        return
    if TokenBlocklist.query.filter_by(jti=jti).first() is not None:
        return
    exp_ts = payload.get("exp")
    expires_at = (
        datetime.fromtimestamp(exp_ts, tz=timezone.utc).replace(tzinfo=None)
        if exp_ts
        else utcnow()
    )
    entry = TokenBlocklist(
        jti=jti,
        user_id=int(payload["sub"]),
        token_type=payload.get("token_type", "access"),
        portal=payload.get("portal", "unknown"),
        expires_at=expires_at,
    )
    db.session.add(entry)
    db.session.commit()


def authenticate_portal_user(email: str, password: str, target_portal: str) -> dict:
    expected_role = Portal.ROLE_BY_PORTAL.get(target_portal)
    if not expected_role:
        raise AuthError("Unknown login portal.", 400, "INVALID_PORTAL")

    user = User.query.filter_by(email=email.strip().lower()).first()
    if user is None or not user.check_password(password):
        record_audit(
            action="AUTH_LOGIN_FAILED",
            resource_type="auth",
            details={"email": email.strip().lower(), "portal": target_portal, "reason": "invalid_credentials"},
            commit=True,
        )
        raise AuthError("Invalid email or password.", 401, "INVALID_CREDENTIALS")

    # Strict portal isolation: reject valid credentials if role does not match portal
    if user.role != expected_role:
        record_audit(
            action="AUTH_PORTAL_CROSS_ACCESS_BLOCKED",
            resource_type="auth",
            resource_id=user.id,
            actor_user_id=user.id,
            actor_role=user.role,
            details={"attempted_portal": target_portal, "actual_role": user.role},
            commit=True,
        )
        raise AuthError(
            "Access denied: these credentials are not authorized for this portal.",
            403,
            "PORTAL_ACCESS_DENIED",
        )

    if not user.is_active:
        status = user.effective_status
        if status == AccountStatus.PENDING:
            raise AuthError(
                "Your account is pending administrator approval before login access is granted.",
                403,
                "ACCOUNT_PENDING",
            )
        if status == AccountStatus.REJECTED:
            raise AuthError(
                "Your account application has been rejected. Contact an administrator for details.",
                403,
                "ACCOUNT_REJECTED",
            )
        raise AuthError(
            "Your account is blocked or deactivated. Please contact an administrator.",
            403,
            "ACCOUNT_BLOCKED",
        )

    # Role-specific active scope validation
    context_data = {}
    if user.role == Role.VENDOR:
        vu = user.vendor_user
        if vu is None or vu.vendor is None:
            raise AuthError("Vendor stall assignment not found.", 403, "VENDOR_NOT_LINKED")
        if vu.vendor.approval_status != VendorApprovalStatus.APPROVED:
            raise AuthError(
                f"Vendor stall is currently {vu.vendor.approval_status.lower()} and cannot access the portal.",
                403,
                "VENDOR_NOT_APPROVED",
            )
        context_data["vendor"] = vu.vendor.to_admin_dict()
    elif user.role == Role.CUSTOMER and user.customer_profile:
        context_data["customer_profile"] = user.customer_profile.to_dict()

    user.last_login_at = utcnow()
    tokens = issue_token_pair(user, target_portal)
    record_audit(
        action="AUTH_LOGIN_SUCCESS",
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


def register_customer(email: str, password: str, full_name: str, phone: str | None = None) -> dict:
    normalized_email = email.strip().lower()
    if User.query.filter_by(email=normalized_email).first():
        raise AuthError("An account with this email already exists.", 409, "EMAIL_EXISTS")

    # Always force CUSTOMER role regardless of client payload
    user = User(
        email=normalized_email,
        full_name=full_name,
        phone=phone,
        role=Role.CUSTOMER,
        status=AccountStatus.ACTIVE,
        is_active=True,
    )
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    profile = CustomerProfile(user_id=user.id)
    db.session.add(profile)
    record_audit(
        action="CUSTOMER_REGISTERED",
        resource_type="user",
        resource_id=user.id,
        actor_user_id=user.id,
        actor_role=Role.CUSTOMER,
        details={"email": normalized_email},
    )
    db.session.commit()

    tokens = issue_token_pair(user, Portal.CUSTOMER)
    return {
        "user": user.to_safe_dict(),
        "context": {"customer_profile": profile.to_dict()},
        "tokens": tokens,
    }


def submit_vendor_application(
    owner_email: str,
    password: str,
    owner_name: str,
    owner_phone: str | None,
    stall_name: str,
    cuisine_type: str | None,
    stall_number: str | None,
    description: str | None,
) -> dict:
    normalized_email = owner_email.strip().lower()
    if User.query.filter_by(email=normalized_email).first():
        raise AuthError("An account with this email already exists.", 409, "EMAIL_EXISTS")

    if Vendor.query.filter_by(stall_name=stall_name).first():
        raise AuthError("A vendor stall with this name already exists.", 409, "STALL_NAME_EXISTS")

    base_slug = slugify(stall_name)
    slug = base_slug
    counter = 1
    while Vendor.query.filter_by(slug=slug).first() is not None:
        counter += 1
        slug = f"{base_slug}-{counter}"

    # Vendor user remains inactive until an Admin approves the application
    user = User(
        email=normalized_email,
        full_name=owner_name,
        phone=owner_phone,
        role=Role.VENDOR,
        status=AccountStatus.PENDING,
        is_active=False,
    )
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    vendor = Vendor(
        stall_name=stall_name,
        slug=slug,
        stall_number=stall_number,
        cuisine_type=cuisine_type,
        description=description,
        contact_email=normalized_email,
        contact_phone=owner_phone,
        approval_status=VendorApprovalStatus.PENDING,
        is_open=False,
    )
    db.session.add(vendor)
    db.session.flush()

    vendor_user = VendorUser(user_id=user.id, vendor_id=vendor.id, is_owner=True)
    db.session.add(vendor_user)

    record_audit(
        action="VENDOR_APPLICATION_SUBMITTED",
        resource_type="vendor",
        resource_id=vendor.id,
        actor_user_id=user.id,
        actor_role=Role.VENDOR,
        details={"stall_name": stall_name, "owner_email": normalized_email},
    )
    db.session.commit()

    return {
        "vendor": vendor.to_admin_dict(),
        "owner": user.to_safe_dict(),
    }
