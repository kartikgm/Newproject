from flask import Blueprint, g, request

from app.extensions import db
from app.middleware.auth import require_auth
from app.models import Notification
from app.utils.responses import error_response, paginated_response, success_response
from app.validators.common import parse_pagination_args

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@notifications_bp.get("")
@require_auth()
def list_notifications():
    page, per_page = parse_pagination_args(request.args, default_per_page=20, max_per_page=50)
    pagination = (
        Notification.query.filter_by(user_id=g.current_user.id)
        .order_by(Notification.created_at.desc())
        .paginate(page=page, per_page=per_page, error_out=False)
    )
    unread_count = Notification.query.filter_by(user_id=g.current_user.id, is_read=False).count()
    return success_response(
        data={
            "items": [n.to_dict() for n in pagination.items],
            "unread_count": unread_count,
        },
        meta={
            "page": pagination.page,
            "per_page": pagination.per_page,
            "total": pagination.total,
            "pages": pagination.pages,
        },
    )


@notifications_bp.patch("/<int:notif_id>/read")
@require_auth()
def mark_notification_read(notif_id: int):
    notif = Notification.query.filter_by(id=notif_id, user_id=g.current_user.id).first()
    if notif is None:
        return error_response("Notification not found.", 404, "NOTIFICATION_NOT_FOUND")
    notif.is_read = True
    db.session.commit()
    return success_response(data=notif.to_dict())


@notifications_bp.post("/read-all")
@require_auth()
def mark_all_read():
    Notification.query.filter_by(user_id=g.current_user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    return success_response(message="All notifications marked as read.")
