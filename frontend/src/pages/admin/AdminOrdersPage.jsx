import React, { useCallback, useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import ToastBanner from "../../components/ToastBanner";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatCurrency, formatDateTime } from "../../utils/format";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [alert, setAlert] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await adminService.getOrders({ status: statusFilter || undefined, per_page: 50 });
        setOrders(res.data || []);
        setError("");
        setLastUpdated(new Date());
      } catch (err) {
        if (!silent) setError(extractErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter]
  );

  useEffect(() => {
    load({ silent: true });
    const timer = setInterval(() => load({ silent: true }), 10000);
    return () => clearInterval(timer);
  }, [load]);

  const openOrderDetail = async (orderId) => {
    setDetailLoading(true);
    setAlert(null);
    try {
      const detail = await adminService.getOrderDetail(orderId);
      setSelectedOrder(detail);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setDetailLoading(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading food court orders..." />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <h3 className="fw-bold mb-1">Order Monitoring</h3>
          <p className="text-muted small mb-0">
            Centralized view across all customer orders and vendor sub-orders • Auto-syncs every 10s
            {lastUpdated ? ` • Synced ${lastUpdated.toLocaleTimeString()}` : ""}
          </p>
        </div>
        <div className="d-flex gap-2">
          <select
            className="form-select form-select-sm"
            style={{ width: 190 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Order Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="PREPARING">PREPARING</option>
            <option value="PARTIALLY_READY">PARTIALLY_READY</option>
            <option value="READY_FOR_PICKUP">READY_FOR_PICKUP</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
          <button
            type="button"
            className="btn btn-sm btn-outline-dark"
            disabled={refreshing}
            onClick={() => load({ silent: false })}
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {orders.length === 0 ? (
        <EmptyState title="No orders recorded" description="Customer orders will populate here in real time." />
      ) : (
        <div className="sfc-card overflow-hidden">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Order #</th>
                  <th>Customer</th>
                  <th>Vendor Sub-Orders</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="fw-bold">{o.order_number}</td>
                    <td>{o.customer_name}</td>
                    <td className="small">
                      {(o.vendor_orders || []).map((vo) => (
                        <div key={vo.id} className="mb-1">
                          {vo.vendor_name}: <StatusBadge status={vo.status} />
                        </div>
                      ))}
                    </td>
                    <td className="fw-semibold">{formatCurrency(o.total_amount)}</td>
                    <td><StatusBadge status={o.payment_status} /></td>
                    <td><StatusBadge status={o.overall_status} /></td>
                    <td className="small text-muted">{formatDateTime(o.created_at)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-dark"
                        disabled={detailLoading}
                        onClick={() => openOrderDetail(o.id)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedOrder && (
        <div
          className="modal show d-block"
          tabIndex={-1}
          role="dialog"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
        >
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header">
                <div>
                  <h5 className="modal-title fw-bold mb-0">
                    Order {selectedOrder.order_number}
                  </h5>
                  <div className="small text-muted">
                    {selectedOrder.customer_name} • {formatDateTime(selectedOrder.created_at)}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  aria-label="Close"
                  onClick={() => setSelectedOrder(null)}
                />
              </div>
              <div className="modal-body">
                <div className="d-flex flex-wrap gap-3 align-items-center mb-3">
                  <div>
                    <span className="small text-muted me-1">Overall Status:</span>
                    <StatusBadge status={selectedOrder.overall_status} />
                  </div>
                  <div>
                    <span className="small text-muted me-1">Payment:</span>
                    <StatusBadge status={selectedOrder.payment_status} />
                  </div>
                  <div className="ms-auto fw-bold">
                    Total: {formatCurrency(selectedOrder.total_amount)}
                  </div>
                </div>

                {selectedOrder.pickup_notes && (
                  <div className="alert alert-warning py-2 small">
                    <strong>Pickup Note:</strong> {selectedOrder.pickup_notes}
                  </div>
                )}

                <h6 className="fw-bold mb-2">Vendor Sub-Orders</h6>
                <div className="row g-3 mb-4">
                  {(selectedOrder.vendor_orders || []).map((vo) => (
                    <div className="col-md-6" key={vo.id}>
                      <div className="border rounded-3 p-3 bg-light h-100">
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <div>
                            <div className="fw-bold">{vo.vendor_name}</div>
                            <div className="small text-muted">{vo.vendor_order_number}</div>
                            <div className="small mt-1">
                              <span className="text-muted me-1">Payment:</span>
                              <StatusBadge status={vo.payment_status || "NOT_PAID"} />
                            </div>
                          </div>
                          <StatusBadge status={vo.status} />
                        </div>
                        <ul className="list-unstyled small mb-2">
                          {(vo.items || []).map((it) => (
                            <li key={it.id} className="d-flex justify-content-between py-1 border-bottom border-white">
                              <span>
                                {it.quantity}x {it.item_name}
                              </span>
                              <span className="badge bg-white text-dark border">{it.prep_status}</span>
                            </li>
                          ))}
                        </ul>
                        {vo.rejection_reason && (
                          <div className="small text-danger mb-1">Rejected: {vo.rejection_reason}</div>
                        )}
                        <div className="small fw-semibold">Subtotal: {formatCurrency(vo.subtotal)}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <h6 className="fw-bold mb-2">Status History</h6>
                {(selectedOrder.status_history || []).length === 0 ? (
                  <div className="small text-muted">No status transitions recorded.</div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th>Time</th>
                          <th>Transition</th>
                          <th>Role</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedOrder.status_history.map((h) => (
                          <tr key={h.id}>
                            <td className="small text-muted">{formatDateTime(h.created_at)}</td>
                            <td className="small fw-semibold">
                              {h.previous_status ? `${h.previous_status} → ` : ""}
                              {h.new_status}
                            </td>
                            <td className="small">{h.changed_by_role}</td>
                            <td className="small text-muted">{h.notes || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-dark"
                  onClick={() => setSelectedOrder(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
