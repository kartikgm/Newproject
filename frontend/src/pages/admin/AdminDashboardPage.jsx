import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import {
  IconCheckCircle,
  IconClock,
  IconMenuBook,
  IconReceipt,
  IconShield,
  IconStore,
  IconUsers,
  IconWallet,
} from "../../components/Icons";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatCurrency, formatDateTime } from "../../utils/format";

export default function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await adminService.getDashboard();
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

  if (loading) return <LoadingSpinner label="Loading platform analytics..." />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  const stats = data?.stats || {};
  const ordersByStatus = data?.orders_by_status || {};
  const recentOrders = data?.recent_orders || [];
  const recentAudit = data?.recent_audit_logs || [];
  const totalOrderCount = Math.max(1, stats.total_orders || 0);

  return (
    <div>
      {/* Executive Admin Header */}
      <div
        className="rounded-4 p-4 mb-4 text-white d-flex flex-wrap justify-content-between align-items-center gap-3"
        style={{ background: "linear-gradient(135deg, #090e1a 0%, #0f172a 100%)" }}
      >
        <div>
          <span className="badge bg-danger mb-2">CENTRAL ADMINISTRATION</span>
          <h3 className="fw-bold text-white mb-1">Admin Control Dashboard</h3>
          <p className="text-light text-opacity-75 small mb-0">
            Live food court governance, customer &amp; vendor management, order monitoring, and revenue analytics.
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to="/admin/vendors" className="btn sfc-btn-accent btn-sm px-3 py-2">
            Vendor Management ({stats.pending_vendors ?? 0} pending)
          </Link>
          <Link to="/admin/orders" className="btn btn-outline-light btn-sm px-3 py-2">
            Order Management
          </Link>
          <Link to="/admin/reports" className="btn btn-outline-light btn-sm px-3 py-2">
            Reports
          </Link>
          <button
            type="button"
            className="btn btn-outline-light btn-sm px-3 py-2"
            disabled={refreshing}
            onClick={() => loadDashboard({ silent: false })}
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Primary KPIs */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Customers</span>
              <IconUsers size={16} />
            </div>
            <div className="fs-2 fw-bold mt-2">{stats.total_customers ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Approved Stalls</span>
              <span className="text-success"><IconStore size={16} /></span>
            </div>
            <div className="fs-2 fw-bold text-success mt-2">{stats.approved_vendors ?? 0}</div>
            <div className="small text-muted">{stats.pending_vendors ?? 0} pending review</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Menu Catalog</span>
              <IconMenuBook size={16} />
            </div>
            <div className="fs-2 fw-bold mt-2">{stats.total_menu_items ?? 0}</div>
            <div className="small text-muted">{stats.total_categories ?? 0} categories</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Total Orders</span>
              <span className="text-primary"><IconReceipt size={16} /></span>
            </div>
            <div className="fs-2 fw-bold text-primary mt-2">{stats.total_orders ?? 0}</div>
            <div className="small text-muted">
              {stats.pending_orders ?? 0} pending • {stats.completed_orders ?? 0} done
            </div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Simulated Paid</span>
              <span className="text-success"><IconWallet size={16} /></span>
            </div>
            <div className="fs-4 fw-bold text-success mt-2">
              {formatCurrency(stats.demo_total_amount ?? stats.paid_revenue ?? 0)}
            </div>
            <div className="small text-muted">
              <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle me-1" style={{ fontSize: "0.6rem" }}>
                DEMO DATA
              </span>
              Not real revenue
            </div>
          </div>
        </div>
      </div>

      {/* Demo Payment Analytics */}
      <div className="sfc-card p-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h6 className="fw-bold mb-0 d-inline-flex align-items-center gap-2">
              Demo Payment Summary
              <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">
                DEMO DATA
              </span>
            </h6>
            <div className="small text-muted">
              Simulated college-project transactions — no real money or external payment gateway is involved.
            </div>
          </div>
          <Link to="/admin/payments" className="btn btn-sm sfc-btn-outline-clean">
            View Payment History
          </Link>
        </div>
        <div className="row g-3">
          <div className="col-6 col-md-3">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Total Demo Transactions</div>
              <div className="fs-4 fw-bold">{stats.demo_total_transactions ?? 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Successful Demo Payments</div>
              <div className="fs-4 fw-bold text-success">{stats.demo_successful_payments ?? 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Failed Demo Payments</div>
              <div className="fs-4 fw-bold text-danger">{stats.demo_failed_payments ?? 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Simulated Amount (DEMO)</div>
              <div className="fs-4 fw-bold">{formatCurrency(stats.demo_total_amount ?? stats.paid_revenue ?? 0)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Role Account Summary */}
      <div className="sfc-card p-4 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h6 className="fw-bold mb-0">Account &amp; Role Summary</h6>
            <span className="small text-muted">Live database counts for Admin, Vendor, and Customer accounts</span>
          </div>
          <Link to="/admin/users" className="btn btn-sm sfc-btn-outline-clean">
            Manage All Accounts
          </Link>
        </div>
        <div className="row g-3">
          <div className="col-6 col-md-4 col-lg-2">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Admins</div>
              <div className="fs-4 fw-bold">{stats.total_admins ?? 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-4 col-lg-2">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Vendors</div>
              <div className="fs-4 fw-bold">{stats.total_vendor_accounts ?? 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-4 col-lg-2">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Customers</div>
              <div className="fs-4 fw-bold">{stats.total_customers ?? 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-4 col-lg-2">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Pending Stalls</div>
              <div className="fs-4 fw-bold text-warning">{stats.pending_vendors ?? 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-4 col-lg-2">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Active</div>
              <div className="fs-4 fw-bold text-success">{stats.active_accounts ?? 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-4 col-lg-2">
            <div className="p-3 rounded-3 bg-light">
              <div className="small text-muted">Blocked / Rej.</div>
              <div className="fs-4 fw-bold text-danger">
                {(stats.blocked_accounts ?? 0) + (stats.rejected_accounts ?? 0)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Order Lifecycle Distribution */}
      {Object.keys(ordersByStatus).length > 0 && (
        <div className="sfc-card p-4 mb-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="fw-bold mb-0 d-inline-flex align-items-center gap-2">
              <IconClock size={16} /> Order Lifecycle Distribution
            </h6>
            <span className="small text-muted d-inline-flex align-items-center gap-1">
              <IconCheckCircle size={14} /> {stats.active_orders ?? 0} active orders
            </span>
          </div>
          <div className="row g-3">
            {Object.entries(ordersByStatus).map(([statusKey, count]) => {
              const pct = Math.round((count / totalOrderCount) * 100);
              return (
                <div className="col-md-4 col-lg-3" key={statusKey}>
                  <div className="d-flex justify-content-between small mb-1">
                    <span className="fw-semibold">{statusKey.replaceAll("_", " ")}</span>
                    <span className="text-muted">{count} ({pct}%)</span>
                  </div>
                  <div className="progress" style={{ height: 7 }}>
                    <div
                      className={`progress-bar ${statusKey === "COMPLETED" ? "bg-success" : "bg-warning"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="row g-4">
        <div className="col-lg-6">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold mb-0">Recent Platform Orders</h5>
            <Link to="/admin/orders" className="btn btn-sm sfc-btn-outline-clean">All Orders</Link>
          </div>
          {recentOrders.length === 0 ? (
            <EmptyState title="No orders yet" description="Orders across the food court will appear here." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Order #</th>
                    <th>Customer</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="fw-semibold">{o.order_number}</td>
                      <td className="small">{o.customer_name}</td>
                      <td>{formatCurrency(o.total_amount)}</td>
                      <td><StatusBadge status={o.overall_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="col-lg-6">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="fw-bold mb-0 d-inline-flex align-items-center gap-2">
              <IconShield size={17} /> Security &amp; Audit Events
            </h5>
            <Link to="/admin/audit-logs" className="btn btn-sm sfc-btn-outline-clean">View Logs</Link>
          </div>
          {recentAudit.length === 0 ? (
            <EmptyState title="No audit logs yet" description="System actions are logged here." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAudit.map((a) => (
                    <tr key={a.id}>
                      <td className="small fw-semibold">{a.action}</td>
                      <td className="small text-muted">{a.actor_email || a.actor_role || "System"}</td>
                      <td className="small text-muted">{formatDateTime(a.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
