import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import ToastBanner from "../../components/ToastBanner";
import { usePopup } from "../../contexts/PopupContext";
import { customerService } from "../../services/customerService";
import { extractErrorMessage, formatCurrency, formatDateTime } from "../../utils/format";

const ORDER_STEPS = ["PENDING", "ACCEPTED", "PREPARING", "READY", "COMPLETED"];

function VendorOrderStepper({ status }) {
  if (status === "REJECTED" || status === "CANCELLED") {
    return null;
  }
  const activeIdx = ORDER_STEPS.indexOf(status);
  return (
    <div className="mb-3" aria-label={`Order progress: ${status}`}>
      <div className="sfc-order-stepper">
        {ORDER_STEPS.map((step, idx) => {
          const isDone = idx < activeIdx || (status === "COMPLETED" && idx === activeIdx);
          const isCurrent = idx === activeIdx && status !== "COMPLETED";
          return (
            <React.Fragment key={step}>
              <span
                className={`sfc-stepper-dot ${isDone ? "is-done" : isCurrent ? "is-current" : ""}`}
                title={step}
              />
              {idx < ORDER_STEPS.length - 1 && (
                <span className={`sfc-stepper-line ${idx < activeIdx ? "is-done" : ""}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>
      <div className="d-flex justify-content-between text-muted" style={{ fontSize: "0.62rem", fontWeight: 600 }}>
        <span>Placed</span>
        <span>Accepted</span>
        <span>Preparing</span>
        <span>Ready</span>
        <span>Done</span>
      </div>
    </div>
  );
}

export default function CustomerOrdersPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { showPopup, showToast } = usePopup();
  const prevVoStatusRef = useRef(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyVoId, setBusyVoId] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [alert, setAlert] = useState(
    location.state?.createdOrderNumber
      ? {
          type: "success",
          message: `Order ${location.state.createdOrderNumber} placed! Pay via Demo Payment after the vendor accepts your order.`,
        }
      : null
  );

  const announceStatusTransitions = useCallback(
    (nextOrders) => {
      const nextMap = {};
      const prevMap = prevVoStatusRef.current;

      for (const order of nextOrders) {
        for (const vo of order.vendor_orders || []) {
          nextMap[vo.id] = vo.status;
          if (prevMap && prevMap[vo.id] && prevMap[vo.id] !== vo.status) {
            if (vo.status === "ACCEPTED") {
              showToast({
                type: "info",
                title: "Order Confirmed!",
                message: `${vo.vendor_name} confirmed ${vo.vendor_order_number}. Pay Now to start preparation.`,
              });
              showPopup({
                variant: "confirmed",
                badge: "ORDER CONFIRMED",
                title: "Order Confirmed by Vendor!",
                subtitle: `${vo.vendor_name} has accepted your order. Complete Demo Payment so preparation can begin.`,
                details: [
                  { label: "Sub-Order ID", value: vo.vendor_order_number, bold: true },
                  { label: "Vendor Stall", value: vo.vendor_name },
                  { label: "Amount Due (Demo)", value: formatCurrency(vo.subtotal), bold: true, accent: true },
                  { label: "Status", value: "ACCEPTED" },
                ],
                primaryAction:
                  vo.payment_status !== "SUCCESS"
                    ? {
                        label: `Pay Now (${formatCurrency(vo.subtotal)})`,
                        onClick: () => navigate(`/customer/orders/${order.id}/pay/${vo.id}`),
                      }
                    : { label: "Track Order" },
                secondaryAction: vo.payment_status !== "SUCCESS" ? { label: "Later" } : undefined,
              });
            } else if (vo.status === "PREPARING") {
              showToast({
                type: "info",
                title: "Preparation Started",
                message: `${vo.vendor_name} is preparing ${vo.vendor_order_number}.`,
              });
            } else if (vo.status === "READY") {
              showToast({
                type: "success",
                title: "Ready for Pickup!",
                message: `${vo.vendor_order_number} is ready at ${vo.vendor_name}${vo.stall_number ? ` (Stall ${vo.stall_number})` : ""}.`,
              });
            } else if (vo.status === "COMPLETED") {
              showToast({
                type: "success",
                title: "Order Completed!",
                message: `${vo.vendor_order_number} from ${vo.vendor_name} is completed.`,
              });
              showPopup({
                variant: "completed",
                badge: "ORDER COMPLETED",
                title: "Order Completed!",
                subtitle: `Thank you for ordering from ${vo.vendor_name}. Enjoy your meal!`,
                details: [
                  { label: "Sub-Order ID", value: vo.vendor_order_number, bold: true },
                  { label: "Vendor Stall", value: vo.vendor_name },
                  { label: "Total Amount", value: formatCurrency(vo.subtotal), bold: true, accent: true },
                  { label: "Payment Status", value: vo.payment_status || "SUCCESS" },
                ],
                primaryAction: { label: "Done" },
              });
            } else if (vo.status === "REJECTED") {
              showToast({
                type: "warning",
                title: "Order Rejected",
                message: `${vo.vendor_order_number} rejected by ${vo.vendor_name}. No payment is required.`,
              });
            }
          }
        }
      }

      prevVoStatusRef.current = nextMap;
    },
    [navigate, showPopup, showToast]
  );

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await customerService.getOrders({ per_page: 25 });
      const nextOrders = res.data || [];
      announceStatusTransitions(nextOrders);
      setOrders(nextOrders);
      setLastUpdated(new Date());
    } catch (err) {
      if (!silent) {
        const msg = extractErrorMessage(err);
        setAlert({ type: "error", message: msg });
        showToast({ type: "error", title: "Unable to Refresh Orders", message: msg });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [announceStatusTransitions, showToast]);

  useEffect(() => {
    loadOrders({ silent: true });
    const timer = setInterval(() => loadOrders({ silent: true }), 10000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  const handleCancel = async (orderId, voId) => {
    setBusyVoId(voId);
    setAlert(null);
    try {
      await customerService.cancelVendorOrder(orderId, voId);
      setAlert({ type: "success", message: "Vendor sub-order cancelled. No payment is required." });
      await loadOrders({ silent: true });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setBusyVoId(null);
    }
  };

  const handleCompletePickup = async (orderId, voId) => {
    setBusyVoId(voId);
    setAlert(null);
    try {
      const updatedOrder = await customerService.completePickup(orderId, voId);
      const updatedVo = (updatedOrder?.vendor_orders || []).find((item) => item.id === voId);
      if (prevVoStatusRef.current) {
        prevVoStatusRef.current[voId] = "COMPLETED";
      }
      setAlert({ type: "success", message: "Pickup confirmed! Enjoy your meal." });
      showToast({
        type: "success",
        title: "Order Completed!",
        message: "Pickup confirmed. Enjoy your meal!",
      });
      showPopup({
        variant: "completed",
        badge: "ORDER COMPLETED",
        title: "Order Completed!",
        subtitle: "Thank you for confirming your pickup. We hope you enjoy your meal!",
        details: updatedVo
          ? [
              { label: "Sub-Order ID", value: updatedVo.vendor_order_number, bold: true },
              { label: "Vendor Stall", value: updatedVo.vendor_name },
              { label: "Total Amount", value: formatCurrency(updatedVo.subtotal), bold: true, accent: true },
              { label: "Status", value: "COMPLETED" },
            ]
          : [],
        primaryAction: { label: "Done" },
      });
      await loadOrders({ silent: true });
    } catch (err) {
      const msg = extractErrorMessage(err);
      setAlert({ type: "error", message: msg });
      showToast({ type: "error", title: "Pickup Failed", message: msg });
    } finally {
      setBusyVoId(null);
    }
  };

  if (loading) return <LoadingSpinner label="Loading order history..." />;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <div>
          <h3 className="fw-bold mb-1">My Orders &amp; Live Tracking</h3>
          <p className="text-muted small mb-0">
            Pay via Demo Payment only after a vendor accepts your order • Auto-refreshes every 10s
            {lastUpdated ? ` • Synced ${lastUpdated.toLocaleTimeString()}` : ""}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm sfc-btn-outline-clean px-3"
          disabled={refreshing}
          onClick={() => loadOrders({ silent: false })}
        >
          {refreshing ? "Refreshing..." : "Refresh Now"}
        </button>
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Your completed and active multi-vendor orders will appear here."
          action={
            <Link to="/customer/browse" className="btn sfc-btn-accent btn-sm">
              Browse Menu
            </Link>
          }
        />
      ) : (
        <div className="d-flex flex-column gap-3">
          {orders.map((order) => (
            <div key={order.id} className="sfc-card p-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center border-bottom pb-3 mb-3 gap-2">
                <div>
                  <span className="fw-bold fs-5 me-2">{order.order_number}</span>
                  <StatusBadge status={order.overall_status} />
                </div>
                <div className="text-end">
                  <div className="fw-bold fs-5">{formatCurrency(order.total_amount)}</div>
                  <div className="small text-muted">
                    Placed {formatDateTime(order.created_at)} • Overall Payment:{" "}
                    <StatusBadge status={order.payment_status} />
                  </div>
                </div>
              </div>

              {order.pickup_notes && (
                <div className="small text-muted mb-3">
                  <strong>Pickup Note:</strong> {order.pickup_notes}
                </div>
              )}

              <div className="row g-3">
                {(order.vendor_orders || []).map((vo) => {
                  const isBusy = busyVoId === vo.id;
                  const payStatus = vo.payment_status || "NOT_PAID";
                  const canPay = vo.status === "ACCEPTED" && payStatus !== "SUCCESS";
                  const payInfo = vo.latest_payment || null;

                  return (
                    <div className="col-md-6" key={vo.id}>
                      <div className="border rounded-3 p-3 bg-light h-100 d-flex flex-column">
                        <div className="d-flex justify-content-between align-items-start mb-2 gap-2">
                          <div>
                            <div className="fw-bold">{vo.vendor_name}</div>
                            <div className="small text-muted">
                              {vo.vendor_order_number} {vo.stall_number ? `• Stall ${vo.stall_number}` : ""}
                            </div>
                            <div className="mt-1 small">
                              <span className="text-muted me-1">Payment:</span>
                              <StatusBadge status={payStatus} />
                            </div>
                          </div>
                          <StatusBadge status={vo.status} />
                        </div>

                        <VendorOrderStepper status={vo.status} />

                        <ul className="list-unstyled small mb-3 flex-grow-1">
                          {(vo.items || []).map((it) => (
                            <li
                              key={it.id}
                              className="d-flex justify-content-between align-items-center py-1 border-bottom border-white gap-2"
                            >
                              <span>
                                {it.quantity}x {it.item_name}
                              </span>
                              <span className="d-flex align-items-center gap-2">
                                <span className="badge bg-white text-dark border" style={{ fontSize: "0.65rem" }}>
                                  {it.prep_status}
                                </span>
                                <span className="fw-semibold">{formatCurrency(it.line_total)}</span>
                              </span>
                            </li>
                          ))}
                        </ul>

                        {vo.status === "PENDING" && (
                          <div className="alert alert-warning py-2 px-2 small mb-2">
                            Waiting for vendor acceptance — no payment requested yet.
                          </div>
                        )}

                        {canPay && (
                          <div className="alert alert-info py-2 px-2 small mb-2">
                            {payStatus === "FAILED"
                              ? "Previous demo payment failed. Click Pay Now to try again (no real money involved)."
                              : payStatus === "PENDING"
                                ? "Cash on Pickup selected (Demo). You can also switch to UPI/Card Demo payment below."
                                : "Vendor accepted your order! Click Pay Now to complete Demo Payment."}
                          </div>
                        )}

                        {payInfo && (
                          <div
                            className={`rounded-2 p-2 mb-2 border bg-white ${
                              payInfo.status === "SUCCESS" ? "border-success-subtle" : "border-secondary-subtle"
                            }`}
                            style={{ fontSize: "0.75rem" }}
                          >
                            <div className="d-flex justify-content-between">
                              <span className="text-muted">Demo Ref</span>
                              <span className="fw-bold">{payInfo.transaction_reference}</span>
                            </div>
                            <div className="d-flex justify-content-between">
                              <span className="text-muted">Method</span>
                              <span className="fw-semibold">{payInfo.payment_method.replaceAll("_", " ")}</span>
                            </div>
                            <div className="d-flex justify-content-between">
                              <span className="text-muted">Amount (Demo)</span>
                              <span className="fw-semibold">{formatCurrency(payInfo.amount)}</span>
                            </div>
                            <div className="d-flex justify-content-between">
                              <span className="text-muted">Date</span>
                              <span>{formatDateTime(payInfo.paid_at || payInfo.created_at)}</span>
                            </div>
                          </div>
                        )}

                        {vo.status === "REJECTED" && (
                          <div className="alert alert-danger py-2 px-2 small mb-2">
                            <strong>Rejected:</strong> {vo.rejection_reason || "Unavailable at stall"} — No payment requested.
                          </div>
                        )}

                        {(vo.accepted_at || vo.started_prep_at || vo.ready_at || vo.completed_at) && (
                          <div className="text-muted mb-2" style={{ fontSize: "0.72rem" }}>
                            {vo.accepted_at && <div>Accepted: {formatDateTime(vo.accepted_at)}</div>}
                            {vo.started_prep_at && <div>Preparing: {formatDateTime(vo.started_prep_at)}</div>}
                            {vo.ready_at && <div>Ready: {formatDateTime(vo.ready_at)}</div>}
                            {vo.completed_at && <div>Completed: {formatDateTime(vo.completed_at)}</div>}
                          </div>
                        )}

                        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top border-white">
                          <span className="fw-bold small">Subtotal: {formatCurrency(vo.subtotal)}</span>
                          <div className="d-flex gap-2">
                            {vo.status === "PENDING" && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                disabled={isBusy}
                                onClick={() => handleCancel(order.id, vo.id)}
                              >
                                {isBusy ? "Cancelling..." : "Cancel"}
                              </button>
                            )}
                            {canPay && (
                              <Link
                                to={`/customer/orders/${order.id}/pay/${vo.id}`}
                                className="btn btn-sm sfc-btn-accent fw-semibold px-3"
                              >
                                {payStatus === "FAILED"
                                  ? `Retry Pay (${formatCurrency(vo.subtotal)})`
                                  : `Pay Now (${formatCurrency(vo.subtotal)})`}
                              </Link>
                            )}
                            {vo.status === "READY" && (
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                disabled={isBusy}
                                onClick={() => handleCompletePickup(order.id, vo.id)}
                              >
                                {isBusy ? "Confirming..." : "Confirm Pickup"}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
