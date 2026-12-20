from flask import Blueprint, g, request
from sqlalchemy import func
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.middleware.auth import require_vendor
from app.models import (
    Category,
    MenuItem,
    Order,
    OrderItem,
    Payment,
    PaymentMethod,
    PaymentStatus,
    Role,
    VendorOrder,
    VendorOrderStatus,
)
from app.services.audit_service import record_audit
from app.services.order_service import OrderError, transition_vendor_order_status
from app.services.payment_service import PaymentError, mark_cash_payment_collected
from app.services.storage_service import StorageError, delete_stored_image, upload_vendor_image
from app.utils.responses import error_response, paginated_response, success_response
from app.validators.common import (
    ValidationError,
    parse_pagination_args,
    require_json_body,
    validate_non_empty_string,
    validate_optional_phone,
    validate_optional_string,
    validate_positive_decimal,
    validate_positive_int,
)

vendor_bp = Blueprint("vendor", __name__, url_prefix="/api/vendor")


@vendor_bp.get("/dashboard")
@require_vendor
def vendor_dashboard():
    vid = g.current_vendor.id
    status_rows = (
        db.session.query(VendorOrder.status, func.count(VendorOrder.id))
        .filter(VendorOrder.vendor_id == vid)
        .group_by(VendorOrder.status)
        .all()
    )
    counts = {status: count for status, count in status_rows}

    revenue = (
        db.session.query(func.coalesce(func.sum(VendorOrder.subtotal), 0))
        .filter(
            VendorOrder.vendor_id == vid,
            VendorOrder.status.in_(
                [VendorOrderStatus.ACCEPTED, VendorOrderStatus.PREPARING, VendorOrderStatus.READY, VendorOrderStatus.COMPLETED]
            ),
        )
        .scalar()
    )

    menu_count = MenuItem.query.filter_by(vendor_id=vid, is_deleted=False).count()
    available_menu_count = MenuItem.query.filter_by(
        vendor_id=vid, is_deleted=False, is_available=True
    ).count()

    recent_orders = (
        VendorOrder.query.options(
            joinedload(VendorOrder.order).joinedload(Order.customer),
            joinedload(VendorOrder.items),
        )
        .filter_by(vendor_id=vid)
        .order_by(VendorOrder.created_at.desc())
        .limit(8)
        .all()
    )

    return success_response(
        data={
            "vendor": g.current_vendor.to_admin_dict(),
            "stats": {
                "pending_orders": counts.get(VendorOrderStatus.PENDING, 0),
                "accepted_orders": counts.get(VendorOrderStatus.ACCEPTED, 0),
                "preparing_orders": counts.get(VendorOrderStatus.PREPARING, 0),
                "ready_orders": counts.get(VendorOrderStatus.READY, 0),
                "completed_orders": counts.get(VendorOrderStatus.COMPLETED, 0),
                "rejected_orders": counts.get(VendorOrderStatus.REJECTED, 0),
                "total_orders": sum(counts.values()),
                "total_revenue": float(revenue or 0),
                "menu_items_total": menu_count,
                "menu_items_available": available_menu_count,
            },
            "recent_orders": [vo.to_dict(include_items=True) for vo in recent_orders],
        }
    )


@vendor_bp.get("/profile")
@require_vendor
def get_vendor_profile():
    return success_response(
        data={"vendor": g.current_vendor.to_admin_dict(), "owner": g.current_user.to_safe_dict()}
    )


