import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import {
  IconArrowRight,
  IconCart,
  IconCheckCircle,
  IconClock,
  IconReceipt,
  IconSearch,
  IconWallet,
} from "../../components/Icons";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import { catalogService } from "../../services/catalogService";
import { customerService } from "../../services/customerService";
import { extractErrorMessage, formatCurrency, formatDateTime, resolveMediaUrl } from "../../utils/format";

export default function CustomerDashboardPage() {
  const [data, setData] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = React.useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const [dashRes, menuRes] = await Promise.all([
        customerService.getDashboard(),
        catalogService.getMenuItems({ per_page: 12 }).catch(() => ({ data: [] })),
      ]);
      setData(dashRes);
      setMenuItems(menuRes?.data || []);
      setError("");
    } catch (err) {
      if (!silent) setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard({ silent: true });
    const timer = setInterval(() => loadDashboard({ silent: true }), 10000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  if (loading) return <LoadingSpinner label="Loading customer dashboard..." />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  const stats = data?.stats || {};
  const recentOrders = data?.recent_orders || [];
  const vegDishes = menuItems.filter((i) => i.is_vegetarian).slice(0, 3);
  const nonVegDishes = menuItems.filter((i) => !i.is_vegetarian).slice(0, 3);

  const renderQuickFoodRow = (title, isVeg, dishes) => {
    if (dishes.length === 0) return null;
    return (
      <div className="mb-4">
        <div className="d-flex align-items-center justify-content-between mb-2">
          <div className="d-flex align-items-center gap-2">
            <span className={`sfc-diet-dot ${isVeg ? "sfc-diet-dot-veg" : "sfc-diet-dot-nonveg"}`} />
            <h6 className="fw-bold mb-0">{title}</h6>
          </div>
          <Link to="/customer/browse" className="small fw-semibold text-decoration-none">
            Browse all &rarr;
          </Link>
        </div>
        <div className="row g-3">
          {dishes.map((item) => (
            <div className="col-md-4" key={item.id}>
              <Link
                to={`/customer/foods/${item.id}`}
                className="sfc-card sfc-hover-card p-3 h-100 d-flex align-items-center gap-3 text-decoration-none text-dark"
              >
                {item.image_url && (
                  <img
                    src={resolveMediaUrl(item.image_url)}
                    alt={item.name}
                    className="rounded-3 object-fit-cover flex-shrink-0"
                    style={{ width: 62, height: 62 }}
                  />
                )}
                <div className="flex-grow-1 min-w-0">
                  <div className="fw-bold small text-truncate">{item.name}</div>
                  <div className="text-muted text-truncate" style={{ fontSize: "0.75rem" }}>
                    {item.vendor_name}
                  </div>
                  {item.main_ingredients && (
                    <div className="text-secondary text-truncate" style={{ fontSize: "0.72rem" }}>
                      Main: {item.main_ingredients}
                    </div>
                  )}
                  <div className="d-flex align-items-center gap-2 mt-1">
                    <span className="fw-bold small">{formatCurrency(item.price)}</span>
                    <span
                      className={`badge ${
                        item.is_vegetarian
                          ? "bg-success-subtle text-success-emphasis"
                          : "bg-danger-subtle text-danger-emphasis"
                      }`}
                      style={{ fontSize: "0.62rem" }}
                    >
                      {item.is_vegetarian ? "VEG" : "NON-VEG"}
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div>
      {/* Executive Customer Welcome Banner */}
      <div
        className="rounded-4 p-4 mb-4 text-white d-flex flex-wrap justify-content-between align-items-center gap-3"
        style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)" }}
      >
        <div>
          <span className="badge bg-warning text-dark mb-2">MULTI-STALL DINING</span>
          <h3 className="fw-bold text-white mb-1">Customer Dashboard</h3>
          <p className="text-light text-opacity-75 small mb-0">
            Browse dishes across stalls, combine into one cart, and track live order preparation.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to="/customer/browse" className="btn sfc-btn-accent px-3 d-inline-flex align-items-center gap-2">
            <IconSearch size={16} /> Explore Food Stalls
          </Link>
          <Link to="/customer/cart" className="btn btn-outline-light px-3 d-inline-flex align-items-center gap-2">
            <IconCart size={16} /> View Cart
          </Link>
          <button
            type="button"
            className="btn btn-outline-light px-3"
            disabled={refreshing}
            onClick={() => loadDashboard({ silent: false })}
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center">
              <span className="text-muted small fw-medium">Total Orders</span>
              <span className="sfc-step-number" style={{ width: 34, height: 34 }}>
                <IconReceipt size={16} />
              </span>
            </div>
            <div className="fs-2 fw-bold mt-2">{stats.total_orders ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center">
              <span className="text-muted small fw-medium">Active Orders</span>
              <span className="rounded-3 bg-primary-subtle text-primary p-2">
                <IconClock size={16} />
              </span>
            </div>
            <div className="fs-2 fw-bold mt-2 text-primary">{stats.active_orders ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center">
              <span className="text-muted small fw-medium">Completed</span>
              <span className="rounded-3 bg-success-subtle text-success p-2">
                <IconCheckCircle size={16} />
              </span>
            </div>
            <div className="fs-2 fw-bold mt-2 text-success">{stats.completed_orders ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center">
              <span className="text-muted small fw-medium">Total Paid</span>
              <span className="rounded-3 bg-light text-dark border p-2">
                <IconWallet size={16} />
              </span>
            </div>
            <div className="fs-2 fw-bold mt-2">{formatCurrency(stats.total_spent ?? 0)}</div>
          </div>
        </div>
      </div>

      {/* Quick Veg Above / Non-Veg Below Discovery */}
      {menuItems.length > 0 && (
        <div className="sfc-card p-4 mb-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="fw-bold mb-0">Quick Order — Popular Dishes</h5>
              <p className="text-muted small mb-0">Vegetarian above, Non-Vegetarian below — click any dish to see related items</p>
            </div>
            <Link to="/customer/browse" className="btn btn-sm sfc-btn-navy d-inline-flex align-items-center gap-1">
              Full Menu <IconArrowRight size={14} />
            </Link>
          </div>
          {renderQuickFoodRow("Pure Vegetarian Dishes", true, vegDishes)}
          {renderQuickFoodRow("Non-Vegetarian Dishes", false, nonVegDishes)}
        </div>
      )}

      <div className="d-flex justify-content-between align-items-center mb-3">
        <h5 className="fw-bold mb-0">Recent Orders</h5>
        <Link to="/customer/orders" className="btn btn-sm sfc-btn-outline-clean">
          View All Orders
        </Link>
      </div>

      {recentOrders.length === 0 ? (
        <EmptyState
          title="No orders placed yet"
          description="Explore approved food court stalls, add dishes to your cart, and track live preparation."
          action={
            <Link to="/customer/browse" className="btn sfc-btn-accent btn-sm px-3">
              Explore Food Stalls
            </Link>
          }
        />
      ) : (
        <div className="sfc-card overflow-hidden">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Order #</th>
                  <th>Stalls</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Placed</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="fw-semibold">{o.order_number}</td>
                    <td className="small text-muted">
                      {(o.vendor_orders || []).map((vo) => vo.vendor_name).join(", ") || "—"}
                    </td>
                    <td className="fw-semibold">{formatCurrency(o.total_amount)}</td>
                    <td><StatusBadge status={o.payment_status} /></td>
                    <td><StatusBadge status={o.overall_status} /></td>
                    <td className="small text-muted">{formatDateTime(o.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
