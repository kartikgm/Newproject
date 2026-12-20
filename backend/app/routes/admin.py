import uuid

from flask import Blueprint, g, request
from sqlalchemy import func
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.middleware.auth import require_admin
from app.models import (
    AccountStatus,
    AuditLog,
    Category,
    MenuItem,
    Order,
    Payment,
    PaymentMethod,
    PaymentStatus,
    PlatformSetting,
    Role,
    User,
    Vendor,
    VendorApprovalStatus,
    VendorOrder,
    VendorOrderStatus,
    VendorUser,
    utcnow,
)
from app.services.audit_service import create_notification, record_audit
from app.services.auth_service import AuthError
from app.services.otp_service import (
    OTPCooldownError,
    request_admin_email_change_otp,
    verify_admin_email_change,
)
from app.services.payment_service import PaymentError, mark_cash_payment_collected
from app.utils.responses import error_response, paginated_response, success_response
from app.validators.common import (
    ValidationError,
    parse_pagination_args,
    require_json_body,
    slugify,
    validate_email,
    validate_non_empty_string,
    validate_optional_phone,
    validate_optional_string,
    validate_password,
    validate_positive_int,
)

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


def _build_user_summary() -> dict:
    active_roles = tuple(Role.ALL)
    total_users = User.query.filter(User.role.in_(active_roles)).count()
    total_admins = User.query.filter_by(role=Role.ADMIN).count()
    total_vendor_users = User.query.filter_by(role=Role.VENDOR).count()
    total_customers = User.query.filter_by(role=Role.CUSTOMER).count()
    pending_vendors = Vendor.query.filter_by(approval_status=VendorApprovalStatus.PENDING).count()
    active_accounts = User.query.filter(
        User.role.in_(active_roles), User.status == AccountStatus.ACTIVE, User.is_active.is_(True)
    ).count()
    blocked_accounts = User.query.filter(
        User.role.in_(active_roles),
        (User.status == AccountStatus.BLOCKED) | ((User.is_active.is_(False)) & (User.status == AccountStatus.ACTIVE)),
    ).count()
    rejected_accounts = User.query.filter(
        User.role.in_(active_roles), User.status == AccountStatus.REJECTED
    ).count()
    return {
        "total_users": total_users,
        "total_admins": total_admins,
        "total_vendor_accounts": total_vendor_users,
        "total_customers": total_customers,
        "pending_vendors": pending_vendors,
        "active_accounts": active_accounts,
        "blocked_accounts": blocked_accounts,
        "rejected_accounts": rejected_accounts,
    }


def _serialize_admin_user(u: User) -> dict:
    data = u.to_safe_dict()
    vu = u.vendor_user
    if vu and vu.vendor:
        data["vendor_id"] = vu.vendor.id
        data["vendor_name"] = vu.vendor.stall_name
        data["vendor_approval_status"] = vu.vendor.approval_status
    return data


