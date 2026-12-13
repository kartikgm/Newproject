from functools import wraps
from datetime import datetime, timedelta, timezone
import jwt
from flask import current_app, g, request
from app.models.user import User
from app.utils.responses import error_response


def generate_access_token(user: User) -> str:
    hours = current_app.config.get("JWT_ACCESS_TOKEN_EXPIRES_HOURS", 12)
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "tv": user.token_version,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=hours)).timestamp()),
    }
    return jwt.encode(payload, current_app.config["JWT_SECRET_KEY"], algorithm="HS256")


def decode_access_token(token: str) -> dict:
    return jwt.decode(token, current_app.config["JWT_SECRET_KEY"], algorithms=["HS256"])


def _extract_bearer_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    return None


def authenticate_request():
    token = _extract_bearer_token()
    if not token:
        return None, error_response("Authentication token is required", 401)
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except jwt.ExpiredSignatureError:
        return None, error_response("Authentication token has expired", 401)
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None, error_response("Invalid authentication token", 401)

    user = User.query.get(user_id)
    if not user or not user.is_active:
        return None, error_response("User account not found or deactivated", 401)

    if payload.get("tv") != user.token_version:
        return None, error_response("Session has been logged out. Please sign in again.", 401)

    g.current_user = user
    return user, None


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        _, err = authenticate_request()
        if err:
            return err
        return fn(*args, **kwargs)

    return wrapper


def require_roles(*allowed_roles: str):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user, err = authenticate_request()
            if err:
                return err
            if user.role not in allowed_roles:
                return error_response(
                    f"Forbidden: requires one of roles {', '.join(allowed_roles)}",
                    403,
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def optional_auth():
    token = _extract_bearer_token()
    if not token:
        g.current_user = None
        return None
    try:
        payload = decode_access_token(token)
        user = User.query.get(int(payload["sub"]))
        if user and user.is_active and payload.get("tv") == user.token_version:
            g.current_user = user
            return user
    except Exception:
        pass
    g.current_user = None
    return None
