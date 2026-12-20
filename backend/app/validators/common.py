import re
from decimal import Decimal, InvalidOperation

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
PHONE_REGEX = re.compile(r"^[0-9+\-\s()]{7,25}$")


class ValidationError(ValueError):
    def __init__(self, message: str, field: str | None = None):
        super().__init__(message)
        self.message = message
        self.field = field


def require_json_body(req) -> dict:
    data = req.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValidationError("Request body must be a valid JSON object.")
    return data


def validate_email(value: str | None) -> str:
    if not isinstance(value, str):
        raise ValidationError("Email is required.", "email")
    email = value.strip().lower()
    if not email or len(email) > 255 or not EMAIL_REGEX.match(email):
        raise ValidationError("Please provide a valid email address.", "email")
    return email


def validate_password(value: str | None, field: str = "password") -> str:
    if not isinstance(value, str) or len(value) < 8:
        raise ValidationError("Password must be at least 8 characters long.", field)
    if len(value) > 128:
        raise ValidationError("Password cannot exceed 128 characters.", field)
    has_upper = any(c.isupper() for c in value)
    has_lower = any(c.islower() for c in value)
    has_digit = any(c.isdigit() for c in value)
    if not (has_upper and has_lower and has_digit):
        raise ValidationError(
            "Password must include at least one uppercase letter, one lowercase letter, and one digit.",
            field,
        )
    return value


def validate_non_empty_string(value, field: str, max_len: int = 150, min_len: int = 1) -> str:
    if not isinstance(value, str):
        raise ValidationError(f"{field.replace('_', ' ').title()} is required.", field)
    cleaned = value.strip()
    if len(cleaned) < min_len:
        raise ValidationError(f"{field.replace('_', ' ').title()} cannot be empty.", field)
    if len(cleaned) > max_len:
        raise ValidationError(f"{field.replace('_', ' ').title()} must be at most {max_len} characters.", field)
    return cleaned


def validate_optional_string(value, field: str, max_len: int = 500) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValidationError(f"{field.replace('_', ' ').title()} must be text.", field)
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > max_len:
        raise ValidationError(f"{field.replace('_', ' ').title()} must be at most {max_len} characters.", field)
    return cleaned


def validate_optional_phone(value) -> str | None:
    cleaned = validate_optional_string(value, "phone", max_len=25)
    if cleaned is None:
        return None
    if not PHONE_REGEX.match(cleaned):
        raise ValidationError("Phone number format is invalid.", "phone")
    return cleaned


def validate_positive_decimal(value, field: str = "price") -> Decimal:
    try:
        dec = Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError(f"{field.replace('_', ' ').title()} must be a valid decimal amount.", field)
    if dec <= Decimal("0.00"):
        raise ValidationError(f"{field.replace('_', ' ').title()} must be greater than zero.", field)
    if dec > Decimal("999999.99"):
        raise ValidationError(f"{field.replace('_', ' ').title()} exceeds maximum allowed value.", field)
    return dec


def validate_positive_int(value, field: str = "quantity", max_val: int = 1000) -> int:
    try:
        num = int(value)
    except (TypeError, ValueError):
        raise ValidationError(f"{field.replace('_', ' ').title()} must be a whole number.", field)
    if num < 1 or num > max_val:
        raise ValidationError(f"{field.replace('_', ' ').title()} must be between 1 and {max_val}.", field)
    return num


def parse_pagination_args(args, default_per_page: int = 20, max_per_page: int = 100) -> tuple[int, int]:
    try:
        page = int(args.get("page", 1))
    except (TypeError, ValueError):
        page = 1
    try:
        per_page = int(args.get("per_page", default_per_page))
    except (TypeError, ValueError):
        per_page = default_per_page
    page = max(1, page)
    per_page = max(1, min(per_page, max_per_page))
    return page, per_page


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "item"
