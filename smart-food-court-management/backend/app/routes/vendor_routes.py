from flask import Blueprint, g, request
from app.extensions import db
from app.middleware.auth import optional_auth, require_roles
from app.models.menu import MenuItem
from app.models.user import User
from app.models.vendor import Vendor, VendorUser
from app.services.audit_service import log_audit
from app.utils.responses import error_response, success_response
from app.utils.validators import require_fields, slugify

vendor_bp = Blueprint("vendors", __name__, url_prefix="/api/vendors")


@vendor_bp.get("")
def list_vendors():
    user = optional_auth()
    search = (request.args.get("search") or "").strip()
    cuisine = (request.args.get("cuisine") or "").strip()
    include_all = request.args.get("include_all") == "true"

    query = Vendor.query
    if include_all and user and user.role == "ADMIN":
        pass
    else:
        query = query.filter(Vendor.approval_status == "APPROVED")

    if search:
        like_term = f"%{search}%"
        query = query.filter(
            (Vendor.name.ilike(like_term))
            | (Vendor.cuisine_type.ilike(like_term))
            | (Vendor.description.ilike(like_term))
            | (Vendor.stall_number.ilike(like_term))
        )

    if cuisine and cuisine.lower() != "all":
        query = query.filter(Vendor.cuisine_type.ilike(f"%{cuisine}%"))

    vendors = query.order_by(Vendor.name.asc()).all()
    return success_response([v.to_dict(include_stats=True) for v in vendors], "Vendors retrieved")


@vendor_bp.post("")
@require_roles("ADMIN")
def create_vendor():
    data = request.get_json(silent=True) or {}
    missing = require_fields(data, ["name", "stall_number"])
    if missing:
        return error_response(f"Missing required fields: {', '.join(missing)}", 400)

    stall_number = data["stall_number"].strip()
    if Vendor.query.filter_by(stall_number=stall_number).first():
        return error_response(f"Stall number {stall_number} already exists", 409)

    name = data["name"].strip()
    base_slug = slugify(name) or "vendor"
    slug = base_slug
    idx = 1
    while Vendor.query.filter_by(slug=slug).first():
        idx += 1
        slug = f"{base_slug}-{idx}"

    vendor = Vendor(
        name=name,
        slug=slug,
        stall_number=stall_number,
        description=data.get("description"),
        cuisine_type=(data.get("cuisine_type") or "Multi-Cuisine").strip(),
        logo_url=data.get("logo_url"),
        banner_url=data.get("banner_url"),
        approval_status=data.get("approval_status", "APPROVED"),
        is_open=bool(data.get("is_open", True)),
        prep_time_mins=int(data.get("prep_time_mins", 15)),
    )
    db.session.add(vendor)
    db.session.flush()

    owner_user_id = data.get("owner_user_id")
    if owner_user_id:
        owner = User.query.get(owner_user_id)
        if not owner or owner.role != "VENDOR":
            db.session.rollback()
            return error_response("owner_user_id must refer to a VENDOR user", 400)
        db.session.add(VendorUser(vendor_id=vendor.id, user_id=owner.id, designation="OWNER"))

    log_audit(g.current_user, "VENDOR_CREATED", "vendor", vendor.id, {"name": vendor.name})
    db.session.commit()
    return success_response(vendor.to_dict(), "Vendor created", 201)


@vendor_bp.get("/<int:vendor_id>")
def get_vendor(vendor_id: int):
    user = optional_auth()
    vendor = Vendor.query.get(vendor_id)
    if not vendor:
        return error_response("Vendor not found", 404)

    is_owner = user and user.role == "VENDOR" and user.vendor_link and user.vendor_link.vendor_id == vendor_id
    is_admin = user and user.role == "ADMIN"
    if vendor.approval_status != "APPROVED" and not (is_owner or is_admin):
        return error_response("Vendor is not publicly available", 404)

    menu_query = MenuItem.query.filter_by(vendor_id=vendor.id)
    if not (is_owner or is_admin):
        menu_query = menu_query.filter_by(is_available=True)

    result = vendor.to_dict(include_stats=True)
    result["menu_items"] = [m.to_dict() for m in menu_query.order_by(MenuItem.name.asc()).all()]
    return success_response(result, "Vendor details retrieved")


@vendor_bp.put("/<int:vendor_id>")
@require_roles("VENDOR", "ADMIN")
def update_vendor(vendor_id: int):
    user = g.current_user
    vendor = Vendor.query.get(vendor_id)
    if not vendor:
        return error_response("Vendor not found", 404)

    if user.role == "VENDOR":
        if not user.vendor_link or user.vendor_link.vendor_id != vendor_id:
            return error_response("Forbidden: you can only update your own vendor profile", 403)

    data = request.get_json(silent=True) or {}
    for field in ("name", "description", "cuisine_type", "logo_url", "banner_url"):
        if field in data and data[field] is not None:
            setattr(vendor, field, data[field].strip() if isinstance(data[field], str) else data[field])

    if "is_open" in data:
        vendor.is_open = bool(data["is_open"])
    if "prep_time_mins" in data:
        try:
            vendor.prep_time_mins = max(1, int(data["prep_time_mins"]))
        except (TypeError, ValueError):
            return error_response("prep_time_mins must be an integer", 400)

    if user.role == "ADMIN" and "stall_number" in data and data["stall_number"]:
        new_stall = data["stall_number"].strip()
        conflict = Vendor.query.filter(Vendor.stall_number == new_stall, Vendor.id != vendor.id).first()
        if conflict:
            return error_response(f"Stall number {new_stall} already exists", 409)
        vendor.stall_number = new_stall

    log_audit(user, "VENDOR_UPDATED", "vendor", vendor.id, {"fields": list(data.keys())})
    db.session.commit()
    return success_response(vendor.to_dict(), "Vendor updated")
