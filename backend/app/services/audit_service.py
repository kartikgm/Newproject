from flask import request

from app.extensions import db
from app.models import AuditLog, Notification


def record_audit(
    action: str,
    resource_type: str,
    resource_id: str | int | None = None,
    actor_user_id: int | None = None,
    actor_role: str | None = None,
    details: dict | None = None,
    commit: bool = False,
) -> AuditLog:
    ip_address = None
    user_agent = None
    if request:
        forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        ip_address = forwarded or request.remote_addr
        user_agent = (request.headers.get("User-Agent") or "")[:300]

    entry = AuditLog(
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        details=details,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.session.add(entry)
    if commit:
        db.session.commit()
    return entry


def create_notification(
    user_id: int,
    title: str,
    message: str,
    notification_type: str = "ORDER_UPDATE",
    related_order_id: int | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        title=title[:150],
        message=message[:500],
        notification_type=notification_type,
        related_order_id=related_order_id,
    )
    db.session.add(notif)
    return notif
