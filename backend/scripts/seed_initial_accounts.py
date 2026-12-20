r"""Secure, idempotent initial account seeding script for Smart Food Court.

Seeds initial ADMIN and VENDOR accounts into the configured database
(AWS RDS MySQL 8, local MySQL 8, or SQLite) without hardcoding any passwords
in source code and without ever creating duplicate records.

Active roles supported: CUSTOMER, VENDOR, ADMIN.

Environment variables (read from process env or backend/.env):
    DATABASE_URL            SQLAlchemy database URI (MySQL/RDS or SQLite)

    ADMIN_EMAIL             e.g. admin@smartfoodcourt.com
    ADMIN_PASSWORD          Strong password (min 8 chars, upper, lower, digit)
    ADMIN_NAME              Optional (default: "Food Court Admin")

    VENDOR_EMAIL            e.g. vendor@smartfoodcourt.com
    VENDOR_PASSWORD         Strong password (min 8 chars, upper, lower, digit)
    VENDOR_NAME             Optional (default: "Food Court Vendor")
    VENDOR_STALL_NAME       Optional stall name (reuses first approved stall if unset)

Usage (PowerShell):
    cd backend
    $env:DATABASE_URL="mysql+pymysql://<user>:<password>@<rds-host>:3306/smart_food_court_db?charset=utf8mb4"
    $env:ADMIN_EMAIL="admin@smartfoodcourt.com"
    $env:ADMIN_PASSWORD="<strong-admin-password>"
    $env:VENDOR_EMAIL="vendor@smartfoodcourt.com"
    $env:VENDOR_PASSWORD="<strong-vendor-password>"
    .\.venv\Scripts\python.exe scripts\seed_initial_accounts.py
"""

from __future__ import annotations

import os
import sys
from typing import Any

from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

load_dotenv(os.path.join(BASE_DIR, ".env"), override=False)

from app import create_app  # noqa: E402
from app.extensions import db  # noqa: E402
from app.models import (  # noqa: E402
    AccountStatus,
    Role,
    User,
    Vendor,
    VendorApprovalStatus,
    VendorUser,
    utcnow,
)
from app.services.audit_service import record_audit  # noqa: E402
from app.validators.common import (  # noqa: E402
    ValidationError,
    slugify,
    validate_email,
    validate_non_empty_string,
    validate_password,
)


def _read_account_spec(prefix: str, default_name: str) -> dict[str, str] | None:
    raw_email = (os.getenv(f"{prefix}_EMAIL") or "").strip()
    raw_password = os.getenv(f"{prefix}_PASSWORD") or ""
    raw_name = (os.getenv(f"{prefix}_NAME") or default_name).strip()

    if not raw_email and not raw_password:
        return None
    if not raw_email or not raw_password:
        raise ValidationError(
            f"Both {prefix}_EMAIL and {prefix}_PASSWORD must be set together."
        )

    return {
        "email": validate_email(raw_email),
        "password": validate_password(raw_password, f"{prefix}_PASSWORD"),
        "full_name": validate_non_empty_string(raw_name, f"{prefix}_NAME", max_len=150),
    }


def _generate_unique_slug(stall_name: str) -> str:
    base = slugify(stall_name)
    slug = base
    counter = 1
    while Vendor.query.filter_by(slug=slug).first() is not None:
        counter += 1
        slug = f"{base}-{counter}"
    return slug


def _resolve_or_create_vendor(
    contact_email: str,
    stall_name: str | None,
    admin_user_id: int | None,
) -> tuple[Vendor, bool]:
    if stall_name:
        existing = Vendor.query.filter_by(stall_name=stall_name).first()
        if existing is not None:
            return existing, False
        vendor = Vendor(
            stall_name=stall_name,
            slug=_generate_unique_slug(stall_name),
            stall_number="A-01",
            cuisine_type="Multi-Cuisine",
            description="Primary approved stall configured during initial account seeding.",
            contact_email=contact_email,
            approval_status=VendorApprovalStatus.APPROVED,
            is_open=True,
            approved_by=admin_user_id,
            approved_at=utcnow(),
        )
        db.session.add(vendor)
        db.session.flush()
        return vendor, True

    existing_approved = (
        Vendor.query.filter_by(approval_status=VendorApprovalStatus.APPROVED)
        .order_by(Vendor.id.asc())
        .first()
    )
    if existing_approved is not None:
        return existing_approved, False

    default_stall = "Smart Food Court Flagship"
    existing_any = Vendor.query.filter_by(stall_name=default_stall).first()
    if existing_any is not None:
        return existing_any, False

    vendor = Vendor(
        stall_name=default_stall,
        slug=_generate_unique_slug(default_stall),
        stall_number="A-01",
        cuisine_type="Multi-Cuisine",
        description="Primary approved stall created during initial account seeding.",
        contact_email=contact_email,
        approval_status=VendorApprovalStatus.APPROVED,
        is_open=True,
        approved_by=admin_user_id,
        approved_at=utcnow(),
    )
    db.session.add(vendor)
    db.session.flush()
    return vendor, True


