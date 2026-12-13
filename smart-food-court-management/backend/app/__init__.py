import os
from flask import Flask
from flask_cors import CORS
from sqlalchemy import text
from werkzeug.exceptions import HTTPException

from app.extensions import db, migrate
from app.routes import ALL_BLUEPRINTS
from app.utils.responses import error_response, success_response
from config import get_config


def create_app(config_name: str | None = None) -> Flask:
    flask_app = Flask(__name__)
    cfg = get_config(config_name)
    flask_app.config.from_object(cfg)

    os.makedirs(flask_app.config["UPLOAD_FOLDER"], exist_ok=True)
    os.makedirs(os.path.join(flask_app.root_path, "..", "instance"), exist_ok=True)

    db.init_app(flask_app)
    migrate.init_app(flask_app, db)

    # Import models so Flask-Migrate discovers all 16 tables
    with flask_app.app_context():
        from app import models as _models  # noqa: F401

    CORS(
        flask_app,
        resources={r"/api/*": {"origins": flask_app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )

    for bp in ALL_BLUEPRINTS:
        flask_app.register_blueprint(bp)

    @flask_app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    @flask_app.get("/api/health")
    def health_check():
        db_ok = True
        try:
            db.session.execute(text("SELECT 1"))
        except Exception:
            db_ok = False
        status = 200 if db_ok else 503
        return success_response(
            {"status": "healthy" if db_ok else "degraded", "database": "connected" if db_ok else "error"},
            "Service health check",
            status,
        )

    @flask_app.errorhandler(HTTPException)
    def handle_http_error(err: HTTPException):
        return error_response(err.description or err.name, err.code or 500)

    @flask_app.errorhandler(Exception)
    def handle_unexpected_error(err: Exception):
        flask_app.logger.exception("Unhandled error: %s", err)
        return error_response("Internal server error", 500)

    return flask_app