@admin_bp.get("/dashboard")
@require_admin
def admin_dashboard():
    user_summary = _build_user_summary()
    total_customers = user_summary["total_customers"]
    total_vendors = Vendor.query.count()
    pending_vendors = user_summary["pending_vendors"]
    approved_vendors = Vendor.query.filter_by(approval_status=VendorApprovalStatus.APPROVED).count()
    total_categories = Category.query.count()
    total_menu_items = MenuItem.query.filter_by(is_deleted=False).count()
    total_orders = Order.query.count()

    paid_revenue = (
        db.session.query(func.coalesce(func.sum(Payment.amount), 0))
        .filter(Payment.status == PaymentStatus.SUCCESS)
        .scalar()
    )
    pending_payments_amount = (
        db.session.query(func.coalesce(func.sum(Payment.amount), 0))
        .filter(Payment.status == PaymentStatus.PENDING)
        .scalar()
    )
    demo_total_transactions = Payment.query.count()
    demo_successful_payments = Payment.query.filter_by(status=PaymentStatus.SUCCESS).count()
    demo_failed_payments = Payment.query.filter_by(status=PaymentStatus.FAILED).count()
    demo_pending_payments = Payment.query.filter_by(status=PaymentStatus.PENDING).count()

    order_status_rows = (
        db.session.query(Order.overall_status, func.count(Order.id))
        .group_by(Order.overall_status)
        .all()
    )
    order_status_counts = {row[0]: int(row[1]) for row in order_status_rows}
    pending_orders = order_status_counts.get("PENDING", 0)
    completed_orders = order_status_counts.get("COMPLETED", 0)
    active_orders = sum(
        order_status_counts.get(k, 0)
        for k in ("PENDING", "CONFIRMED", "PREPARING", "PARTIALLY_READY", "READY_FOR_PICKUP")
    )

    recent_orders = (
        Order.query.options(joinedload(Order.customer), joinedload(Order.vendor_orders).joinedload(VendorOrder.vendor))
        .order_by(Order.created_at.desc())
        .limit(6)
        .all()
    )
    recent_audit = (
        AuditLog.query.options(joinedload(AuditLog.actor))
        .order_by(AuditLog.created_at.desc())
        .limit(8)
        .all()
    )

    return success_response(
        data={
            "stats": {
                "total_users": user_summary["total_users"],
                "total_admins": user_summary["total_admins"],
                "total_vendor_accounts": user_summary["total_vendor_accounts"],
                "active_accounts": user_summary["active_accounts"],
                "blocked_accounts": user_summary["blocked_accounts"],
                "rejected_accounts": user_summary["rejected_accounts"],
                "total_customers": total_customers,
                "total_vendors": total_vendors,
                "pending_vendors": pending_vendors,
                "approved_vendors": approved_vendors,
                "total_categories": total_categories,
                "total_menu_items": total_menu_items,
                "total_orders": total_orders,
                "pending_orders": pending_orders,
                "active_orders": active_orders,
                "completed_orders": completed_orders,
                "paid_revenue": float(paid_revenue or 0),
                "pending_payments_amount": float(pending_payments_amount or 0),
                "demo_total_transactions": demo_total_transactions,
                "demo_successful_payments": demo_successful_payments,
                "demo_failed_payments": demo_failed_payments,
                "demo_pending_payments": demo_pending_payments,
                "demo_total_amount": float(paid_revenue or 0),
            },
            "orders_by_status": order_status_counts,
            "recent_orders": [o.to_dict(include_details=False) for o in recent_orders],
            "recent_audit_logs": [a.to_dict() for a in recent_audit],
        }
    )


@admin_bp.get("/users/summary")
@require_admin
def get_users_summary():
    return success_response(data=_build_user_summary())


@admin_bp.get("/users")
@require_admin
def list_all_users():
    page, per_page = parse_pagination_args(request.args, default_per_page=25, max_per_page=100)
    search = (request.args.get("search") or "").strip()
    role_filter = (request.args.get("role") or "").strip().upper()
    status_filter = (request.args.get("status") or "").strip().lower()

    query = User.query.options(
        joinedload(User.vendor_user).joinedload(VendorUser.vendor),
    ).filter(User.role.in_(tuple(Role.ALL)))

    if search:
        like_term = f"%{search}%"
        query = query.filter((User.email.ilike(like_term)) | (User.full_name.ilike(like_term)))
    if role_filter:
        role_map = {"ADMIN": Role.ADMIN, "VENDOR": Role.VENDOR, "CUSTOMER": Role.CUSTOMER}
        mapped = role_map.get(role_filter)
        if mapped:
            query = query.filter(User.role == mapped)
        else:
            return error_response("Invalid role filter.", 400, "VALIDATION_ERROR")
    if status_filter:
        if status_filter not in AccountStatus.ALL:
            return error_response("Invalid status filter.", 400, "VALIDATION_ERROR")
        if status_filter == AccountStatus.ACTIVE:
            query = query.filter(User.status == AccountStatus.ACTIVE, User.is_active.is_(True))
        elif status_filter == AccountStatus.BLOCKED:
            query = query.filter(
                (User.status == AccountStatus.BLOCKED)
                | ((User.is_active.is_(False)) & (User.status == AccountStatus.ACTIVE))
            )
        else:
            query = query.filter(User.status == status_filter)

    pagination = query.order_by(User.created_at.desc()).paginate(page=page, per_page=per_page, error_out=False)
    return paginated_response(pagination.items, pagination, _serialize_admin_user)


