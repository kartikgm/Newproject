import os
import uuid
from flask import Blueprint, current_app, g, request, send_from_directory
from werkzeug.utils import secure_filename
from app.extensions import db
from app.middleware.auth import optional_auth, require_roles
from app.models.menu import Category, MenuItem
from app.models.vendor import Vendor
from app.services.audit_service import log_audit
from app.utils.responses import error_response, success_response
from app.utils.validators import parse_positive_float, parse_positive_int, require_fields, slugify

menu_bp = Blueprint("menu", __name__, url_prefix="/api")


def _allowed_image(filename: str) -> bool:
    if "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in current_app.config["ALLOWED_IMAGE_EXTENSIONS"]


# -------------------- CATEGORIES --------------------
@menu_bp.get("/categories")
def list_categories():
    user = optional_auth()
    include_inactive = request.args.get("include_inactive") == "true" and user and user.role == "ADMIN"
    query = Category.query
    if not include_inactive:
        query = query.filter_by(is_active=True)
    categories = query.order_by(Category.display_order.asc(), Category.name.asc()).all()
    return success_response([c.to_dict() for c in categories], "Categories retrieved")


@menu_bp.post("/categories")
@require_roles("ADMIN")
def create_category():
    data = request.get_json(silent=True) or {}
    missing = require_fields(data, ["name"])
    if missing:
        return error_response("Category name is required", 400)

    name = data["name"].strip()
    slug = slugify(data.get("slug") or name)
    if Category.query.filter((Category.name == name) | (Category.slug == slug)).first():
        return error_response("Category already exists", 409)

    cat = Category(
        name=name,
        slug=slug,
        description=data.get("description"),
        icon=data.get("icon", "utensils"),
        display_order=int(data.get("display_order", 0)),
        is_active=bool(data.get("is_active", True)),
    )
    db.session.add(cat)
    db.session.flush()
    log_audit(g.current_user, "CATEGORY_CREATED", "category", cat.id, {"name": cat.name})
    db.session.commit()
    return success_response(cat.to_dict(), "Category created", 201)


@menu_bp.put("/categories/<int:category_id>")
@require_roles("ADMIN")
def update_category(category_id: int):
    cat = Category.query.get(category_id)
    if not cat:
        return error_response("Category not found", 404)
    data = request.get_json(silent=True) or {}
    if data.get("name"):
        cat.name = data["name"].strip()
        cat.slug = slugify(cat.name)
    if "description" in data:
        cat.description = data["description"]
    if "icon" in data:
        cat.icon = data["icon"]
    if "display_order" in data:
        cat.display_order = int(data["display_order"])
    if "is_active" in data:
        cat.is_active = bool(data["is_active"])
    log_audit(g.current_user, "CATEGORY_UPDATED", "category", cat.id, {"name": cat.name})
    db.session.commit()
    return success_response(cat.to_dict(), "Category updated")


@menu_bp.delete("/categories/<int:category_id>")
@require_roles("ADMIN")
def delete_category(category_id: int):
    cat = Category.query.get(category_id)
    if not cat:
        return error_response("Category not found", 404)
    if cat.menu_items.count() > 0:
        cat.is_active = False
        log_audit(g.current_user, "CATEGORY_DEACTIVATED", "category", cat.id)
        db.session.commit()
        return success_response(cat.to_dict(), "Category has existing menu items and was deactivated")
    db.session.delete(cat)
    log_audit(g.current_user, "CATEGORY_DELETED", "category", category_id)
    db.session.commit()
    return success_response(None, "Category deleted")


# -------------------- MENU ITEMS --------------------
@menu_bp.get("/menu")
def list_menu():
    user = optional_auth()
    vendor_id = request.args.get("vendor_id", type=int)
    category_id = request.args.get("category_id", type=int)
    search = (request.args.get("search") or "").strip()
    is_veg = request.args.get("is_veg")
    include_unavailable = request.args.get("include_unavailable") == "true"

    query = MenuItem.query.join(Vendor, MenuItem.vendor_id == Vendor.id)

    is_admin = user and user.role == "ADMIN"
    is_own_vendor = (
        user
        and user.role == "VENDOR"
        and user.vendor_link
        and vendor_id
        and user.vendor_link.vendor_id == vendor_id
    )

    if not (is_admin or is_own_vendor):
        query = query.filter(Vendor.approval_status == "APPROVED")
        if not include_unavailable:
            query = query.filter(MenuItem.is_available.is_(True))

    if vendor_id:
        query = query.filter(MenuItem.vendor_id == vendor_id)
    if category_id:
        query = query.filter(MenuItem.category_id == category_id)
    if search:
        like_term = f"%{search}%"
        query = query.filter(
            (MenuItem.name.ilike(like_term))
            | (MenuItem.description.ilike(like_term))
            | (Vendor.name.ilike(like_term))
        )
    if is_veg in ("true", "1", "false", "0"):
        query = query.filter(MenuItem.is_veg.is_(is_veg in ("true", "1")))

    items = query.order_by(MenuItem.created_at.desc()).all()
    return success_response([item.to_dict() for item in items], "Menu items retrieved")


