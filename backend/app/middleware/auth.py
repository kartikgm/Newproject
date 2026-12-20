from functools import wraps

from flask import g, request

from app.models import Portal, Role, VendorApprovalStatus
from app.services.auth_service import AuthError, decode_and_verify_token
from app.utils.responses import error_response


def extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header[7:].strip()
    return token or None


def require_auth(allowed_roles: set[str] | None = None, required_portal: str | None = None):
    """Enforce JWT authentication, token revocation check, strict role & portal isolation."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            token = extract_bearer_token()
            if not token:
                return error_response(
                    "Authentication credentials were not provided.",
                    status_code=401,
                    code="AUTH_REQUIRED",
                )

            try:
                payload, user = decode_and_verify_token(token, expected_type="access")
            except AuthError as exc:
                return error_response(exc.message, status_code=exc.status_code, code=exc.code)

            if allowed_roles is not None and user.role not in allowed_roles:
                return error_response(
                    "You do not have permission to access this resource.",
                    status_code=403,
                    code="FORBIDDEN_ROLE",
                )

            if required_portal is not None and payload.get("portal") != required_portal:
                return error_response(
                    "Token was not issued for this portal.",
                    status_code=403,
                    code="FORBIDDEN_PORTAL",
                )

            g.current_user = user
            g.jwt_payload = payload
            g.current_vendor = None

            if user.role == Role.VENDOR:
                vu = user.vendor_user
                if vu is None or vu.vendor is None:
                    return error_response("Vendor profile not linked.", 403, "VENDOR_NOT_LINKED")
                if vu.vendor.approval_status != VendorApprovalStatus.APPROVED:
                    return error_response("Vendor stall is not approved.", 403, "VENDOR_NOT_APPROVED")
                g.current_vendor = vu.vendor

            return fn(*args, **kwargs)

        return wrapper

    return decorator


def require_customer(fn):
    return require_auth(allowed_roles={Role.CUSTOMER}, required_portal=Portal.CUSTOMER)(fn)


def require_vendor(fn):
    return require_auth(allowed_roles={Role.VENDOR}, required_portal=Portal.VENDOR)(fn)


def require_admin(fn):
    return require_auth(allowed_roles={Role.ADMIN}, required_portal=Portal.ADMIN)(fn)