def _ensure_user(spec: dict[str, str], role: str, actor_id: int | None = None) -> tuple[User | None, str]:
    existing = User.query.filter_by(email=spec["email"]).first()
    if existing is not None:
        if existing.role != role:
            print(
                f"[WARN] Skipping {spec['email']}: already exists with role={existing.role} "
                f"(expected {role}). Existing record was not modified.",
                file=sys.stderr,
            )
            return None, "role_conflict"
        return existing, "exists"

    user = User(
        email=spec["email"],
        full_name=spec["full_name"],
        role=role,
        status=AccountStatus.ACTIVE,
        is_active=True,
    )
    user.set_password(spec["password"])
    db.session.add(user)
    db.session.flush()
    record_audit(
        action="INITIAL_ACCOUNT_SEEDED",
        resource_type="user",
        resource_id=user.id,
        actor_user_id=actor_id,
        actor_role=Role.ADMIN if actor_id else None,
        details={"email": user.email, "role": role, "source": "seed_initial_accounts"},
        commit=False,
    )
    return user, "created"


def seed_accounts_in_context(
    admin_spec: dict[str, str] | None = None,
    vendor_spec: dict[str, str] | None = None,
    vendor_stall_name: str | None = None,
) -> dict[str, Any]:
    """Idempotently seed ADMIN and VENDOR accounts inside an app context."""
    summary: dict[str, Any] = {}
    admin_user_id: int | None = None

    if admin_spec:
        admin_user, status = _ensure_user(admin_spec, Role.ADMIN)
        if admin_user is not None:
            admin_user_id = admin_user.id
            summary["admin"] = {
                "status": status,
                "id": admin_user.id,
                "email": admin_user.email,
                "role": admin_user.role,
            }
        else:
            summary["admin"] = {"status": status, "email": admin_spec["email"]}

    if vendor_spec:
        vendor_user, status = _ensure_user(vendor_spec, Role.VENDOR, actor_id=admin_user_id)
        if vendor_user is not None:
            vu = VendorUser.query.filter_by(user_id=vendor_user.id).first()
            vendor_created = False
            if vu is not None and vu.vendor is not None:
                target_vendor = vu.vendor
            else:
                target_vendor, vendor_created = _resolve_or_create_vendor(
                    contact_email=vendor_user.email,
                    stall_name=vendor_stall_name,
                    admin_user_id=admin_user_id,
                )
                vu = VendorUser(user_id=vendor_user.id, vendor_id=target_vendor.id, is_owner=True)
                db.session.add(vu)
                db.session.flush()
                if status == "exists":
                    status = "linked"
            summary["vendor"] = {
                "status": status,
                "id": vendor_user.id,
                "email": vendor_user.email,
                "role": vendor_user.role,
                "vendor_id": target_vendor.id,
                "stall_name": target_vendor.stall_name,
                "vendor_created": vendor_created,
            }
        else:
            summary["vendor"] = {"status": status, "email": vendor_spec["email"]}

    db.session.commit()
    return summary


def main() -> int:
    try:
        admin_spec = _read_account_spec("ADMIN", "Food Court Admin")
        vendor_spec = _read_account_spec("VENDOR", "Food Court Vendor")
    except ValidationError as exc:
        print(f"[ERROR] Validation failed: {exc.message}", file=sys.stderr)
        return 1

    if not any((admin_spec, vendor_spec)):
        print(
            "[ERROR] No account credentials provided. Set ADMIN_EMAIL/ADMIN_PASSWORD "
            "and/or VENDOR_EMAIL/VENDOR_PASSWORD in the environment or backend/.env.",
            file=sys.stderr,
        )
        return 1

    vendor_stall_name = (os.getenv("VENDOR_STALL_NAME") or "").strip() or None
    app = create_app(os.getenv("FLASK_ENV", "development"))
    with app.app_context():
        db_url = app.config.get("SQLALCHEMY_DATABASE_URI", "")
        db_backend = db_url.split(":", 1)[0] if ":" in db_url else "unknown"
        print(f"Seeding initial accounts against database driver: {db_backend}")
        try:
            summary = seed_accounts_in_context(
                admin_spec=admin_spec,
                vendor_spec=vendor_spec,
                vendor_stall_name=vendor_stall_name,
            )
        except ValidationError as exc:
            db.session.rollback()
            print(f"[ERROR] {exc.message}", file=sys.stderr)
            return 1
        except Exception as exc:
            db.session.rollback()
            print(f"[ERROR] Database seeding failed: {exc}", file=sys.stderr)
            return 1

    had_conflict = False
    for label, info in summary.items():
        status = info["status"]
        if status == "role_conflict":
            had_conflict = True
            print(f"  - {label.upper()}: SKIPPED (role conflict) -> {info['email']}")
        elif status == "created":
            extra = f" | stall={info['stall_name']}" if "stall_name" in info else ""
            print(
                f"  - {label.upper()}: CREATED (id={info['id']}, role={info['role']}, "
                f"email={info['email']}{extra})"
            )
        elif status == "linked":
            print(
                f"  - {label.upper()}: ALREADY EXISTED, LINKED TO STALL "
                f"(id={info['id']}, email={info['email']}, stall={info.get('stall_name')})"
            )
        else:
            print(
                f"  - {label.upper()}: ALREADY EXISTS, SKIPPED "
                f"(id={info['id']}, email={info['email']})"
            )

    return 1 if had_conflict else 0


if __name__ == "__main__":
    raise SystemExit(main())
