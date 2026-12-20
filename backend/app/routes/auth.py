from flask import Blueprint, g, request

from app.extensions import db
from app.middleware.auth import require_auth
from app.models import Portal, Role, VendorApprovalStatus
from app.services.audit_service import record_audit
from app.services.auth_service import (
    AuthError,
    authenticate_portal_user,
    decode_and_verify_token,
    issue_token_pair,
    register_customer,
    revoke_token_payload,
    submit_vendor_application,
)
from app.services.otp_service import OTPCooldownError, request_portal_otp, verify_portal_otp
from app.utils.rate_limiter import limit_auth_requests
from app.utils.responses import error_response, success_response
from app.validators.common import (
    ValidationError,
    require_json_body,
    validate_email,
    validate_non_empty_string,
    validate_optional_phone,
    validate_optional_string,
    validate_password,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.post("/customer/register")
@limit_auth_requests("customer_register")
def customer_register():
    try:
        data = require_json_body(request)
        # Reject explicit attempt to register privileged role
        if "role" in data and str(data["role"]).upper() != Role.CUSTOMER:
            return error_response(
                "Public registration is restricted to customer accounts only.",
                status_code=403,
                code="FORBIDDEN_ROLE_SELECTION",
            )
        email = validate_email(data.get("email"))
        password = validate_password(data.get("password"))
        full_name = validate_non_empty_string(data.get("full_name"), "full_name", max_len=150)
        phone = validate_optional_phone(data.get("phone"))
        result = register_customer(email=email, password=password, full_name=full_name, phone=phone)
        return success_response(data=result, message="Customer registration successful.", status_code=201)
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except AuthError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@auth_bp.post("/vendor/apply")
@limit_auth_requests("vendor_apply")
def vendor_apply():
    try:
        data = require_json_body(request)
        if "role" in data and str(data["role"]).upper() != Role.VENDOR:
            return error_response(
                "Vendor registration is restricted to vendor accounts only.",
                status_code=403,
                code="FORBIDDEN_ROLE_SELECTION",
            )
        owner_email = validate_email(data.get("email"))
        password = validate_password(data.get("password"))
        if "confirm_password" in data and data.get("confirm_password") != password:
            raise ValidationError("Password and confirm password do not match.", "confirm_password")
        owner_name = validate_non_empty_string(data.get("full_name"), "full_name", max_len=150)
        owner_phone = validate_optional_phone(data.get("phone"))
        stall_name = validate_non_empty_string(data.get("stall_name"), "stall_name", max_len=150)
        cuisine_type = validate_optional_string(data.get("cuisine_type"), "cuisine_type", max_len=100)
        stall_number = validate_optional_string(data.get("stall_number"), "stall_number", max_len=30)
        description = validate_optional_string(data.get("description"), "description", max_len=1500)

        result = submit_vendor_application(
            owner_email=owner_email,
            password=password,
            owner_name=owner_name,
            owner_phone=owner_phone,
            stall_name=stall_name,
            cuisine_type=cuisine_type,
            stall_number=stall_number,
            description=description,
        )
        return success_response(
            data=result,
            message="Vendor onboarding application submitted. An administrator must approve your stall before login.",
            status_code=201,
        )
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except AuthError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


def _handle_portal_login(target_portal: str):
    try:
        data = require_json_body(request)
        email = validate_email(data.get("email"))
        password = data.get("password")
        if not isinstance(password, str) or not password:
            raise ValidationError("Password is required.", "password")
        result = authenticate_portal_user(email=email, password=password, target_portal=target_portal)
        return success_response(data=result, message="Login successful.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except AuthError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@auth_bp.post("/customer/login")
@limit_auth_requests("customer_login")
def customer_login():
    return _handle_portal_login(Portal.CUSTOMER)


def _handle_portal_otp_request(target_portal: str):
    try:
        data = require_json_body(request)
        email = validate_email(data.get("email"))
        result = request_portal_otp(target_portal=target_portal, email=email)
        return success_response(data=result, message=result["message"])
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except OTPCooldownError as exc:
        resp, status = error_response(
            exc.message,
            exc.status_code,
            exc.code,
            {"retry_after_seconds": exc.retry_after_seconds},
        )
        resp.headers["Retry-After"] = str(exc.retry_after_seconds)
        return resp, status
    except AuthError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


def _handle_portal_otp_verify(target_portal: str):
    try:
        data = require_json_body(request)
        email = validate_email(data.get("email"))
        otp_code = data.get("otp")
        if not isinstance(otp_code, str) or not otp_code.strip():
            raise ValidationError("6-digit verification code is required.", "otp")
        result = verify_portal_otp(target_portal=target_portal, email=email, otp_code=otp_code)
        return success_response(data=result, message=f"{target_portal.capitalize()} OTP verification successful.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except AuthError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@auth_bp.post("/customer/otp/request")
@limit_auth_requests("customer_otp_request")
def customer_otp_request():
    return _handle_portal_otp_request(Portal.CUSTOMER)


@auth_bp.post("/customer/otp/verify")
@limit_auth_requests("customer_otp_verify")
def customer_otp_verify():
    return _handle_portal_otp_verify(Portal.CUSTOMER)


@auth_bp.post("/vendor/login")
@limit_auth_requests("vendor_login")
def vendor_login():
    return _handle_portal_login(Portal.VENDOR)


@auth_bp.post("/vendor/otp/request")
@limit_auth_requests("vendor_otp_request")
def vendor_otp_request():
    return _handle_portal_otp_request(Portal.VENDOR)


@auth_bp.post("/vendor/otp/verify")
@limit_auth_requests("vendor_otp_verify")
def vendor_otp_verify():
    return _handle_portal_otp_verify(Portal.VENDOR)


@auth_bp.post("/admin/login")
@limit_auth_requests("admin_login")
def admin_login():
    return _handle_portal_login(Portal.ADMIN)


@auth_bp.post("/admin/otp/request")
@limit_auth_requests("admin_otp_request")
def admin_otp_request():
    return _handle_portal_otp_request(Portal.ADMIN)


@auth_bp.post("/admin/otp/verify")
@limit_auth_requests("admin_otp_verify")
def admin_otp_verify():
    return _handle_portal_otp_verify(Portal.ADMIN)


@auth_bp.post("/refresh")
@limit_auth_requests("token_refresh")
def refresh_token():
    try:
        data = require_json_body(request)
        token = data.get("refresh_token")
        if not isinstance(token, str) or not token.strip():
            raise ValidationError("Refresh token is required.", "refresh_token")

        payload, user = decode_and_verify_token(token.strip(), expected_type="refresh")
        portal = payload.get("portal")

        if user.role == Role.VENDOR:
            vu = user.vendor_user
            if not vu or not vu.vendor or vu.vendor.approval_status != VendorApprovalStatus.APPROVED:
                raise AuthError("Vendor account is not approved.", 403, "VENDOR_NOT_APPROVED")

        # Rotate refresh token by revoking old refresh jti
        revoke_token_payload(payload)
        tokens = issue_token_pair(user, portal)
        return success_response(data={"tokens": tokens, "user": user.to_safe_dict()})
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except AuthError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@auth_bp.post("/logout")
@require_auth()
def logout():
    # Revoke access token
    revoke_token_payload(g.jwt_payload)

    # Also revoke refresh token if provided
    data = request.get_json(silent=True) or {}
    refresh = data.get("refresh_token")
    if isinstance(refresh, str) and refresh.strip():
        try:
            refresh_payload, _ = decode_and_verify_token(refresh.strip(), expected_type="refresh")
            if str(refresh_payload.get("sub")) == str(g.current_user.id):
                revoke_token_payload(refresh_payload)
        except AuthError:
            pass

    record_audit(
        action="AUTH_LOGOUT",
        resource_type="auth",
        resource_id=g.current_user.id,
        actor_user_id=g.current_user.id,
        actor_role=g.current_user.role,
        details={"portal": g.jwt_payload.get("portal")},
        commit=True,
    )
    return success_response(message="Logged out successfully.")


@auth_bp.get("/me")
@require_auth()
def get_current_session():
    user = g.current_user
    context = {}
    if user.role == Role.CUSTOMER and user.customer_profile:
        context["customer_profile"] = user.customer_profile.to_dict()
    elif user.role == Role.VENDOR and g.current_vendor:
        context["vendor"] = g.current_vendor.to_admin_dict()

    return success_response(
        data={
            "user": user.to_safe_dict(),
            "portal": g.jwt_payload.get("portal"),
            "context": context,
        }
    )