@admin_bp.patch("/users/<int:user_id>/status")
@require_admin
def update_user_account_status(user_id: int):
    user = db.session.get(User, user_id)
    if user is None:
        return error_response("User not found.", 404, "USER_NOT_FOUND")
    if user.id == g.current_user.id:
        return error_response("You cannot deactivate or block your own administrator account.", 400, "CANNOT_MODIFY_SELF")

    data = request.get_json(silent=True) or {}
    if "status" in data:
        new_status = str(data.get("status") or "").strip().lower()
        if new_status not in AccountStatus.ALL:
            return error_response("Invalid account status. Use active, pending, blocked, or rejected.", 400, "VALIDATION_ERROR")
    elif "is_active" in data:
        new_status = AccountStatus.ACTIVE if bool(data["is_active"]) else AccountStatus.BLOCKED
    else:
        return error_response("Either status or is_active is required.", 400, "VALIDATION_ERROR")

    user.set_account_status(new_status)

    # Keep linked Vendor stall approval state in sync when managing vendor owners
    if user.role == Role.VENDOR and user.vendor_user and user.vendor_user.vendor:
        vendor = user.vendor_user.vendor
        if new_status == AccountStatus.ACTIVE:
            vendor.approval_status = VendorApprovalStatus.APPROVED
            vendor.is_open = True
            vendor.approved_by = g.current_user.id
            vendor.approved_at = utcnow()
            vendor.rejection_reason = None
        elif new_status == AccountStatus.REJECTED:
            vendor.approval_status = VendorApprovalStatus.REJECTED
            vendor.is_open = False
        elif new_status == AccountStatus.BLOCKED:
            vendor.approval_status = VendorApprovalStatus.SUSPENDED
            vendor.is_open = False
        elif new_status == AccountStatus.PENDING:
            vendor.approval_status = VendorApprovalStatus.PENDING
            vendor.is_open = False

    record_audit(
        action="ADMIN_USER_STATUS_CHANGED",
        resource_type="user",
        resource_id=user.id,
        actor_user_id=g.current_user.id,
        actor_role=Role.ADMIN,
        details={"target_role": user.role, "status": new_status, "is_active": user.is_active},
    )
    db.session.commit()
    return success_response(data=_serialize_admin_user(user), message=f"User status updated to {new_status}.")


@admin_bp.get("/customers")
@require_admin
def list_customers():
    page, per_page = parse_pagination_args(request.args, default_per_page=20, max_per_page=100)
    search = (request.args.get("search") or "").strip()
    query = User.query.filter_by(role=Role.CUSTOMER)
    if search:
        like_term = f"%{search}%"
        query = query.filter((User.email.ilike(like_term)) | (User.full_name.ilike(like_term)))
    pagination = query.order_by(User.created_at.desc()).paginate(page=page, per_page=per_page, error_out=False)
    return paginated_response(pagination.items, pagination, lambda u: u.to_safe_dict())


@admin_bp.patch("/customers/<int:user_id>/status")
@require_admin
def toggle_customer_status(user_id: int):
    user = User.query.filter_by(id=user_id, role=Role.CUSTOMER).first()
    if user is None:
        return error_response("Customer not found.", 404, "CUSTOMER_NOT_FOUND")
    data = request.get_json(silent=True) or {}
    if "is_active" not in data:
        return error_response("is_active boolean is required.", 400, "VALIDATION_ERROR")
    user.set_account_status(AccountStatus.ACTIVE if bool(data["is_active"]) else AccountStatus.BLOCKED)
    record_audit(
        action="ADMIN_CUSTOMER_STATUS_CHANGED",
        resource_type="user",
        resource_id=user.id,
        actor_user_id=g.current_user.id,
        actor_role=Role.ADMIN,
        details={"is_active": user.is_active},
    )
    db.session.commit()
    return success_response(data=user.to_safe_dict(), message="Customer status updated.")


@admin_bp.get("/vendors")
@require_admin
def list_all_vendors():
    page, per_page = parse_pagination_args(request.args, default_per_page=20, max_per_page=100)
    status_filter = (request.args.get("status") or "").strip().upper()
    query = Vendor.query
    if status_filter:
        query = query.filter(Vendor.approval_status == status_filter)
    pagination = query.order_by(Vendor.created_at.desc()).paginate(page=page, per_page=per_page, error_out=False)
    return paginated_response(pagination.items, pagination, lambda v: v.to_admin_dict())


