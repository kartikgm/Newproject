import re

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


def validate_email(email: str | None) -> bool:
    return bool(email and EMAIL_REGEX.match(email.strip()))


def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9\s-]", "", text.strip().lower())
    return re.sub(r"[\s_-]+", "-", cleaned).strip("-")


def require_fields(data: dict, required: list[str]) -> list[str]:
    missing = []
    for field in required:
        val = data.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            missing.append(field)
    return missing


def parse_positive_float(value, field_name: str = "amount") -> tuple[float | None, str | None]:
    try:
        num = float(value)
        if num <= 0:
            return None, f"{field_name} must be greater than 0"
        return round(num, 2), None
    except (TypeError, ValueError):
        return None, f"{field_name} must be a valid number"


def parse_positive_int(value, field_name: str = "quantity") -> tuple[int | None, str | None]:
    try:
        num = int(value)
        if num <= 0:
            return None, f"{field_name} must be greater than 0"
        return num, None
    except (TypeError, ValueError):
        return None, f"{field_name} must be a valid integer"
