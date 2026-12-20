from flask import Blueprint, g, request
from app.middleware.auth import require_roles
from app.models.menu import MenuItem
from app.models.order import VendorOrder
from app.services.report_service import get_vendor_sales_report
from app.utils.responses import error_response, success_response

vendor_dash_bp = Blueprint("vendor_dashboard", __name__, url_prefix="/api/vendor")


def _get_vendor_id_or_error():
    user = g.current_user
    if not user.vendor_link:
        return None, error_response("Vendor profile not linked to your account", 403)
    return user.vendor_link.vendor_id, None


@vendor_dash_bp.get("/dashboard")
@require_roles("VENDOR")
def vendor_dashboard():
    vendor_id, err = _get_vendor_id_or_error()
    if err:
        return err

    vendor = g.current_user.vendor_link.vendor
    all_orders = VendorOrder.query.filter_by(vendor_id=vendor_id).order_by(VendorOrder.created_at.desc()).all()
    pending_count = sum(1 for o in all_orders if o.status in ("PENDING", "CONFIRMED"))
    active_count = sum(1 for o in all_orders if o.status in ("ACCEPTED", "PREPARING", "READY"))
    completed_count = sum(1 for o in all_orders if o.status == "COMPLETED")
    total_revenue = round(
        sum(float(o.subtotal_amount) for o in all_orders if o.status not in ("CANCELLED", "REJECTED")),
        2,
    )
    menu_count = MenuItem.query.filter_by(vendor_id=vendor_id).count()
    available_count = MenuItem.query.filter_by(vendor_id=vendor_id, is_available=True).count()
    report = get_vendor_sales_report(vendor_id, days=14)

    return success_response(
        {
            "vendor": vendor.to_dict(),
            "kpis": {
                "total_orders": len(all_orders),
                "pending_orders": pending_count,
                "active_orders": active_count,
                "completed_orders": completed_count,
                "total_revenue": total_revenue,
                "menu_items_total": menu_count,
                "menu_items_available": available_count,
            },
            "recent_orders": [o.to_dict() for o in all_orders[:8]],
            "sales_chart": report["daily_sales"],
            "top_items": report["top_items"],
        },
        "Vendor dashboard retrieved",
    )


@vendor_dash_bp.get("/orders")
@require_roles("VENDOR")
def vendor_orders():
    vendor_id, err = _get_vendor_id_or_error()
    if err:
        return err

    status_filter = (request.args.get("status") or "").strip().upper()
    query = VendorOrder.query.filter_by(vendor_id=vendor_id)
    if status_filter:
        statuses = [s.strip() for s in status_filter.split(",") if s.strip()]
        query = query.filter(VendorOrder.status.in_(statuses))

    orders = query.order_by(VendorOrder.created_at.desc()).all()
    return success_response([o.to_dict() for o in orders], "Vendor orders retrieved")


@vendor_dash_bp.get("/menu")
@require_roles("VENDOR")
def vendor_menu():
    vendor_id, err = _get_vendor_id_or_error()
    if err:
        return err
    items = MenuItem.query.filter_by(vendor_id=vendor_id).order_by(MenuItem.created_at.desc()).all()
    return success_response([i.to_dict() for i in items], "Vendor menu retrieved")


@vendor_dash_bp.get("/reports")
@require_roles("VENDOR")
def vendor_reports():
    vendor_id, err = _get_vendor_id_or_error()
    if err:
        return err
    days = request.args.get("days", default=30, type=int)
    days = max(1, min(days, 365))
    report = get_vendor_sales_report(vendor_id, days=days)
    return success_response(report, "Vendor sales report generated")
