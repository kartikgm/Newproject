from app.routes.admin_routes import admin_bp
from app.routes.auth_routes import auth_bp
from app.routes.cart_routes import cart_bp
from app.routes.kitchen_routes import kitchen_bp
from app.routes.menu_routes import menu_bp
from app.routes.notification_routes import notification_bp
from app.routes.order_routes import order_bp
from app.routes.vendor_dashboard_routes import vendor_dash_bp
from app.routes.vendor_routes import vendor_bp

ALL_BLUEPRINTS = [
    auth_bp,
    vendor_bp,
    menu_bp,
    cart_bp,
    order_bp,
    vendor_dash_bp,
    kitchen_bp,
    admin_bp,
    notification_bp,
]
