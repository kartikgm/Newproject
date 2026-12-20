import logging
import os

import click
from flask import Flask, request
from werkzeug.exceptions import HTTPException

from app.extensions import cors, db, migrate
from app.models import AccountStatus, Role, User
from app.routes.admin import admin_bp
from app.routes.auth import auth_bp
from app.routes.catalog import catalog_bp
from app.routes.customer import customer_bp
from app.routes.health import health_bp
from app.routes.notifications import notifications_bp
from app.routes.vendor import vendor_bp
from app.utils.responses import error_response
from app.validators.common import ValidationError, validate_email, validate_non_empty_string, validate_password
from config.settings import config_by_name


def create_app(config_name: str | None = None) -> Flask:
    env_name = config_name or os.getenv("FLASK_ENV", "development")
    app = Flask(__name__)
    app.config.from_object(config_by_name.get(env_name, config_by_name["development"]))
    app.config["FLASK_ENV"] = env_name

    # Logging
    logging.basicConfig(
        level=logging.INFO if not app.debug else logging.DEBUG,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    # Extensions
    db.init_app(app)
    migrate.init_app(app, db)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=False,
        allow_headers=["Content-Type", "Authorization", "Idempotency-Key"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )

    # Blueprints
    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(catalog_bp)
    app.register_blueprint(customer_bp)
    app.register_blueprint(vendor_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(notifications_bp)

    @app.after_request
    def apply_security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if request.path.startswith("/api/auth"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException):
        return error_response(exc.description or "Request error.", exc.code or 400)

    @app.errorhandler(Exception)
    def handle_unexpected_exception(exc: Exception):
        app.logger.exception("Unhandled server exception: %s", exc)
        return error_response("An unexpected internal error occurred.", 500, "INTERNAL_SERVER_ERROR")

    @app.cli.command("create-admin")
    @click.option("--email", envvar="ADMIN_EMAIL", prompt=True, help="Admin email address")
    @click.option("--full-name", envvar="ADMIN_NAME", prompt="Full Name", help="Admin full name")
    @click.option(
        "--password",
        envvar="ADMIN_PASSWORD",
        prompt=True,
        hide_input=True,
        confirmation_prompt=True,
        help="Strong admin password (min 8 chars, upper, lower, digit)",
    )
    def create_admin_command(email: str, full_name: str, password: str):
        """Secure one-time CLI command to provision an Admin account (no default passwords)."""
        try:
            clean_email = validate_email(email)
            clean_name = validate_non_empty_string(full_name, "full_name", max_len=150)
            clean_password = validate_password(password)
        except ValidationError as exc:
            raise click.ClickException(exc.message)

        if User.query.filter_by(email=clean_email).first():
            raise click.ClickException(f"User with email '{clean_email}' already exists.")

        admin = User(
            email=clean_email,
            full_name=clean_name,
            role=Role.ADMIN,
            status=AccountStatus.ACTIVE,
            is_active=True,
        )
        admin.set_password(clean_password)
        db.session.add(admin)
        db.session.commit()
        click.echo(f"Admin account created successfully for {clean_email} (id={admin.id}).")

    return app