@admin_bp.post("/vendors")
@require_admin
def admin_create_vendor():
    """Authorized admin creates and approves a vendor stall and its owner account."""
    try:
        data = require_json_body(request)
        owner_email = validate_email(data.get("email"))
        password = validate_password(data.get("password"))
        owner_name = validate_non_empty_string(data.get("full_name"), "full_name", max_len=150)
        owner_phone = validate_optional_phone(data.get("phone"))
        stall_name = validate_non_empty_string(data.get("stall_name"), "stall_name", max_len=150)
        cuisine_type = validate_optional_string(data.get("cuisine_type"), "cuisine_type", max_len=100)
        stall_number = validate_optional_string(data.get("stall_number"), "stall_number", max_len=30)
        description = validate_optional_string(data.get("description"), "description", max_len=1500)

        if User.query.filter_by(email=owner_email).first():
            return error_response("An account with this email already exists.", 409, "EMAIL_EXISTS")
        if Vendor.query.filter_by(stall_name=stall_name).first():
            return error_response("A vendor stall with this name already exists.", 409, "STALL_NAME_EXISTS")

        base_slug = slugify(stall_name)
        slug = base_slug
        counter = 1
        while Vendor.query.filter_by(slug=slug).first() is not None:
            counter += 1
            slug = f"{base_slug}-{counter}"

        user = User(
            email=owner_email,
            full_name=owner_name,
            phone=owner_phone,
            role=Role.VENDOR,
            status=AccountStatus.ACTIVE,
            is_active=True,
        )
        user.set_password(password)
        db.session.add(user)
        db.session.flush()

        vendor = Vendor(
            stall_name=stall_name,
            slug=slug,
            stall_number=stall_number,
            cuisine_type=cuisine_type,
            description=description,
            contact_email=owner_email,
            contact_phone=owner_phone,
            approval_status=VendorApprovalStatus.APPROVED,
            is_open=True,
            approved_by=g.current_user.id,
            approved_at=utcnow(),
        )
        db.session.add(vendor)
        db.session.flush()

        db.session.add(VendorUser(user_id=user.id, vendor_id=vendor.id, is_owner=True))
        record_audit(
            action="ADMIN_VENDOR_CREATED",
            resource_type="vendor",
            resource_id=vendor.id,
            actor_user_id=g.current_user.id,
            actor_role=Role.ADMIN,
            details={"stall_name": stall_name, "owner_email": owner_email},
        )
        db.session.commit()
        return success_response(
            data={"vendor": vendor.to_admin_dict(), "owner": user.to_safe_dict()},
            message="Vendor account created and approved.",
            status_code=201,
        )
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@admin_bp.post("/vendors/<int:vendor_id>/approve")
@require_admin
def approve_vendor(vendor_id: int):
    vendor = db.session.get(Vendor, vendor_id)
    if vendor is None:
        return error_response("Vendor not found.", 404, "VENDOR_NOT_FOUND")

    vendor.approval_status = VendorApprovalStatus.APPROVED
    vendor.is_open = True
    vendor.approved_by = g.current_user.id
    vendor.approved_at = utcnow()
    vendor.rejection_reason = None

    for link in vendor.vendor_users:
        if link.user:
            link.user.set_account_status(AccountStatus.ACTIVE)
            create_notification(
                user_id=link.user.id,
                title="Vendor Application Approved",
                message=f"Your stall '{vendor.stall_name}' has been approved. You may now log in to the Vendor Portal.",
                notification_type="VENDOR_APPROVAL",
            )

    record_audit(
        action="ADMIN_VENDOR_APPROVED",
        resource_type="vendor",
        resource_id=vendor.id,
        actor_user_id=g.current_user.id,
        actor_role=Role.ADMIN,
    )
    db.session.commit()
    return success_response(data=vendor.to_admin_dict(), message="Vendor approved and activated.")


