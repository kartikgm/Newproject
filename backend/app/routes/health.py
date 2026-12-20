import os
import time

from flask import Blueprint, current_app, send_from_directory
from sqlalchemy import text

from app.extensions import db
from app.utils.responses import error_response, success_response

health_bp = Blueprint("health", __name__, url_prefix="/api")


@health_bp.get("/health")
def health_check():
    start = time.monotonic()
    try:
        db.session.execute(text("SELECT 1"))
        latency_ms = round((time.monotonic() - start) * 1000, 2)
        return success_response(
            data={
                "status": "healthy",
                "database": "connected",
                "db_latency_ms": latency_ms,
                "environment": current_app.config.get("FLASK_ENV", "production"),
            }
        )
    except Exception as exc:
        current_app.logger.error("Health check database failure: %s", exc)
        return error_response(
            "Service unhealthy: database connection failed.",
            status_code=503,
            code="DB_UNHEALTHY",
        )


@health_bp.get("/media/<path:object_key>")
def serve_local_media(object_key):
    if current_app.config.get("STORAGE_BACKEND", "local") != "local":
        return error_response("Direct local media serving is disabled.", 404, "NOT_FOUND")

    base_dir = os.path.abspath(current_app.config.get("LOCAL_UPLOAD_DIR", "uploads"))
    requested_path = os.path.abspath(os.path.join(base_dir, object_key))
    if not requested_path.startswith(base_dir + os.sep) or not os.path.isfile(requested_path):
        return error_response("Media file not found.", 404, "MEDIA_NOT_FOUND")

    directory = os.path.dirname(requested_path)
    filename = os.path.basename(requested_path)
    return send_from_directory(directory, filename, conditional=True)
