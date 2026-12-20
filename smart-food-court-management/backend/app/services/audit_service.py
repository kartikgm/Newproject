import json
from flask import request
from app.extensions import db
from app.models.system import AuditLog, Notification


def log_audit(
    actor_user,
    action: str,
    target_type: str,
    target_id: str | int | None = None,
    details: dict | None = None,
):
    ip_addr = None
    try:
        ip_addr = request.headers.get("X-Forwarded-For", request.remote_addr)
    except RuntimeError:
        ip_addr = None

    entry = AuditLog(
        actor_user_id=actor_user.id if actor_user else None,
        actor_role=actor_user.role if actor_user else "SYSTEM",
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        details_json=json.dumps(details) if details is not None else None,
        ip_address=ip_addr,
    )
    db.session.add(entry)
    return entry


def create_notification(
    user_id: int,
    title: str,
    message: str,
    notif_type: str = "ORDER_UPDATE",
    related_order_id: int | None = None,
):
    notif = Notification(
        user_id=user_id,
        title=title,
        message=message,
        type=notif_type,
        related_order_id=related_order_id,
    )
    db.session.add(notif)
    return notif
