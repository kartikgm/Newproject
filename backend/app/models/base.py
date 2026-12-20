from datetime import datetime, timezone

from app.extensions import db


def utcnow():
    """Return naive UTC datetime for consistent MySQL 8 and SQLite storage."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class TimestampMixin:
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)
