from flask import Blueprint, g, request
from app.extensions import db
from app.middleware.auth import generate_access_token, login_required
from app.models.cart import Cart
from app.models.user import CustomerProfile, User
from app.models.vendor import Vendor, VendorUser
from app.services.audit_service import log_audit
from app.utils.responses import error_response, success_response
from app.utils.validators import require_fields, slugify, validate_email

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    missing = require_fields(data, ["email", "password", "full_name"])
    if missing:
        return error_response(f"Missing required fields: {', '.join(missing)}", 400)

    email = data["email"].strip().lower()
    if not validate_email(email):
        return error_response("Invalid email format", 400)

    password = data["password"]
    if len(password) < 6:
        return error_response("Password must be at least 6 characters", 400)

    requested_role = (data.get("role") or "CUSTOMER").strip().upper()
    if requested_role not in ("CUSTOMER", "VENDOR"):
        return error_response(
            "Self-registration is only permitted for CUSTOMER or VENDOR accounts", 403
        )

    if User.query.filter_by(email=email).first():
        return error_response("An account with this email already exists", 409)

    user = User(
        email=email,
        full_name=data["full_name"].strip(),
        phone=(data.get("phone") or "").strip() or None,
        role=requested_role,
        is_active=True,
    )
    user.set_password(password)

    try:
        db.session.add(user)
        db.session.flush()

        vendor_obj = None
        if requested_role == "CUSTOMER":
            db.session.add(
                CustomerProfile(
                    user_id=user.id,
                    default_pickup_note=data.get("default_pickup_note"),
                    address_line=data.get("address_line"),
                    city=data.get("city"),
                )
            )
            db.session.add(Cart(user_id=user.id))
        elif requested_role == "VENDOR":
            vendor_name = (data.get("vendor_name") or "").strip()
            stall_number = (data.get("stall_number") or "").strip()
            if not vendor_name or not stall_number:
                db.session.rollback()
                return error_response(
                    "vendor_name and stall_number are required for vendor registration", 400
                )
            if Vendor.query.filter_by(stall_number=stall_number).first():
                db.session.rollback()
                return error_response(f"Stall number {stall_number} is already taken", 409)

            base_slug = slugify(vendor_name) or f"vendor-{user.id}"
            slug = base_slug
            counter = 1
            while Vendor.query.filter_by(slug=slug).first():
                counter += 1
                slug = f"{base_slug}-{counter}"

            vendor_obj = Vendor(
                name=vendor_name,
                slug=slug,
                stall_number=stall_number,
                description=data.get("vendor_description") or "",
                cuisine_type=(data.get("cuisine_type") or "Multi-Cuisine").strip(),
                approval_status="PENDING",
                is_open=True,
                prep_time_mins=int(data.get("prep_time_mins") or 15),
            )
            db.session.add(vendor_obj)
            db.session.flush()
            db.session.add(VendorUser(vendor_id=vendor_obj.id, user_id=user.id, designation="OWNER"))

        log_audit(user, "USER_REGISTERED", "user", user.id, {"role": requested_role})
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        return error_response(f"Registration failed: {str(exc)}", 500)

    token = generate_access_token(user)
    payload = _build_user_profile_payload(user)
    payload["access_token"] = token
    return success_response(payload, "Registration successful", 201)


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    missing = require_fields(data, ["email", "password"])
    if missing:
        return error_response(f"Missing required fields: {', '.join(missing)}", 400)

    email = data["email"].strip().lower()
    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(data["password"]):
        return error_response("Invalid email or password", 401)

    if not user.is_active:
        return error_response("Your account has been deactivated. Contact administrator.", 403)

    token = generate_access_token(user)
    payload = _build_user_profile_payload(user)
    payload["access_token"] = token
    return success_response(payload, "Login successful", 200)


@auth_bp.post("/logout")
@login_required
def logout():
    user = g.current_user
    user.token_version += 1
    db.session.commit()
    return success_response(None, "Logged out successfully", 200)


@auth_bp.get("/profile")
@login_required
def get_profile():
    return success_response(_build_user_profile_payload(g.current_user), "Profile fetched")


@auth_bp.put("/profile")
@login_required
def update_profile():
    user = g.current_user
    data = request.get_json(silent=True) or {}

    if data.get("full_name"):
        user.full_name = data["full_name"].strip()
    if "phone" in data:
        user.phone = (data.get("phone") or "").strip() or None

    if user.role == "CUSTOMER" and user.customer_profile:
        cp = user.customer_profile
        if "default_pickup_note" in data:
            cp.default_pickup_note = data.get("default_pickup_note")
        if "address_line" in data:
            cp.address_line = data.get("address_line")
        if "city" in data:
            cp.city = data.get("city")
        if "preferred_payment_method" in data:
            cp.preferred_payment_method = data.get("preferred_payment_method")

    db.session.commit()
    return success_response(_build_user_profile_payload(user), "Profile updated")


def _build_user_profile_payload(user: User) -> dict:
    data = user.to_dict()
    if user.role == "CUSTOMER" and user.customer_profile:
        data["customer_profile"] = user.customer_profile.to_dict()
    elif user.role == "VENDOR" and user.vendor_link:
        data["vendor"] = user.vendor_link.vendor.to_dict()
        data["vendor_designation"] = user.vendor_link.designation
    elif user.role == "KITCHEN_STAFF" and user.kitchen_profile:
        data["kitchen_profile"] = user.kitchen_profile.to_dict()
    return data
