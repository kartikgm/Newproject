import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import {
  IconCheckCircle,
  IconChef,
  IconClock,
  IconMenuBook,
  IconReceipt,
  IconWallet,
} from "../../components/Icons";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import { vendorService } from "../../services/vendorService";
import { extractErrorMessage, formatCurrency, formatDateTime } from "../../utils/format";

export default function VendorDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = React.useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await vendorService.getDashboard();
      setData(res);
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

  if (loading) return <LoadingSpinner label="Loading vendor dashboard..." />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  const stats = data?.stats || {};
  const recentOrders = data?.recent_orders || [];
  const vendor = data?.vendor || {};

  return (
    <div>
      {/* Executive Stall Header */}
      <div
        className="rounded-4 p-4 mb-4 text-white d-flex flex-wrap justify-content-between align-items-center gap-3"
        style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)" }}
      >
        <div>
          <div className="d-flex align-items-center gap-2 mb-2">
            <span className={`badge ${vendor.is_open ? "bg-success" : "bg-secondary"}`}>
              {vendor.is_open ? "OPEN FOR ORDERS" : "STALL PAUSED"}
            </span>
            {vendor.stall_number && (
              <span className="badge bg-white bg-opacity-10 text-white">Stall {vendor.stall_number}</span>
            )}
          </div>
          <h3 className="fw-bold text-white mb-1">{vendor.stall_name || "Vendor Dashboard"}</h3>
          <p className="text-light text-opacity-75 small mb-0">
            Real-time order pipeline, menu availability, and revenue scoped strictly to your stall.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to="/vendor/menu" className="btn sfc-btn-accent px-3">
            Manage Menu
          </Link>
          <Link to="/vendor/orders" className="btn btn-outline-light px-3">
            Incoming Orders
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

      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-2">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Pending</span>
              <span className="text-warning"><IconClock size={16} /></span>
            </div>
            <div className="fs-2 fw-bold text-warning mt-2">{stats.pending_orders ?? 0}</div>
            <div className="small text-muted">{stats.accepted_orders ?? 0} accepted</div>
          </div>
        </div>
        <div className="col-6 col-xl-2">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Preparing</span>
              <span className="text-primary"><IconChef size={16} /></span>
            </div>
            <div className="fs-2 fw-bold text-primary mt-2">{stats.preparing_orders ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-xl-2">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Ready</span>
              <span className="text-success"><IconCheckCircle size={16} /></span>
            </div>
            <div className="fs-2 fw-bold text-success mt-2">{stats.ready_orders ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-xl-2">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Completed</span>
              <IconReceipt size={16} />
            </div>
            <div className="fs-2 fw-bold mt-2">{stats.completed_orders ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-xl-2">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Menu Active</span>
              <IconMenuBook size={16} />
            </div>
            <div className="fs-2 fw-bold mt-2">
              {stats.menu_items_available ?? 0}/{stats.menu_items_total ?? 0}
            </div>
          </div>
        </div>
        <div className="col-6 col-xl-2">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Gross Sales</span>
              <span className="text-success"><IconWallet size={16} /></span>
            </div>
            <div className="fs-4 fw-bold mt-2">{formatCurrency(stats.total_revenue ?? 0)}</div>
          </div>
        </div>
      </div>

      <div className="d-flex justify-content-between align-items-center mb-3">
        <h5 className="fw-bold mb-0">Recent Incoming Orders</h5>
        <Link to="/vendor/orders" className="btn btn-sm sfc-btn-outline-clean">
          Open Order Queue
        </Link>
      </div>

      {recentOrders.length === 0 ? (
        <EmptyState
          title="No incoming orders yet"
          description="Orders placed by customers for your stall will appear here."
        />
      ) : (
        <div className="sfc-card overflow-hidden">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Sub-Order #</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th>Subtotal</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((vo) => (
                  <tr key={vo.id}>
                    <td className="fw-semibold">{vo.vendor_order_number}</td>
                    <td>{vo.customer_name || "Customer"}</td>
                    <td className="small text-muted">
                      {(vo.items || []).map((i) => `${i.quantity}x ${i.item_name}`).join(", ")}
                    </td>
                    <td className="fw-semibold">{formatCurrency(vo.subtotal)}</td>
                    <td>
                      <StatusBadge status={vo.status} />
                    </td>
                    <td className="small text-muted">{formatDateTime(vo.created_at)}</td>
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
