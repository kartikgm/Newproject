from flask import Blueprint, g
from app.extensions import db
from app.middleware.auth import login_required
from app.models.system import Notification
from app.utils.responses import error_response, success_response

notification_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@notification_bp.get("")
@login_required
def list_notifications():
    items = (
        Notification.query.filter_by(user_id=g.current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    unread_count = Notification.query.filter_by(user_id=g.current_user.id, is_read=False).count()
    return success_response(
        {"items": [n.to_dict() for n in items], "unread_count": unread_count},
        "Notifications retrieved",
    )


@notification_bp.put("/<int:notif_id>/read")
@login_required
def mark_read(notif_id: int):
    notif = Notification.query.filter_by(id=notif_id, user_id=g.current_user.id).first()
    if not notif:
        return error_response("Notification not found", 404)
    notif.is_read = True
    db.session.commit()
    return success_response(notif.to_dict(), "Notification marked as read")


@notification_bp.put("/read-all")
@login_required
def mark_all_read():
    Notification.query.filter_by(user_id=g.current_user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    return success_response(None, "All notifications marked as read")