@admin_bp.post("/vendors/<int:vendor_id>/reject")
@require_admin
def reject_vendor(vendor_id: int):
    vendor = db.session.get(Vendor, vendor_id)
    if vendor is None:
        return error_response("Vendor not found.", 404, "VENDOR_NOT_FOUND")

    data = request.get_json(silent=True) or {}
    reason = validate_optional_string(data.get("rejection_reason"), "rejection_reason", max_len=500)
    vendor.approval_status = VendorApprovalStatus.REJECTED
    vendor.is_open = False
    vendor.rejection_reason = reason or "Application did not meet food court onboarding requirements."

    for link in vendor.vendor_users:
        if link.user:
            link.user.set_account_status(AccountStatus.REJECTED)

    record_audit(
        action="ADMIN_VENDOR_REJECTED",
        resource_type="vendor",
        resource_id=vendor.id,
        actor_user_id=g.current_user.id,
        actor_role=Role.ADMIN,
        details={"reason": vendor.rejection_reason},
    )
    db.session.commit()
    return success_response(data=vendor.to_admin_dict(), message="Vendor application rejected.")


@admin_bp.patch("/vendors/<int:vendor_id>/status")
@require_admin
def update_vendor_status(vendor_id: int):
    vendor = db.session.get(Vendor, vendor_id)
    if vendor is None:
        return error_response("Vendor not found.", 404, "VENDOR_NOT_FOUND")
    data = request.get_json(silent=True) or {}
    new_status = str(data.get("approval_status", "")).upper()
    if new_status not in VendorApprovalStatus.ALL:
        return error_response("Invalid vendor status.", 400, "VALIDATION_ERROR")

    vendor.approval_status = new_status
    active = new_status == VendorApprovalStatus.APPROVED
    status_map = {
        VendorApprovalStatus.APPROVED: AccountStatus.ACTIVE,
        VendorApprovalStatus.PENDING: AccountStatus.PENDING,
        VendorApprovalStatus.REJECTED: AccountStatus.REJECTED,
        VendorApprovalStatus.SUSPENDED: AccountStatus.BLOCKED,
    }
    if not active:
        vendor.is_open = False
    else:
        vendor.is_open = True
    for link in vendor.vendor_users:
        if link.user:
            link.user.set_account_status(status_map[new_status])

    record_audit(
        action="ADMIN_VENDOR_STATUS_UPDATED",
        resource_type="vendor",
        resource_id=vendor.id,
        actor_user_id=g.current_user.id,
        actor_role=Role.ADMIN,
        details={"approval_status": new_status},
    )
    db.session.commit()
    return success_response(data=vendor.to_admin_dict(), message="Vendor status updated.")


@admin_bp.get("/categories")
@require_admin
def admin_list_categories():
    categories = Category.query.order_by(Category.display_order.asc(), Category.name.asc()).all()
    return success_response(data=[c.to_dict() for c in categories])