@vendor_bp.put("/profile")
@require_vendor
def update_vendor_profile():
    try:
        data = require_json_body(request)
        vendor = g.current_vendor
        if "cuisine_type" in data:
            vendor.cuisine_type = validate_optional_string(data.get("cuisine_type"), "cuisine_type", max_len=100)
        if "description" in data:
            vendor.description = validate_optional_string(data.get("description"), "description", max_len=1500)
        if "contact_phone" in data:
            vendor.contact_phone = validate_optional_phone(data.get("contact_phone"))
        if "stall_number" in data:
            vendor.stall_number = validate_optional_string(data.get("stall_number"), "stall_number", max_len=30)
        if "is_open" in data:
            vendor.is_open = bool(data.get("is_open"))

        record_audit(
            action="VENDOR_PROFILE_UPDATED",
            resource_type="vendor",
            resource_id=vendor.id,
            actor_user_id=g.current_user.id,
            actor_role=Role.VENDOR,
        )
        db.session.commit()
        return success_response(data=vendor.to_admin_dict(), message="Vendor stall profile updated.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@vendor_bp.post("/profile/logo")
@require_vendor
def upload_vendor_logo():
    file_storage = request.files.get("image")
    try:
        key, url = upload_vendor_image(file_storage, g.current_vendor.id, subfolder="logo")
    except StorageError as exc:
        return error_response(exc.message, exc.status_code, "UPLOAD_ERROR")

    old_key = g.current_vendor.logo_key
    g.current_vendor.logo_key = key
    g.current_vendor.logo_url = url
    db.session.commit()
    delete_stored_image(old_key)
    return success_response(data=g.current_vendor.to_admin_dict(), message="Vendor logo uploaded.")


@vendor_bp.get("/menu")
@require_vendor
def list_vendor_menu():
    page, per_page = parse_pagination_args(request.args, default_per_page=20, max_per_page=100)
    search = (request.args.get("search") or "").strip()
    query = MenuItem.query.options(joinedload(MenuItem.category), joinedload(MenuItem.vendor)).filter_by(
        vendor_id=g.current_vendor.id, is_deleted=False
    )
    if search:
        query = query.filter(MenuItem.name.ilike(f"%{search}%"))
    pagination = query.order_by(MenuItem.created_at.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return paginated_response(pagination.items, pagination, lambda m: m.to_dict())


@vendor_bp.post("/menu")
@require_vendor
def create_menu_item():
    try:
        data = require_json_body(request)
        name = validate_non_empty_string(data.get("name"), "name", max_len=150)
        main_ingredients = validate_optional_string(data.get("main_ingredients"), "main_ingredients", max_len=200)
        description = validate_optional_string(data.get("description"), "description", max_len=1500)
        price = validate_positive_decimal(data.get("price"), "price")
        category_id = validate_positive_int(data.get("category_id"), "category_id", max_val=10_000_000)
        prep_mins = validate_positive_int(data.get("preparation_time_mins", 15), "preparation_time_mins", max_val=180)

        category = Category.query.filter_by(id=category_id, is_active=True).first()
        if category is None:
            return error_response("Selected category does not exist or is inactive.", 404, "CATEGORY_NOT_FOUND")

        item = MenuItem(
            vendor_id=g.current_vendor.id,
            category_id=category.id,
            name=name,
            main_ingredients=main_ingredients,
            description=description,
            price=price,
            preparation_time_mins=prep_mins,
            is_available=bool(data.get("is_available", True)),
            is_vegetarian=bool(data.get("is_vegetarian", False)),
        )
        db.session.add(item)
        db.session.flush()
        record_audit(
            action="VENDOR_MENU_ITEM_CREATED",
            resource_type="menu_item",
            resource_id=item.id,
            actor_user_id=g.current_user.id,
            actor_role=Role.VENDOR,
            details={"name": name, "price": str(price)},
        )
        db.session.commit()
        return success_response(data=item.to_dict(), message="Menu item created.", status_code=201)
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@vendor_bp.put("/menu/<int:item_id>")
@require_vendor
def update_menu_item(item_id: int):
    item = MenuItem.query.filter_by(
        id=item_id, vendor_id=g.current_vendor.id, is_deleted=False
    ).first()
    if item is None:
        return error_response("Menu item not found for this vendor.", 404, "MENU_ITEM_NOT_FOUND")

    try:
        data = require_json_body(request)
        if "name" in data:
            item.name = validate_non_empty_string(data.get("name"), "name", max_len=150)
        if "main_ingredients" in data:
            item.main_ingredients = validate_optional_string(
                data.get("main_ingredients"), "main_ingredients", max_len=200
            )
        if "description" in data:
            item.description = validate_optional_string(data.get("description"), "description", max_len=1500)
        if "price" in data:
            item.price = validate_positive_decimal(data.get("price"), "price")
        if "category_id" in data:
            cat_id = validate_positive_int(data.get("category_id"), "category_id", max_val=10_000_000)
            cat = Category.query.filter_by(id=cat_id, is_active=True).first()
            if cat is None:
                return error_response("Selected category is invalid or inactive.", 404, "CATEGORY_NOT_FOUND")
            item.category_id = cat.id
        if "preparation_time_mins" in data:
            item.preparation_time_mins = validate_positive_int(
                data.get("preparation_time_mins"), "preparation_time_mins", max_val=180
            )
        if "is_available" in data:
            item.is_available = bool(data.get("is_available"))
        if "is_vegetarian" in data:
            item.is_vegetarian = bool(data.get("is_vegetarian"))

        record_audit(
            action="VENDOR_MENU_ITEM_UPDATED",
            resource_type="menu_item",
            resource_id=item.id,
            actor_user_id=g.current_user.id,
            actor_role=Role.VENDOR,
        )
        db.session.commit()
        return success_response(data=item.to_dict(), message="Menu item updated.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@vendor_bp.patch("/menu/<int:item_id>/availability")
@require_vendor
def toggle_menu_item_availability(item_id: int):
    item = MenuItem.query.filter_by(
        id=item_id, vendor_id=g.current_vendor.id, is_deleted=False
    ).first()
    if item is None:
        return error_response("Menu item not found for this vendor.", 404, "MENU_ITEM_NOT_FOUND")
    data = request.get_json(silent=True) or {}
    item.is_available = bool(data.get("is_available", not item.is_available))
    db.session.commit()
    return success_response(data=item.to_dict(), message="Availability updated.")


@vendor_bp.delete("/menu/<int:item_id>")
@require_vendor
def delete_menu_item(item_id: int):
    item = MenuItem.query.filter_by(
        id=item_id, vendor_id=g.current_vendor.id, is_deleted=False
    ).first()
    if item is None:
        return error_response("Menu item not found for this vendor.", 404, "MENU_ITEM_NOT_FOUND")

    old_key = item.image_key
    item.is_deleted = True
    item.is_available = False
    item.image_key = None
    item.image_url = None
    record_audit(
        action="VENDOR_MENU_ITEM_DELETED",
        resource_type="menu_item",
        resource_id=item.id,
        actor_user_id=g.current_user.id,
        actor_role=Role.VENDOR,
    )
    db.session.commit()
    delete_stored_image(old_key)
    return success_response(message="Menu item deleted.")


@vendor_bp.post("/menu/<int:item_id>/image")
@require_vendor
def upload_menu_item_image(item_id: int):
    item = MenuItem.query.filter_by(
        id=item_id, vendor_id=g.current_vendor.id, is_deleted=False
    ).first()
    if item is None:
        return error_response("Menu item not found for this vendor.", 404, "MENU_ITEM_NOT_FOUND")

    file_storage = request.files.get("image")
    try:
        key, url = upload_vendor_image(file_storage, g.current_vendor.id, subfolder="menu")
    except StorageError as exc:
        return error_response(exc.message, exc.status_code, "UPLOAD_ERROR")

    old_key = item.image_key
    item.image_key = key
    item.image_url = url
    db.session.commit()
    delete_stored_image(old_key)
    return success_response(data=item.to_dict(), message="Food image uploaded.")


@vendor_bp.delete("/menu/<int:item_id>/image")
@require_vendor
def delete_menu_item_image(item_id: int):
    item = MenuItem.query.filter_by(
        id=item_id, vendor_id=g.current_vendor.id, is_deleted=False
    ).first()
    if item is None:
        return error_response("Menu item not found for this vendor.", 404, "MENU_ITEM_NOT_FOUND")
    old_key = item.image_key
    item.image_key = None
    item.image_url = None
    db.session.commit()
    delete_stored_image(old_key)
    return success_response(data=item.to_dict(), message="Food image removed.")


@vendor_bp.get("/orders")
@require_vendor
def list_vendor_orders():
    page, per_page = parse_pagination_args(request.args, default_per_page=15, max_per_page=50)
    status_filter = (request.args.get("status") or "").strip().upper()

    query = VendorOrder.query.options(
        joinedload(VendorOrder.order).joinedload(Order.customer),
        joinedload(VendorOrder.order).joinedload(Order.payments),
        joinedload(VendorOrder.items),
    ).filter_by(vendor_id=g.current_vendor.id)

    if status_filter:
        query = query.filter(VendorOrder.status == status_filter)

    pagination = query.order_by(VendorOrder.created_at.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return paginated_response(pagination.items, pagination, lambda vo: vo.to_dict(include_items=True))


@vendor_bp.get("/orders/<int:vo_id>")
@require_vendor
def get_vendor_order_detail(vo_id: int):
    vo = (
        VendorOrder.query.options(
            joinedload(VendorOrder.order).joinedload(Order.customer),
            joinedload(VendorOrder.items),
        )
        .filter_by(id=vo_id, vendor_id=g.current_vendor.id)
        .first()
    )
    if vo is None:
        return error_response("Vendor order not found.", 404, "ORDER_NOT_FOUND")
    return success_response(data=vo.to_dict(include_items=True))


@vendor_bp.patch("/orders/<int:vo_id>/status")
@require_vendor
def update_vendor_order_status(vo_id: int):
    vo = VendorOrder.query.filter_by(id=vo_id, vendor_id=g.current_vendor.id).first()
    if vo is None:
        return error_response("Vendor order not found.", 404, "ORDER_NOT_FOUND")

    try:
        data = require_json_body(request)
        new_status = str(data.get("status", "")).upper()
        rejection_reason = validate_optional_string(data.get("rejection_reason"), "rejection_reason", max_len=300)
        notes = validate_optional_string(data.get("notes"), "notes", max_len=300)

        updated = transition_vendor_order_status(
            vendor_order=vo,
            new_status=new_status,
            actor_user_id=g.current_user.id,
            actor_role=Role.VENDOR,
            notes=notes,
            rejection_reason=rejection_reason,
        )
        return success_response(data=updated.to_dict(include_items=True), message=f"Order updated to {new_status}.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except OrderError as exc:
        db.session.rollback()
        return error_response(exc.message, exc.status_code, exc.code)


@vendor_bp.post("/orders/<int:vo_id>/collect-cash")
@require_vendor
def vendor_collect_cash_payment(vo_id: int):
    vo = VendorOrder.query.filter_by(id=vo_id, vendor_id=g.current_vendor.id).first()
    if vo is None:
        return error_response("Vendor order not found.", 404, "ORDER_NOT_FOUND")

    payment = Payment.query.filter_by(
        order_id=vo.order_id, payment_method=PaymentMethod.CASH_ON_PICKUP
    ).first()
    if payment is None:
        return error_response("No cash-on-pickup payment found for this order.", 404, "PAYMENT_NOT_FOUND")

    # Multi-vendor cash orders are settled when all non-cancelled sub-orders are ready/completed or via Admin
    if len(vo.order.vendor_orders) > 1:
        return error_response(
            "Multi-vendor cash payments must be settled through food court Admin cash desk.",
            409,
            "MULTI_VENDOR_CASH_ADMIN_ONLY",
        )

    try:
        mark_cash_payment_collected(payment, note=f"Collected by vendor {g.current_vendor.stall_name}.")
        record_audit(
            action="VENDOR_CASH_COLLECTED",
            resource_type="payment",
            resource_id=payment.id,
            actor_user_id=g.current_user.id,
            actor_role=Role.VENDOR,
        )
        db.session.commit()
        return success_response(data=payment.to_dict(), message="Cash payment recorded as paid.")
    except PaymentError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@vendor_bp.get("/reports/sales")
@require_vendor
def vendor_sales_report():
    vid = g.current_vendor.id
    completed_revenue = (
        db.session.query(func.coalesce(func.sum(VendorOrder.subtotal), 0))
        .filter(VendorOrder.vendor_id == vid, VendorOrder.status == VendorOrderStatus.COMPLETED)
        .scalar()
    )
    active_pipeline_value = (
        db.session.query(func.coalesce(func.sum(VendorOrder.subtotal), 0))
        .filter(
            VendorOrder.vendor_id == vid,
            VendorOrder.status.in_(
                [VendorOrderStatus.PENDING, VendorOrderStatus.ACCEPTED, VendorOrderStatus.PREPARING, VendorOrderStatus.READY]
            ),
        )
        .scalar()
    )

    top_items_rows = (
        db.session.query(
            OrderItem.item_name_snapshot,
            func.sum(OrderItem.quantity).label("units_sold"),
            func.sum(OrderItem.line_total).label("revenue"),
        )
        .join(VendorOrder, OrderItem.vendor_order_id == VendorOrder.id)
        .filter(
            VendorOrder.vendor_id == vid,
            VendorOrder.status.notin_([VendorOrderStatus.REJECTED, VendorOrderStatus.CANCELLED]),
        )
        .group_by(OrderItem.item_name_snapshot)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(10)
        .all()
    )

    status_breakdown_rows = (
        db.session.query(VendorOrder.status, func.count(VendorOrder.id), func.coalesce(func.sum(VendorOrder.subtotal), 0))
        .filter(VendorOrder.vendor_id == vid)
        .group_by(VendorOrder.status)
        .all()
    )

    return success_response(
        data={
            "completed_revenue": float(completed_revenue or 0),
            "active_pipeline_value": float(active_pipeline_value or 0),
            "top_items": [
                {
                    "item_name": row[0],
                    "units_sold": int(row[1] or 0),
                    "revenue": float(row[2] or 0),
                }
                for row in top_items_rows
            ],
            "status_breakdown": [
                {
                    "status": row[0],
                    "order_count": int(row[1] or 0),
                    "amount": float(row[2] or 0),
                }
                for row in status_breakdown_rows
            ],
        }
    )