@menu_bp.get("/menu/<int:item_id>")
def get_menu_item(item_id: int):
    item = MenuItem.query.get(item_id)
    if not item:
        return error_response("Menu item not found", 404)
    return success_response(item.to_dict(), "Menu item retrieved")


@menu_bp.post("/menu")
@require_roles("VENDOR", "ADMIN")
def create_menu_item():
    user = g.current_user
    data = request.get_json(silent=True) or {}
    missing = require_fields(data, ["name", "price", "category_id"])
    if missing:
        return error_response(f"Missing required fields: {', '.join(missing)}", 400)

    if user.role == "VENDOR":
        if not user.vendor_link:
            return error_response("Vendor profile not linked to your account", 403)
        vendor = user.vendor_link.vendor
        if vendor.approval_status == "BLOCKED":
            return error_response("Your vendor account is blocked", 403)
        vendor_id = vendor.id
    else:
        vendor_id = data.get("vendor_id")
        if not vendor_id:
            return error_response("vendor_id is required for admin menu creation", 400)
        vendor = Vendor.query.get(vendor_id)
        if not vendor:
            return error_response("Vendor not found", 404)

    category = Category.query.get(data["category_id"])
    if not category:
        return error_response("Category not found", 404)

    price, err = parse_positive_float(data["price"], "price")
    if err:
        return error_response(err, 400)

    prep_time, prep_err = parse_positive_int(data.get("prep_time_mins", 12), "prep_time_mins")
    if prep_err:
        return error_response(prep_err, 400)

    item = MenuItem(
        vendor_id=vendor_id,
        category_id=category.id,
        name=data["name"].strip(),
        description=(data.get("description") or "").strip() or None,
        price=price,
        image_url=(data.get("image_url") or "").strip() or None,
        is_available=bool(data.get("is_available", True)),
        is_veg=bool(data.get("is_veg", True)),
        prep_time_mins=prep_time,
    )
    db.session.add(item)
    db.session.commit()
    return success_response(item.to_dict(), "Menu item created", 201)


@menu_bp.put("/menu/<int:item_id>")
@require_roles("VENDOR", "ADMIN")
def update_menu_item(item_id: int):
    user = g.current_user
    item = MenuItem.query.get(item_id)
    if not item:
        return error_response("Menu item not found", 404)

    if user.role == "VENDOR":
        if not user.vendor_link or user.vendor_link.vendor_id != item.vendor_id:
            return error_response("Forbidden: you can only modify your own menu items", 403)

    data = request.get_json(silent=True) or {}
    if "name" in data and data["name"]:
        item.name = data["name"].strip()
    if "description" in data:
        item.description = (data.get("description") or "").strip() or None
    if "price" in data:
        price, err = parse_positive_float(data["price"], "price")
        if err:
            return error_response(err, 400)
        item.price = price
    if "category_id" in data:
        cat = Category.query.get(data["category_id"])
        if not cat:
            return error_response("Category not found", 404)
        item.category_id = cat.id
    if "image_url" in data:
        item.image_url = (data.get("image_url") or "").strip() or None
    if "is_available" in data:
        item.is_available = bool(data["is_available"])
    if "is_veg" in data:
        item.is_veg = bool(data["is_veg"])
    if "prep_time_mins" in data:
        prep_time, prep_err = parse_positive_int(data["prep_time_mins"], "prep_time_mins")
        if prep_err:
            return error_response(prep_err, 400)
        item.prep_time_mins = prep_time

    db.session.commit()
    return success_response(item.to_dict(), "Menu item updated")


@menu_bp.delete("/menu/<int:item_id>")
@require_roles("VENDOR", "ADMIN")
def delete_menu_item(item_id: int):
    user = g.current_user
    item = MenuItem.query.get(item_id)
    if not item:
        return error_response("Menu item not found", 404)

    if user.role == "VENDOR":
        if not user.vendor_link or user.vendor_link.vendor_id != item.vendor_id:
            return error_response("Forbidden: you can only delete your own menu items", 403)

    db.session.delete(item)
    db.session.commit()
    return success_response(None, "Menu item deleted")


@menu_bp.post("/menu/upload-image")
@require_roles("VENDOR", "ADMIN")
def upload_menu_image():
    if "image" not in request.files:
        return error_response("No image file provided (expected field 'image')", 400)

    file = request.files["image"]
    if not file or not file.filename:
        return error_response("Empty filename", 400)

    if not _allowed_image(file.filename):
        return error_response("Unsupported file type. Allowed: png, jpg, jpeg, webp, gif", 400)

    ext = secure_filename(file.filename).rsplit(".", 1)[1].lower()
    unique_name = f"{uuid.uuid4().hex}.{ext}"
    upload_dir = current_app.config["UPLOAD_FOLDER"]
    os.makedirs(upload_dir, exist_ok=True)
    save_path = os.path.join(upload_dir, unique_name)
    file.save(save_path)

    return success_response(
        {"image_url": f"/api/uploads/menu/{unique_name}", "filename": unique_name},
        "Image uploaded",
        201,
    )


@menu_bp.get("/uploads/menu/<path:filename>")
def serve_menu_image(filename: str):
    return send_from_directory(current_app.config["UPLOAD_FOLDER"], filename)