@admin_bp.post("/categories")
@require_admin
def create_category():
    try:
        data = require_json_body(request)
        name = validate_non_empty_string(data.get("name"), "name", max_len=100)
        description = validate_optional_string(data.get("description"), "description", max_len=500)
        display_order = int(data.get("display_order", 0))

        if Category.query.filter(func.lower(Category.name) == name.lower()).first():
            return error_response("Category with this name already exists.", 409, "CATEGORY_EXISTS")

        base_slug = slugify(name)
        slug = base_slug
        counter = 1
        while Category.query.filter_by(slug=slug).first() is not None:
            counter += 1
            slug = f"{base_slug}-{counter}"

        cat = Category(
            name=name,
            slug=slug,
            description=description,
            display_order=display_order,
            is_active=bool(data.get("is_active", True)),
            created_by=g.current_user.id,
        )
        db.session.add(cat)
        record_audit(
            action="ADMIN_CATEGORY_CREATED",
            resource_type="category",
            resource_id=name,
            actor_user_id=g.current_user.id,
            actor_role=Role.ADMIN,
        )
        db.session.commit()
        return success_response(data=cat.to_dict(), message="Category created.", status_code=201)
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@admin_bp.put("/categories/<int:cat_id>")
@require_admin
def update_category(cat_id: int):
    cat = db.session.get(Category, cat_id)
    if cat is None:
        return error_response("Category not found.", 404, "CATEGORY_NOT_FOUND")
    try:
        data = require_json_body(request)
        if "name" in data:
            new_name = validate_non_empty_string(data.get("name"), "name", max_len=100)
            dup = Category.query.filter(func.lower(Category.name) == new_name.lower(), Category.id != cat.id).first()
            if dup:
                return error_response("Another category already uses this name.", 409, "CATEGORY_EXISTS")
            cat.name = new_name
        if "description" in data:
            cat.description = validate_optional_string(data.get("description"), "description", max_len=500)
        if "display_order" in data:
            cat.display_order = int(data.get("display_order"))
        if "is_active" in data:
            cat.is_active = bool(data.get("is_active"))
        db.session.commit()
        return success_response(data=cat.to_dict(), message="Category updated.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@admin_bp.delete("/categories/<int:cat_id>")
@require_admin
def delete_category(cat_id: int):
    cat = db.session.get(Category, cat_id)
    if cat is None:
        return error_response("Category not found.", 404, "CATEGORY_NOT_FOUND")
    in_use = MenuItem.query.filter_by(category_id=cat.id, is_deleted=False).count()
    if in_use > 0:
        return error_response(
            "Cannot delete category that has active menu items. Deactivate it instead.",
            409,
            "CATEGORY_IN_USE",
        )
    db.session.delete(cat)
    db.session.commit()
    return success_response(message="Category deleted.")


@admin_bp.get("/menu-items")
@require_admin
def admin_list_menu_items():
    page, per_page = parse_pagination_args(request.args, default_per_page=20, max_per_page=100)
    vendor_id = request.args.get("vendor_id", type=int)
    query = MenuItem.query.options(joinedload(MenuItem.vendor), joinedload(MenuItem.category)).filter_by(
        is_deleted=False
    )
    if vendor_id:
        query = query.filter_by(vendor_id=vendor_id)
    pagination = query.order_by(MenuItem.created_at.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return paginated_response(pagination.items, pagination, lambda m: m.to_dict())


@admin_bp.patch("/menu-items/<int:item_id>/availability")
@require_admin
def admin_toggle_menu_item(item_id: int):
    item = MenuItem.query.filter_by(id=item_id, is_deleted=False).first()
    if item is None:
        return error_response("Menu item not found.", 404, "MENU_ITEM_NOT_FOUND")
    data = request.get_json(silent=True) or {}
    item.is_available = bool(data.get("is_available", not item.is_available))
    record_audit(
        action="ADMIN_MENU_ITEM_AVAILABILITY",
        resource_type="menu_item",
        resource_id=item.id,
        actor_user_id=g.current_user.id,
        actor_role=Role.ADMIN,
        details={"is_available": item.is_available},
    )
    db.session.commit()
    return success_response(data=item.to_dict(), message="Menu item availability updated.")


@admin_bp.get("/orders")
@require_admin
def admin_list_orders():
    page, per_page = parse_pagination_args(request.args, default_per_page=20, max_per_page=100)
    status_filter = (request.args.get("status") or "").strip().upper()
    query = Order.query.options(
        joinedload(Order.customer),
        joinedload(Order.vendor_orders).joinedload(VendorOrder.vendor),
        joinedload(Order.vendor_orders).joinedload(VendorOrder.items),
        joinedload(Order.payments),
        joinedload(Order.status_history),
    )
    if status_filter:
        query = query.filter(Order.overall_status == status_filter)
    pagination = query.order_by(Order.created_at.desc()).paginate(page=page, per_page=per_page, error_out=False)
    return paginated_response(pagination.items, pagination, lambda o: o.to_dict(include_details=True))


@admin_bp.get("/orders/<int:order_id>")
@require_admin
def admin_order_detail(order_id: int):
    order = (
        Order.query.options(
            joinedload(Order.customer),
            joinedload(Order.vendor_orders).joinedload(VendorOrder.vendor),
            joinedload(Order.vendor_orders).joinedload(VendorOrder.items),
            joinedload(Order.payments),
            joinedload(Order.status_history),
        )
        .filter_by(id=order_id)
        .first()
    )
    if order is None:
        return error_response("Order not found.", 404, "ORDER_NOT_FOUND")
    return success_response(data=order.to_dict(include_details=True))


@admin_bp.get("/payments")
@require_admin
def admin_list_payments():
    page, per_page = parse_pagination_args(request.args, default_per_page=20, max_per_page=100)
    status_filter = (request.args.get("status") or "").strip().upper()
    query = Payment.query.options(
        joinedload(Payment.order),
        joinedload(Payment.vendor_order).joinedload(VendorOrder.vendor),
        joinedload(Payment.customer),
    )
    if status_filter:
        query = query.filter(Payment.status == status_filter)
    pagination = query.order_by(Payment.created_at.desc()).paginate(page=page, per_page=per_page, error_out=False)
    return paginated_response(pagination.items, pagination, lambda p: p.to_dict())


@admin_bp.post("/payments/<int:payment_id>/collect")
@require_admin
def admin_collect_cash_payment(payment_id: int):
    payment = db.session.get(Payment, payment_id)
    if payment is None:
        return error_response("Payment record not found.", 404, "PAYMENT_NOT_FOUND")
    if payment.payment_method != PaymentMethod.CASH_ON_PICKUP:
        return error_response("Only cash-on-pickup payments can be manually settled.", 400, "INVALID_METHOD")
    try:
        mark_cash_payment_collected(payment, note="Settled at food court cash desk by Admin.")
        record_audit(
            action="ADMIN_PAYMENT_COLLECTED",
            resource_type="payment",
            resource_id=payment.id,
            actor_user_id=g.current_user.id,
            actor_role=Role.ADMIN,
        )
        db.session.commit()
        return success_response(data=payment.to_dict(), message="Cash payment settled.")
    except PaymentError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@admin_bp.get("/reports/sales")
@require_admin
def admin_sales_report():
    vendor_rows = (
        db.session.query(
            Vendor.id,
            Vendor.stall_name,
            func.count(VendorOrder.id).label("order_count"),
            func.coalesce(func.sum(VendorOrder.subtotal), 0).label("gross_amount"),
        )
        .outerjoin(
            VendorOrder,
            (VendorOrder.vendor_id == Vendor.id)
            & (VendorOrder.status.notin_([VendorOrderStatus.REJECTED, VendorOrderStatus.CANCELLED])),
        )
        .group_by(Vendor.id, Vendor.stall_name)
        .order_by(func.coalesce(func.sum(VendorOrder.subtotal), 0).desc())
        .all()
    )

    payment_rows = (
        db.session.query(Payment.payment_method, Payment.status, func.count(Payment.id), func.coalesce(func.sum(Payment.amount), 0))
        .group_by(Payment.payment_method, Payment.status)
        .all()
    )

    return success_response(
        data={
            "vendor_sales": [
                {
                    "vendor_id": r[0],
                    "stall_name": r[1],
                    "order_count": int(r[2] or 0),
                    "gross_amount": float(r[3] or 0),
                }
                for r in vendor_rows
            ],
            "payment_breakdown": [
                {
                    "payment_method": r[0],
                    "status": r[1],
                    "count": int(r[2] or 0),
                    "amount": float(r[3] or 0),
                }
                for r in payment_rows
            ],
        }
    )


@admin_bp.get("/audit-logs")
@require_admin
def admin_list_audit_logs():
    page, per_page = parse_pagination_args(request.args, default_per_page=30, max_per_page=100)
    action_filter = (request.args.get("action") or "").strip()
    query = AuditLog.query.options(joinedload(AuditLog.actor))
    if action_filter:
        query = query.filter(AuditLog.action.ilike(f"%{action_filter}%"))
    pagination = query.order_by(AuditLog.created_at.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )
    return paginated_response(pagination.items, pagination, lambda a: a.to_dict())


@admin_bp.get("/settings")
@require_admin
def admin_get_settings():
    settings = PlatformSetting.query.order_by(PlatformSetting.setting_key.asc()).all()
    return success_response(data=[s.to_dict() for s in settings])


@admin_bp.put("/settings")
@require_admin
def admin_upsert_setting():
    try:
        data = require_json_body(request)
        key = validate_non_empty_string(data.get("setting_key"), "setting_key", max_len=100)
        value = validate_non_empty_string(str(data.get("setting_value", "")), "setting_value", max_len=1000)
        description = validate_optional_string(data.get("description"), "description", max_len=300)

        setting = PlatformSetting.query.filter_by(setting_key=key).first()
        if setting is None:
            setting = PlatformSetting(
                setting_key=key,
                setting_value=value,
                description=description,
                updated_by=g.current_user.id,
            )
            db.session.add(setting)
        else:
            setting.setting_value = value
            if description is not None:
                setting.description = description
            setting.updated_by = g.current_user.id

        record_audit(
            action="ADMIN_SETTING_UPDATED",
            resource_type="platform_setting",
            resource_id=key,
            actor_user_id=g.current_user.id,
            actor_role=Role.ADMIN,
        )
        db.session.commit()
        return success_response(data=setting.to_dict(), message="Platform setting saved.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@admin_bp.get("/profile")
@require_admin
def admin_get_profile():
    return success_response(data=g.current_user.to_safe_dict())


@admin_bp.put("/profile")
@require_admin
def admin_update_profile():
    try:
        data = require_json_body(request)
        user = g.current_user
        if "full_name" in data:
            user.full_name = validate_non_empty_string(data.get("full_name"), "full_name", max_len=150)
        if "phone" in data:
            user.phone = validate_optional_phone(data.get("phone"))
        record_audit(
            action="ADMIN_PROFILE_UPDATED",
            resource_type="user",
            resource_id=user.id,
            actor_user_id=user.id,
            actor_role=Role.ADMIN,
            details={"full_name": user.full_name},
            commit=False,
        )
        db.session.commit()
        return success_response(data=user.to_safe_dict(), message="Admin profile updated successfully.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})


@admin_bp.post("/profile/email/otp/request")
@require_admin
def admin_request_email_change_otp():
    try:
        data = require_json_body(request)
        new_email = validate_email(data.get("new_email"))
        result = request_admin_email_change_otp(g.current_user, new_email)
        return success_response(data=result, message=result["message"])
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except OTPCooldownError as exc:
        resp, status = error_response(
            exc.message,
            exc.status_code,
            exc.code,
            {"retry_after_seconds": exc.retry_after_seconds},
        )
        resp.headers["Retry-After"] = str(exc.retry_after_seconds)
        return resp, status
    except AuthError as exc:
        return error_response(exc.message, exc.status_code, exc.code)


@admin_bp.post("/profile/email/otp/verify")
@require_admin
def admin_verify_email_change_otp():
    try:
        data = require_json_body(request)
        new_email = validate_email(data.get("new_email"))
        otp_code = data.get("otp")
        if not isinstance(otp_code, str) or not otp_code.strip():
            raise ValidationError("6-digit verification code is required.", "otp")
        result = verify_admin_email_change(g.current_user, new_email, otp_code)
        return success_response(data=result, message=result["message"])
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
    except AuthError as exc:
        db.session.rollback()
        return error_response(exc.message, exc.status_code, exc.code)


@admin_bp.put("/profile/password")
@require_admin
def admin_change_password():
    try:
        data = require_json_body(request)
        current_password = data.get("current_password")
        if not isinstance(current_password, str) or not current_password:
            raise ValidationError("Current password is required.", "current_password")
        new_password = validate_password(data.get("new_password"))
        confirm_password = data.get("confirm_password")
        if confirm_password is not None and confirm_password != new_password:
            raise ValidationError("New password and confirm password do not match.", "confirm_password")

        user = g.current_user
        if not user.check_password(current_password):
            record_audit(
                action="ADMIN_PASSWORD_CHANGE_FAILED",
                resource_type="user",
                resource_id=user.id,
                actor_user_id=user.id,
                actor_role=Role.ADMIN,
                details={"reason": "invalid_current_password"},
                commit=True,
            )
            return error_response("Current password is incorrect.", 401, "INVALID_CURRENT_PASSWORD")

        if user.check_password(new_password):
            return error_response(
                "New password must be different from your current password.",
                400,
                "PASSWORD_UNCHANGED",
            )

        user.set_password(new_password)
        record_audit(
            action="ADMIN_PASSWORD_CHANGED",
            resource_type="user",
            resource_id=user.id,
            actor_user_id=user.id,
            actor_role=Role.ADMIN,
            commit=False,
        )
        db.session.commit()
        return success_response(message="Administrator password updated successfully.")
    except ValidationError as exc:
        return error_response(exc.message, 400, "VALIDATION_ERROR", {"field": exc.field})
