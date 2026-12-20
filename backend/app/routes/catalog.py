from flask import Blueprint, request
from sqlalchemy import or_
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.models import Category, MenuItem, Vendor, VendorApprovalStatus
from app.utils.responses import error_response, paginated_response, success_response
from app.validators.common import parse_pagination_args

catalog_bp = Blueprint("catalog", __name__, url_prefix="/api")


@catalog_bp.get("/categories")
def list_categories():
    categories = (
        Category.query.filter_by(is_active=True)
        .order_by(Category.display_order.asc(), Category.name.asc())
        .all()
    )
    return success_response(data=[c.to_dict() for c in categories])


@catalog_bp.get("/vendors")
def list_approved_vendors():
    page, per_page = parse_pagination_args(request.args, default_per_page=12, max_per_page=50)
    search = (request.args.get("search") or "").strip()
    open_only = request.args.get("open_only", "").lower() == "true"

    query = Vendor.query.filter(Vendor.approval_status == VendorApprovalStatus.APPROVED)
    if open_only:
        query = query.filter(Vendor.is_open.is_(True))
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            or_(
                Vendor.stall_name.ilike(like_term),
                Vendor.cuisine_type.ilike(like_term),
                Vendor.description.ilike(like_term),
            )
        )

    pagination = query.order_by(Vendor.is_open.desc(), Vendor.stall_name.asc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return paginated_response(pagination.items, pagination, lambda v: v.to_public_dict())


@catalog_bp.get("/vendors/<int:vendor_id>")
def get_vendor_details(vendor_id: int):
    vendor = Vendor.query.filter_by(
        id=vendor_id, approval_status=VendorApprovalStatus.APPROVED
    ).first()
    if vendor is None:
        return error_response("Vendor not found or not currently active.", 404, "VENDOR_NOT_FOUND")

    items = (
        MenuItem.query.options(joinedload(MenuItem.category), joinedload(MenuItem.vendor))
        .filter_by(vendor_id=vendor.id, is_deleted=False)
        .order_by(MenuItem.is_available.desc(), MenuItem.name.asc())
        .all()
    )
    return success_response(
        data={
            "vendor": vendor.to_public_dict(),
            "menu_items": [item.to_dict() for item in items],
        }
    )


@catalog_bp.get("/menu-items")
def list_menu_items():
    page, per_page = parse_pagination_args(request.args, default_per_page=18, max_per_page=60)
    search = (request.args.get("search") or "").strip()
    category_id = request.args.get("category_id", type=int)
    vendor_id = request.args.get("vendor_id", type=int)
    vegetarian_only = request.args.get("vegetarian_only", "").lower() == "true"
    dietary = (request.args.get("dietary") or "").strip().lower()
    available_only = request.args.get("available_only", "true").lower() != "false"
    min_price = request.args.get("min_price", type=float)
    max_price = request.args.get("max_price", type=float)

    query = (
        MenuItem.query.join(Vendor, MenuItem.vendor_id == Vendor.id)
        .join(Category, MenuItem.category_id == Category.id)
        .options(joinedload(MenuItem.vendor), joinedload(MenuItem.category))
        .filter(
            MenuItem.is_deleted.is_(False),
            Vendor.approval_status == VendorApprovalStatus.APPROVED,
            Category.is_active.is_(True),
        )
    )

    if available_only:
        query = query.filter(MenuItem.is_available.is_(True), Vendor.is_open.is_(True))
    if category_id:
        query = query.filter(MenuItem.category_id == category_id)
    if vendor_id:
        query = query.filter(MenuItem.vendor_id == vendor_id)
    if vegetarian_only or dietary == "veg":
        query = query.filter(MenuItem.is_vegetarian.is_(True))
    elif dietary == "nonveg":
        query = query.filter(MenuItem.is_vegetarian.is_(False))
    if min_price is not None:
        query = query.filter(MenuItem.price >= min_price)
    if max_price is not None:
        query = query.filter(MenuItem.price <= max_price)
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            or_(
                MenuItem.name.ilike(like_term),
                MenuItem.main_ingredients.ilike(like_term),
                MenuItem.description.ilike(like_term),
                Vendor.stall_name.ilike(like_term),
                Category.name.ilike(like_term),
            )
        )

    pagination = query.order_by(MenuItem.created_at.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return paginated_response(pagination.items, pagination, lambda m: m.to_dict())


@catalog_bp.get("/menu-items/<int:item_id>")
def get_menu_item_details(item_id: int):
    item = (
        MenuItem.query.join(Vendor, MenuItem.vendor_id == Vendor.id)
        .options(joinedload(MenuItem.vendor), joinedload(MenuItem.category))
        .filter(
            MenuItem.id == item_id,
            MenuItem.is_deleted.is_(False),
            Vendor.approval_status == VendorApprovalStatus.APPROVED,
        )
        .first()
    )
    if item is None:
        return error_response("Menu item not found.", 404, "MENU_ITEM_NOT_FOUND")

    related_by_category = (
        MenuItem.query.join(Vendor, MenuItem.vendor_id == Vendor.id)
        .options(joinedload(MenuItem.vendor), joinedload(MenuItem.category))
        .filter(
            MenuItem.id != item.id,
            MenuItem.category_id == item.category_id,
            MenuItem.is_deleted.is_(False),
            MenuItem.is_available.is_(True),
            Vendor.approval_status == VendorApprovalStatus.APPROVED,
            Vendor.is_open.is_(True),
        )
        .order_by(MenuItem.created_at.desc())
        .limit(6)
        .all()
    )

    related_by_vendor = (
        MenuItem.query.join(Vendor, MenuItem.vendor_id == Vendor.id)
        .options(joinedload(MenuItem.vendor), joinedload(MenuItem.category))
        .filter(
            MenuItem.id != item.id,
            MenuItem.vendor_id == item.vendor_id,
            MenuItem.is_deleted.is_(False),
            MenuItem.is_available.is_(True),
            Vendor.approval_status == VendorApprovalStatus.APPROVED,
        )
        .order_by(MenuItem.created_at.desc())
        .limit(6)
        .all()
    )

    payload = item.to_dict()
    payload["related_by_category"] = [m.to_dict() for m in related_by_category]
    payload["related_by_vendor"] = [m.to_dict() for m in related_by_vendor]
    return success_response(data=payload)
