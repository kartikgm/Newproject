from flask import Blueprint, g, request
from app.extensions import db
from app.middleware.auth import require_roles
from app.models.order import Order, Payment
from app.models.system import AuditLog
from app.models.user import User
from app.models.vendor import KitchenStaff, Vendor, VendorUser
from app.services.audit_service import create_notification, log_audit
from app.services.report_service import get_admin_reports
from app.utils.responses import error_response, success_response
from app.utils.validators import require_fields, validate_email

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.get("/dashboard")
@require_roles("ADMIN")
def admin_dashboard():
    total_customers = User.query.filter_by(role="CUSTOMER").count()
    total_vendors = Vendor.query.count()
    pending_vendors = Vendor.query.filter_by(approval_status="PENDING").count()
    approved_vendors = Vendor.query.filter_by(approval_status="APPROVED").count()
    total_kitchen_staff = KitchenStaff.query.count()
    all_orders = Order.query.order_by(Order.created_at.desc()).all()
    total_revenue = round(
        sum(float(o.grand_total) for o in all_orders if o.overall_status not in ("CANCELLED", "REJECTED")),
        2,
    )
    reports = get_admin_reports(days=30)

    return success_response(
        {
            "kpis": {
                "total_customers": total_customers,
                "total_vendors": total_vendors,
                "approved_vendors": approved_vendors,
                "pending_vendors": pending_vendors,
                "total_kitchen_staff": total_kitchen_staff,
                "total_orders": len(all_orders),
                "total_revenue": total_revenue,
            },
            "recent_orders": [o.to_dict(include_children=True) for o in all_orders[:8]],
            "daily_stats": reports["daily_stats"],
            "monthly_stats": reports["monthly_stats"],
            "vendor_sales": reports["vendor_sales"],
            "payment_breakdown": reports["payment_breakdown"],
        },
        "Admin dashboard retrieved",
    )


@admin_bp.get("/users")
@require_roles("ADMIN")
def list_users():
    role_filter = (request.args.get("role") or "").strip().upper()
    query = User.query
    if role_filter:
        query = query.filter_by(role=role_filter)
    users = query.order_by(User.created_at.desc()).all()
    return success_response([u.to_dict() for u in users], "Users retrieved")


@admin_bp.put("/users/<int:user_id>/status")
@require_roles("ADMIN")
def toggle_user_status(user_id: int):
    user = User.query.get(user_id)
    if not user:
        return error_response("User not found", 404)
    if user.id == g.current_user.id:
        return error_response("Cannot deactivate your own admin account", 400)
    data = request.get_json(silent=True) or {}
    if "is_active" not in data:
        return error_response("is_active is required", 400)
    user.is_active = bool(data["is_active"])
    if not user.is_active:
        user.token_version += 1
    log_audit(
        g.current_user,
        "USER_STATUS_CHANGED",
        "user",
        user.id,
        {"is_active": user.is_active},
    )
    db.session.commit()
    return success_response(user.to_dict(), "User status updated")


@admin_bp.get("/vendors")
@require_roles("ADMIN")
def list_admin_vendors():
    status = (request.args.get("approval_status") or "").strip().upper()
    query = Vendor.query
    if status:
        query = query.filter_by(approval_status=status)
    vendors = query.order_by(Vendor.created_at.desc()).all()
    payload = []
    for v in vendors:
        item = v.to_dict(include_stats=True)
        owner_link = VendorUser.query.filter_by(vendor_id=v.id).first()
        item["owner"] = owner_link.user.to_dict() if owner_link and owner_link.user else None
        payload.append(item)
    return success_response(payload, "Vendors retrieved")


@admin_bp.put("/vendors/<int:vendor_id>/approve")
@require_roles("ADMIN")
def approve_vendor(vendor_id: int):
    vendor = Vendor.query.get(vendor_id)
    if not vendor:
        return error_response("Vendor not found", 404)

    data = request.get_json(silent=True) or {}
    decision = (data.get("approval_status") or "APPROVED").strip().upper()
    if decision not in ("APPROVED", "REJECTED", "BLOCKED", "PENDING"):
        return error_response("Invalid approval_status", 400)

    prev = vendor.approval_status
    vendor.approval_status = decision
    log_audit(
        g.current_user,
        f"VENDOR_{decision}",
        "vendor",
        vendor.id,
        {"from": prev, "to": decision, "reason": data.get("reason")},
    )

    for vu in vendor.vendor_users:
        create_notification(
            user_id=vu.user_id,
            title=f"Vendor Status: {decision}",
            message=f"Your stall '{vendor.name}' status was updated from {prev} to {decision}.",
            notif_type="VENDOR_APPROVAL",
        )

    db.session.commit()
    return success_response(vendor.to_dict(), f"Vendor status updated to {decision}")


