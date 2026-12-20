import React, { useCallback, useEffect, useRef, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import ToastBanner from "../../components/ToastBanner";
import { usePopup } from "../../contexts/PopupContext";
import { vendorService } from "../../services/vendorService";
import { extractErrorMessage, formatCurrency, formatDateTime } from "../../utils/format";

const STATUS_TABS = [
  { key: "", label: "All Orders" },
  { key: "PENDING", label: "Pending" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Preparing" },
  { key: "READY", label: "Ready" },
  { key: "COMPLETED", label: "Completed" },
  { key: "REJECTED", label: "Rejected" },
];

export default function VendorOrdersPage() {
  const { showPopup, showToast } = usePopup();
  const prevPaymentRef = useRef(null);
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState({});
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [alert, setAlert] = useState(null);
  const [rejectReasons, setRejectReasons] = useState({});

  const loadOrders = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setRefreshing(true);
      try {
        const [ordRes, dashRes] = await Promise.all([
          vendorService.getOrders({ status: statusFilter || undefined, per_page: 50 }),
          vendorService.getDashboard(),
        ]);
        const nextOrders = ordRes.data || [];
        const prevMap = prevPaymentRef.current;
        const nextMap = {};
        for (const vo of nextOrders) {
          nextMap[vo.id] = vo.payment_status;
          if (prevMap && prevMap[vo.id] && prevMap[vo.id] !== "SUCCESS" && vo.payment_status === "SUCCESS") {
            showToast({
              type: "success",
              title: "Payment Received (Demo)",
              message: `${vo.vendor_order_number} (${formatCurrency(vo.subtotal)}) is paid — ready to start preparing.`,
            });
          }
        }
        prevPaymentRef.current = nextMap;
        setOrders(nextOrders);
        setStats(dashRes?.stats || {});
        setLastUpdated(new Date());
      } catch (err) {
        if (!silent) {
          const msg = extractErrorMessage(err);
          setAlert({ type: "error", message: msg });
          showToast({ type: "error", title: "Refresh Failed", message: msg });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast, statusFilter]
  );

  useEffect(() => {
    loadOrders({ silent: true });
    const timer = setInterval(() => loadOrders({ silent: true }), 10000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  const handleTransition = async (voId, newStatus) => {
    setAlert(null);
    if (newStatus === "REJECTED") {
      const reason = (rejectReasons[voId] || "").trim();
      if (!reason) {
        setAlert({ type: "error", message: "Please provide a reason before rejecting this order." });
        return;
      }
    }
    setBusyOrderId(voId);
    try {
      const payload = { status: newStatus };
      if (newStatus === "REJECTED") {
        payload.rejection_reason = rejectReasons[voId].trim();
      }
      const updatedVo = await vendorService.updateOrderStatus(voId, payload);
      setAlert({ type: "success", message: `Order updated to ${newStatus}.` });
      if (newStatus === "ACCEPTED") {
        showToast({
          type: "info",
          title: "Order Confirmed",
          message: `${updatedVo.vendor_order_number} accepted. Customer can now complete Demo Payment.`,
        });
        showPopup({
          variant: "confirmed",
          badge: "ORDER CONFIRMED",
          title: "Order Confirmed!",
          subtitle: "The customer has been notified and can now complete Demo Payment before preparation starts.",
          details: [
            { label: "Sub-Order ID", value: updatedVo.vendor_order_number, bold: true },
            { label: "Customer", value: updatedVo.customer_name || "Customer" },
            { label: "Subtotal", value: formatCurrency(updatedVo.subtotal), bold: true, accent: true },
            { label: "Payment Status", value: updatedVo.payment_status || "NOT PAID" },
          ],
          primaryAction: { label: "Back to Orders" },
        });
      } else if (newStatus === "COMPLETED") {
        showToast({
          type: "success",
          title: "Order Completed",
          message: `${updatedVo.vendor_order_number} marked as completed.`,
        });
        showPopup({
          variant: "completed",
          badge: "ORDER COMPLETED",
          title: "Order Completed!",
          subtitle: `${updatedVo.vendor_order_number} has been completed and handed over to the customer.`,
          details: [
            { label: "Sub-Order ID", value: updatedVo.vendor_order_number, bold: true },
            { label: "Customer", value: updatedVo.customer_name || "Customer" },
            { label: "Total Amount", value: formatCurrency(updatedVo.subtotal), bold: true, accent: true },
            { label: "Status", value: "COMPLETED" },
          ],
          primaryAction: { label: "Done" },
        });
      } else if (newStatus === "PREPARING") {
        showToast({
          type: "info",
          title: "Preparation Started",
          message: `${updatedVo.vendor_order_number} is now in preparation.`,
        });
      } else if (newStatus === "READY") {
        showToast({
          type: "success",
          title: "Ready for Pickup",
          message: `${updatedVo.vendor_order_number} is marked ready for customer pickup.`,
        });
      } else if (newStatus === "REJECTED") {
        showToast({
          type: "warning",
          title: "Order Rejected",
          message: `${updatedVo.vendor_order_number} rejected. No payment will be requested.`,
        });
      }
      await loadOrders({ silent: true });
    } catch (err) {
      const msg = extractErrorMessage(err);
      setAlert({ type: "error", message: msg });
      showToast({ type: "error", title: "Update Failed", message: msg });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCollectCash = async (voId) => {
    setBusyOrderId(voId);
    setAlert(null);
    try {
      const payment = await vendorService.collectCash(voId);
      setAlert({ type: "success", message: "Cash payment recorded as paid." });
      showToast({
        type: "success",
        title: "Payment Confirmed (Demo)",
        message: `Cash received (${formatCurrency(payment?.amount || 0)}). You can now start preparing.`,
      });
      await loadOrders({ silent: true });
    } catch (err) {
      const msg = extractErrorMessage(err);
      setAlert({ type: "error", message: msg });
      showToast({ type: "error", title: "Cash Collection Failed", message: msg });
    } finally {
      setBusyOrderId(null);
    }
  };

  const countForTab = (key) => {
    switch (key) {
      case "PENDING": return stats.pending_orders ?? 0;
      case "ACCEPTED": return stats.accepted_orders ?? 0;
      case "PREPARING": return stats.preparing_orders ?? 0;
      case "READY": return stats.ready_orders ?? 0;
      case "COMPLETED": return stats.completed_orders ?? 0;
      case "REJECTED": return stats.rejected_orders ?? 0;
      default: return stats.total_orders ?? orders.length;
    }
  };

  if (loading) return <LoadingSpinner label="Loading stall orders..." />;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
        <div>
          <h3 className="fw-bold mb-1">Order Management</h3>
          <p className="text-muted small mb-0">
            Accept, reject, prepare, and complete orders for your stall • Auto-syncs every 10s
            {lastUpdated ? ` • Synced ${lastUpdated.toLocaleTimeString()}` : ""}
          </p>
        </div>
        <div className="d-flex gap-2">
          <select
            className="form-select form-select-sm"
            style={{ width: 165 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter vendor orders by status"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="ACCEPTED">ACCEPTED</option>
            <option value="PREPARING">PREPARING</option>
            <option value="READY">READY</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
          <button
            type="button"
            className="btn btn-sm sfc-btn-outline-clean px-3"
            disabled={refreshing}
            onClick={() => loadOrders({ silent: false })}
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {/* Clickable Lifecycle Status Tabs */}
      <div className="d-flex flex-wrap gap-2 mb-4">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key || "ALL"}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`btn btn-sm rounded-pill px-3 fw-semibold d-inline-flex align-items-center gap-2 ${
                active ? "sfc-btn-navy" : "sfc-btn-outline-clean"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`badge rounded-pill ${
                  active ? "bg-warning text-dark" : "bg-light text-dark border"
                }`}
              >
                {countForTab(tab.key)}
              </span>
            </button>
          );
        })}
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {orders.length === 0 ? (
        <EmptyState
          title="No orders match this status"
          description="Incoming customer orders assigned to your stall will appear here automatically."
        />
      ) : (
        <div className="row g-3">
          {orders.map((vo) => {
            const isBusy = busyOrderId === vo.id;
            return (
              <div className="col-lg-6" key={vo.id}>
                <div className="sfc-card p-4 h-100 d-flex flex-column">
                  <div className="d-flex justify-content-between align-items-start border-bottom pb-3 mb-3 gap-2">
                    <div>
                      <div className="fw-bold">{vo.vendor_order_number}</div>
                      <div className="small text-muted">
                        Customer: <strong className="text-dark">{vo.customer_name || "Customer"}</strong> • {formatDateTime(vo.created_at)}
                      </div>
                      <div className="small text-muted mt-1 d-flex flex-wrap align-items-center gap-2">
                        <span>Parent: {vo.order_number}</span>
                        <span>•</span>
                        <span>
                          Payment: <StatusBadge status={vo.payment_status} />
                        </span>
                      </div>
                    </div>
                    <StatusBadge status={vo.status} />
                  </div>

                  {vo.pickup_notes && (
                    <div className="alert alert-warning py-2 px-3 small mb-3">
                      <strong>Customer Note:</strong> {vo.pickup_notes}
                    </div>
                  )}

                  <div className="flex-grow-1 mb-3">
                    <div className="table-responsive">
                      <table className="table table-sm mb-0 align-middle">
                        <thead className="table-light">
                          <tr>
                            <th>Item</th>
                            <th className="text-center">Qty</th>
                            <th className="text-end">Unit</th>
                            <th className="text-end">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(vo.items || []).map((it) => (
                            <tr key={it.id}>
                              <td className="small">
                                <div className="fw-semibold">{it.item_name}</div>
                                {it.special_instructions && (
                                  <div className="text-muted" style={{ fontSize: "0.75rem" }}>
                                    {it.special_instructions}
                                  </div>
                                )}
                              </td>
                              <td className="text-center small fw-semibold">{it.quantity}</td>
                              <td className="text-end small text-muted">{formatCurrency(it.unit_price)}</td>
                              <td className="text-end small fw-semibold">{formatCurrency(it.line_total)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="d-flex justify-content-between align-items-center py-2 px-3 rounded-3 bg-light mb-3">
                    <span className="small fw-semibold text-muted">Stall Subtotal</span>
                    <span className="fw-bold fs-6">{formatCurrency(vo.subtotal)}</span>
                  </div>

                  {vo.rejection_reason && (
                    <div className="alert alert-danger py-2 px-3 small mb-3">
                      <strong>Rejection Reason:</strong> {vo.rejection_reason}
                    </div>
                  )}

                  {vo.status === "PENDING" && (
                    <div className="border-top pt-3">
                      <div className="mb-2">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          disabled={isBusy}
                          placeholder="Rejection reason (required only when rejecting)"
                          value={rejectReasons[vo.id] || ""}
                          onChange={(e) =>
                            setRejectReasons({ ...rejectReasons, [vo.id]: e.target.value })
                          }
                        />
                      </div>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-success flex-grow-1 fw-semibold py-2"
                          disabled={isBusy}
                          onClick={() => handleTransition(vo.id, "ACCEPTED")}
                        >
                          {isBusy ? "Updating..." : "Accept Order"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger fw-semibold px-3 py-2"
                          disabled={isBusy}
                          onClick={() => handleTransition(vo.id, "REJECTED")}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}

                  {vo.status === "ACCEPTED" && (
                    <div>
                      {vo.payment_status !== "SUCCESS" ? (
                        <div>
                          <div className="alert alert-warning py-2 px-3 small mb-2">
                            {vo.payment_status === "PENDING"
                              ? "Customer selected Cash on Pickup (Demo). Confirm cash received to begin preparation."
                              : "Waiting for successful customer demo payment before starting preparation."}
                          </div>
                          <div className="d-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary flex-grow-1 py-2"
                              disabled
                            >
                              Awaiting Payment to Start Preparing
                            </button>
                            {vo.payment_status === "PENDING" && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success fw-semibold px-3"
                                disabled={isBusy}
                                onClick={() => handleCollectCash(vo.id)}
                              >
                                Collect Cash
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary w-100 fw-semibold py-2"
                          disabled={isBusy}
                          onClick={() => handleTransition(vo.id, "PREPARING")}
                        >
                          {isBusy ? "Updating..." : "Start Preparing"}
                        </button>
                      )}
                    </div>
                  )}

                  {vo.status === "PREPARING" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-success fw-semibold py-2"
                      disabled={isBusy}
                      onClick={() => handleTransition(vo.id, "READY")}
                    >
                      {isBusy ? "Updating..." : "Mark Ready for Pickup"}
                    </button>
                  )}

                  {vo.status === "READY" && (
                    <div className="d-flex gap-2">
                      <button
                        type="button"
                        className="btn btn-sm sfc-btn-navy flex-grow-1 fw-semibold py-2"
                        disabled={isBusy}
                        onClick={() => handleTransition(vo.id, "COMPLETED")}
                      >
                        {isBusy ? "Completing..." : "Complete Order"}
                      </button>
                      {vo.payment_status === "PENDING" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success fw-semibold px-3"
                          disabled={isBusy}
                          onClick={() => handleCollectCash(vo.id)}
                        >
                          Collect Cash
                        </button>
                      )}
                    </div>
                  )}

                  {vo.status === "COMPLETED" && (
                    <div className="small text-success fw-semibold text-center py-1">
                      Order completed successfully
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
