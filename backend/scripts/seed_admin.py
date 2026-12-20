r"""Secure initial Admin account seed script.

Usage (PowerShell):
    cd backend
    $env:DATABASE_URL="mysql+pymysql://<user>:<password>@<rds-host>:3306/<db>?charset=utf8mb4"
    $env:ADMIN_EMAIL="admin@yourdomain.com"
    $env:ADMIN_NAME="Food Court Admin"
    $env:ADMIN_PASSWORD="StrongPassword123"
    .\.venv\Scripts\python.exe scripts\seed_admin.py

If ADMIN_EMAIL / ADMIN_NAME / ADMIN_PASSWORD are not provided via environment
variables, the script prompts interactively (password input is hidden).
Never hardcode credentials in source files or frontend code.
"""

from __future__ import annotations

import getpass
import os
import sys

from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

load_dotenv(os.path.join(BASE_DIR, ".env"))

from app import create_app  # noqa: E402
from app.extensions import db  # noqa: E402
from app.models import AccountStatus, Role, User  # noqa: E402
from app.validators.common import (  # noqa: E402
    ValidationError,
    validate_email,
    validate_non_empty_string,
    validate_password,
)


def main() -> int:
    app = create_app(os.getenv("FLASK_ENV", "development"))

    email = os.getenv("ADMIN_EMAIL") or input("Admin email: ").strip()
    full_name = os.getenv("ADMIN_NAME") or input("Admin full name: ").strip()
    password = os.getenv("ADMIN_PASSWORD")
    if not password:
        password = getpass.getpass("Admin password (min 8 chars, upper, lower, digit): ")
        confirm = getpass.getpass("Confirm admin password: ")
        if password != confirm:
            print("Error: Passwords do not match.", file=sys.stderr)
            return 1

    try:
        clean_email = validate_email(email)
        clean_name = validate_non_empty_string(full_name, "full_name", max_len=150)
        clean_password = validate_password(password)
    except ValidationError as exc:
        print(f"Validation error: {exc.message}", file=sys.stderr)
        return 1

    with app.app_context():
        existing = User.query.filter_by(email=clean_email).first()
        if existing is not None:
            print(f"Account '{clean_email}' already exists (role={existing.role}, status={existing.effective_status}). No changes made.")
            return 0

        admin = User(
            email=clean_email,
            full_name=clean_name,
            role=Role.ADMIN,
            status=AccountStatus.ACTIVE,
            is_active=True,
        )
        admin.set_password(clean_password)
        db.session.add(admin)
        db.session.commit()
        print(f"Initial Admin account created successfully for {clean_email} (id={admin.id}, password hashed with bcrypt).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
