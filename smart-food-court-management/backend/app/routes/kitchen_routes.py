from flask import Blueprint, g, request
from app.extensions import db
from app.middleware.auth import require_roles
from app.models.order import OrderStatusHistory, VendorOrder
from app.services.order_service import OrderServiceError, transition_vendor_order_status
from app.utils.responses import error_response, success_response

kitchen_bp = Blueprint("kitchen", __name__, url_prefix="/api/kitchen")


@kitchen_bp.get("/orders")
@require_roles("KITCHEN_STAFF")
def kitchen_orders():
    staff = g.current_user.kitchen_profile
    if not staff:
        return error_response("Kitchen staff profile not found", 403)

    status_filter = (request.args.get("status") or "").strip().upper()
    view = (request.args.get("view") or "active").strip().lower()

    query = VendorOrder.query
    if staff.vendor_id is not None:
        query = query.filter(VendorOrder.vendor_id == staff.vendor_id)

    if status_filter:
        statuses = [s.strip() for s in status_filter.split(",") if s.strip()]
        query = query.filter(VendorOrder.status.in_(statuses))
    elif view == "completed":
        query = query.filter(VendorOrder.status == "COMPLETED")
    else:
        query = query.filter(
            VendorOrder.status.in_(["CONFIRMED", "ACCEPTED", "PREPARING", "READY"])
        )

    orders = query.order_by(VendorOrder.created_at.asc()).all()
    return success_response(
        {
            "staff": staff.to_dict(),
            "orders": [o.to_dict() for o in orders],
        },
        "Kitchen orders retrieved",
    )


@kitchen_bp.put("/orders/<int:vendor_order_id>/claim")
@require_roles("KITCHEN_STAFF")
def claim_kitchen_order(vendor_order_id: int):
    staff = g.current_user.kitchen_profile
    if not staff:
        return error_response("Kitchen staff profile not found", 403)

    vo = VendorOrder.query.get(vendor_order_id)
    if not vo:
        return error_response("Vendor order not found", 404)

    if staff.vendor_id is not None and staff.vendor_id != vo.vendor_id:
        return error_response("Forbidden: order belongs to another vendor kitchen", 403)

    if vo.status not in ("CONFIRMED", "ACCEPTED", "PREPARING"):
        return error_response(f"Cannot claim order in status {vo.status}", 400)

    vo.assigned_kitchen_staff_id = staff.id
    if vo.status == "CONFIRMED":
        vo.status = "ACCEPTED"
        db.session.add(
            OrderStatusHistory(
                vendor_order_id=vo.id,
                from_status="CONFIRMED",
                to_status="ACCEPTED",
                changed_by_user_id=g.current_user.id,
                changed_by_role="KITCHEN_STAFF",
                note=f"Claimed by {g.current_user.full_name} ({staff.station_name})",
            )
        )
    db.session.commit()
    return success_response(vo.to_dict(), "Preparation task claimed")


@kitchen_bp.put("/orders/<int:vendor_order_id>/status")
@require_roles("KITCHEN_STAFF")
def update_kitchen_order_status(vendor_order_id: int):
    vo = VendorOrder.query.get(vendor_order_id)
    if not vo:
        return error_response("Vendor order not found", 404)

    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip().upper()
    if not new_status:
        return error_response("status is required", 400)

    try:
        updated = transition_vendor_order_status(
            vo, new_status, g.current_user, note=data.get("note")
        )
    except OrderServiceError as exc:
        return error_response(exc.message, exc.status_code)

    return success_response(updated.to_dict(), f"Kitchen status updated to {updated.status}")
