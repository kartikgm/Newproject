from collections import defaultdict
from datetime import datetime, timedelta, timezone
from sqlalchemy import func
from app.extensions import db
from app.models.order import Order, OrderItem, Payment, VendorOrder
from app.models.vendor import Vendor


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_vendor_sales_report(vendor_id: int, days: int = 30) -> dict:
    since = _utcnow() - timedelta(days=days)
    vendor_orders = VendorOrder.query.filter(
        VendorOrder.vendor_id == vendor_id,
        VendorOrder.created_at >= since,
        VendorOrder.status.notin_(["CANCELLED", "REJECTED"]),
    ).all()

    daily_map = defaultdict(lambda: {"date": "", "orders": 0, "revenue": 0.0})
    monthly_map = defaultdict(lambda: {"month": "", "orders": 0, "revenue": 0.0})
    total_revenue = 0.0
    completed_count = 0

    for vo in vendor_orders:
        rev = float(vo.subtotal_amount)
        total_revenue += rev
        if vo.status == "COMPLETED":
            completed_count += 1
        d_key = vo.created_at.strftime("%Y-%m-%d")
        m_key = vo.created_at.strftime("%Y-%m")
        daily_map[d_key]["date"] = d_key
        daily_map[d_key]["orders"] += 1
        daily_map[d_key]["revenue"] = round(daily_map[d_key]["revenue"] + rev, 2)

        monthly_map[m_key]["month"] = m_key
        monthly_map[m_key]["orders"] += 1
        monthly_map[m_key]["revenue"] = round(monthly_map[m_key]["revenue"] + rev, 2)

    top_items_rows = (
        db.session.query(
            OrderItem.item_name_snapshot,
            func.sum(OrderItem.quantity).label("qty_sold"),
            func.sum(OrderItem.line_total).label("revenue"),
        )
        .join(VendorOrder, OrderItem.vendor_order_id == VendorOrder.id)
        .filter(
            VendorOrder.vendor_id == vendor_id,
            VendorOrder.status.notin_(["CANCELLED", "REJECTED"]),
        )
        .group_by(OrderItem.item_name_snapshot)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(8)
        .all()
    )

    return {
        "total_orders": len(vendor_orders),
        "completed_orders": completed_count,
        "total_revenue": round(total_revenue, 2),
        "daily_sales": sorted(daily_map.values(), key=lambda x: x["date"]),
        "monthly_sales": sorted(monthly_map.values(), key=lambda x: x["month"]),
        "top_items": [
            {
                "item_name": r.item_name_snapshot,
                "quantity_sold": int(r.qty_sold or 0),
                "revenue": round(float(r.revenue or 0), 2),
            }
            for r in top_items_rows
        ],
    }


def get_admin_reports(days: int = 30) -> dict:
    since = _utcnow() - timedelta(days=days)
    orders = Order.query.filter(
        Order.created_at >= since,
        Order.overall_status.notin_(["CANCELLED", "REJECTED"]),
    ).all()

    daily_map = defaultdict(lambda: {"date": "", "orders": 0, "revenue": 0.0})
    monthly_map = defaultdict(lambda: {"month": "", "orders": 0, "revenue": 0.0})

    for o in orders:
        rev = float(o.grand_total)
        d_key = o.created_at.strftime("%Y-%m-%d")
        m_key = o.created_at.strftime("%Y-%m")
        daily_map[d_key]["date"] = d_key
        daily_map[d_key]["orders"] += 1
        daily_map[d_key]["revenue"] = round(daily_map[d_key]["revenue"] + rev, 2)

        monthly_map[m_key]["month"] = m_key
        monthly_map[m_key]["orders"] += 1
        monthly_map[m_key]["revenue"] = round(monthly_map[m_key]["revenue"] + rev, 2)

    vendor_rows = (
        db.session.query(
            Vendor.id,
            Vendor.name,
            Vendor.stall_number,
            func.count(VendorOrder.id).label("order_count"),
            func.coalesce(func.sum(VendorOrder.subtotal_amount), 0).label("revenue"),
        )
        .outerjoin(
            VendorOrder,
            (VendorOrder.vendor_id == Vendor.id)
            & (VendorOrder.status.notin_(["CANCELLED", "REJECTED"])),
        )
        .group_by(Vendor.id, Vendor.name, Vendor.stall_number)
        .order_by(func.coalesce(func.sum(VendorOrder.subtotal_amount), 0).desc())
        .all()
    )

    payment_breakdown = (
        db.session.query(
            Payment.status,
            func.count(Payment.id).label("count"),
            func.coalesce(func.sum(Payment.amount), 0).label("amount"),
        )
        .group_by(Payment.status)
        .all()
    )

    return {
        "total_orders": len(orders),
        "total_revenue": round(sum(float(o.grand_total) for o in orders), 2),
        "daily_stats": sorted(daily_map.values(), key=lambda x: x["date"]),
        "monthly_stats": sorted(monthly_map.values(), key=lambda x: x["month"]),
        "vendor_sales": [
            {
                "vendor_id": r.id,
                "vendor_name": r.name,
                "stall_number": r.stall_number,
                "order_count": int(r.order_count or 0),
                "revenue": round(float(r.revenue or 0), 2),
            }
            for r in vendor_rows
        ],
        "payment_breakdown": [
            {
                "status": r.status,
                "count": int(r.count or 0),
                "amount": round(float(r.amount or 0), 2),
            }
            for r in payment_breakdown
        ],
    }