@admin_bp.put("/vendors/<int:vendor_id>/block")
@require_roles("ADMIN")
def block_vendor(vendor_id: int):
    vendor = Vendor.query.get(vendor_id)
    if not vendor:
        return error_response("Vendor not found", 404)
    data = request.get_json(silent=True) or {}
    block = bool(data.get("block", True))
    prev = vendor.approval_status
    vendor.approval_status = "BLOCKED" if block else "APPROVED"
    log_audit(
        g.current_user,
        "VENDOR_BLOCKED" if block else "VENDOR_UNBLOCKED",
        "vendor",
        vendor.id,
        {"from": prev, "to": vendor.approval_status, "reason": data.get("reason")},
    )
    db.session.commit()
    return success_response(
        vendor.to_dict(),
        "Vendor blocked" if block else "Vendor unblocked and approved",
    )


@admin_bp.get("/kitchen-staff")
@require_roles("ADMIN")
def list_kitchen_staff():
    staff = KitchenStaff.query.order_by(KitchenStaff.id.desc()).all()
    return success_response([s.to_dict() for s in staff], "Kitchen staff retrieved")


@admin_bp.post("/kitchen-staff")
@require_roles("ADMIN")
def create_kitchen_staff():
    data = request.get_json(silent=True) or {}
    missing = require_fields(data, ["email", "password", "full_name"])
    if missing:
        return error_response(f"Missing required fields: {', '.join(missing)}", 400)

    email = data["email"].strip().lower()
    if not validate_email(email):
        return error_response("Invalid email format", 400)
    if User.query.filter_by(email=email).first():
        return error_response("Email already exists", 409)

    vendor_id = data.get("vendor_id")
    if vendor_id is not None and vendor_id != "":
        vendor = Vendor.query.get(vendor_id)
        if not vendor:
            return error_response("Vendor not found", 404)
        vendor_id = vendor.id
    else:
        vendor_id = None

    user = User(
        email=email,
        full_name=data["full_name"].strip(),
        phone=(data.get("phone") or "").strip() or None,
        role="KITCHEN_STAFF",
        is_active=True,
    )
    user.set_password(data["password"])
    db.session.add(user)
    db.session.flush()

    staff = KitchenStaff(
        user_id=user.id,
        vendor_id=vendor_id,
        station_name=(data.get("station_name") or "Main Prep Line").strip(),
        shift=(data.get("shift") or "DAY").strip(),
        is_available=bool(data.get("is_available", True)),
    )
    db.session.add(staff)
    db.session.flush()
    log_audit(
        g.current_user,
        "KITCHEN_STAFF_CREATED",
        "kitchen_staff",
        staff.id,
        {"email": email, "vendor_id": vendor_id},
    )
    db.session.commit()
    return success_response(staff.to_dict(), "Kitchen staff created", 201)


@admin_bp.put("/kitchen-staff/<int:staff_id>")
@require_roles("ADMIN")
def update_kitchen_staff(staff_id: int):
    staff = KitchenStaff.query.get(staff_id)
    if not staff:
        return error_response("Kitchen staff record not found", 404)
    data = request.get_json(silent=True) or {}
    if "vendor_id" in data:
        if data["vendor_id"] is None or data["vendor_id"] == "":
            staff.vendor_id = None
        else:
            if not Vendor.query.get(data["vendor_id"]):
                return error_response("Vendor not found", 404)
            staff.vendor_id = int(data["vendor_id"])
    if "station_name" in data and data["station_name"]:
        staff.station_name = data["station_name"].strip()
    if "shift" in data and data["shift"]:
        staff.shift = data["shift"].strip()
    if "is_available" in data:
        staff.is_available = bool(data["is_available"])
    log_audit(g.current_user, "KITCHEN_STAFF_UPDATED", "kitchen_staff", staff.id, data)
    db.session.commit()
    return success_response(staff.to_dict(), "Kitchen staff updated")


@admin_bp.get("/orders")
@require_roles("ADMIN")
def monitor_orders():
    status_filter = (request.args.get("status") or "").strip().upper()
    query = Order.query
    if status_filter:
        query = query.filter_by(overall_status=status_filter)
    orders = query.order_by(Order.created_at.desc()).all()
    return success_response([o.to_dict(include_children=True) for o in orders], "All orders retrieved")


@admin_bp.get("/payments")
@require_roles("ADMIN")
def monitor_payments():
    status_filter = (request.args.get("status") or "").strip().upper()
    query = Payment.query
    if status_filter:
        query = query.filter_by(status=status_filter)
    payments = query.order_by(Payment.created_at.desc()).all()
    return success_response([p.to_dict() for p in payments], "Payments retrieved")


@admin_bp.get("/reports")
@require_roles("ADMIN")
def admin_reports():
    days = request.args.get("days", default=30, type=int)
    days = max(1, min(days, 365))
    return success_response(get_admin_reports(days=days), "Admin report generated")


@admin_bp.get("/audit-logs")
@require_roles("ADMIN")
def get_audit_logs():
    limit = min(request.args.get("limit", default=100, type=int), 500)
    logs = AuditLog.query.order_by(AuditLog.created_at.desc()).limit(limit).all()
    return success_response([l.to_dict() for l in logs], "Audit logs retrieved")
