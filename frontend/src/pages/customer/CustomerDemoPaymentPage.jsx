import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import BrandLogo from "../../components/BrandLogo";
import { IconCheckCircle, IconWallet } from "../../components/Icons";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import ToastBanner from "../../components/ToastBanner";
import { usePopup } from "../../contexts/PopupContext";
import { customerService } from "../../services/customerService";
import { extractErrorMessage, formatCurrency, formatDateTime } from "../../utils/format";

const DEMO_METHODS = [
  {
    key: "UPI_DEMO",
    title: "UPI Demo",
    subtitle: "Instant simulated UPI approval — no UPI PIN requested.",
  },
  {
    key: "DEBIT_CARD_DEMO",
    title: "Debit Card Demo",
    subtitle: "Instant simulated Debit Card approval — no card number or CVV.",
  },
  {
    key: "CREDIT_CARD_DEMO",
    title: "Credit Card Demo",
    subtitle: "Instant simulated Credit Card approval — no real billing.",
  },
  {
    key: "CASH_ON_PICKUP",
    title: "Cash on Pickup (Demo)",
    subtitle: "Select demo cash payment — vendor confirms receipt before prep.",
  },
];

export default function CustomerDemoPaymentPage() {
  const { orderId, voId } = useParams();
  const navigate = useNavigate();
  const { showPopup, showToast } = usePopup();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState("UPI_DEMO");
  const [submitting, setSubmitting] = useState(false);
  const [alert, setAlert] = useState(null);
  const [confirmedPayment, setConfirmedPayment] = useState(null);

  const loadOrder = useCallback(async () => {
    try {
      const data = await customerService.getOrderDetail(orderId);
      setOrder(data);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err, "Unable to load order details.") });
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  if (loading) return <LoadingSpinner label="Loading demo payment page..." />;

  const vo = (order?.vendor_orders || []).find((item) => String(item.id) === String(voId));

  if (!order || !vo) {
    return (
      <div className="sfc-card p-4 text-center">
        <h5 className="fw-bold mb-2">Sub-Order Not Found</h5>
        <p className="text-muted small mb-3">
          This order could not be found or does not belong to your account.
        </p>
        <Link to="/customer/orders" className="btn sfc-btn-accent btn-sm px-4">
          Back to My Orders
        </Link>
      </div>
    );
  }

  const handleSubmit = async (outcome) => {
    setSubmitting(true);
    setAlert(null);
    try {
      const res = await customerService.submitDemoPayment(order.id, vo.id, {
        payment_method: method,
        simulate_outcome: outcome,
      });
      const payment = res.data.payment;
      setConfirmedPayment(payment);
      setOrder(res.data.order);
      setAlert({
        type: "success",
        message: res.message || "Demo payment processed successfully.",
      });
      const isCashPending = payment.status === "PENDING";
      showToast({
        type: isCashPending ? "warning" : "success",
        title: isCashPending ? "Cash on Pickup Selected" : "Payment Successful",
        message: `${payment.transaction_reference} • ${formatCurrency(payment.amount)} (${vo.vendor_order_number})`,
      });
      showPopup({
        variant: isCashPending ? "payment_pending" : "payment_success",
        badge: isCashPending ? "DEMO CASH SELECTED" : "DEMO TRANSACTION",
        title: isCashPending ? "Cash on Pickup Selected" : "Demo Payment Successful!",
        subtitle: isCashPending
          ? "Show your sub-order ID at the vendor stall so they can mark cash received and start preparation."
          : "Your simulated payment is confirmed. The vendor can now begin preparing your food.",
        details: [
          { label: "Demo Transaction ID", value: payment.transaction_reference, bold: true },
          { label: "Sub-Order", value: vo.vendor_order_number },
          { label: "Vendor Stall", value: vo.vendor_name },
          { label: "Method", value: payment.payment_method.replaceAll("_", " ") },
          { label: "Simulated Amount", value: formatCurrency(payment.amount), bold: true, accent: true },
          { label: "Payment Status", value: payment.status },
        ],
        notice: "DEMO PAYMENT – NO REAL MONEY WAS DEDUCTED.",
        primaryAction: {
          label: "View My Orders & Track Live",
          onClick: () => navigate("/customer/orders"),
        },
        secondaryAction: {
          label: "Stay on Receipt",
        },
      });
    } catch (err) {
      const msg = extractErrorMessage(err, "Demo payment failed.");
      setAlert({
        type: "error",
        message: msg,
      });
      showToast({
        type: "error",
        title: "Demo Payment Failed",
        message: `${msg} No real money was deducted.`,
      });
      await loadOrder();
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedPayment) {
    const isCashPending = confirmedPayment.status === "PENDING";
    return (
      <div className="mx-auto" style={{ maxWidth: 640 }}>
        <div className="sfc-card p-4 p-md-5 text-center shadow-sm">
          <div
            className={`mx-auto mb-3 d-inline-flex align-items-center justify-content-center rounded-circle ${
              isCashPending ? "bg-warning-subtle text-warning" : "bg-success-subtle text-success"
            }`}
            style={{ width: 64, height: 64 }}
          >
            <IconCheckCircle size={32} />
          </div>
          <span className="badge rounded-pill bg-light text-dark border mb-2 px-3 py-1">
            DEMO TRANSACTION
          </span>
          <h3 className="fw-bold mb-1">
            {isCashPending ? "Cash on Pickup Selected" : "Demo Payment Successful"}
          </h3>
          <p className="text-muted small mb-4">
            {isCashPending
              ? "Show your sub-order ID at the vendor stall so they can mark cash received and begin preparation."
              : "Your simulated payment has been recorded. The vendor can now begin preparing your food."}
          </p>

          <div className="bg-light rounded-3 p-3 text-start small mb-4">
            <div className="d-flex justify-content-between py-1 border-bottom">
              <span className="text-muted">Demo Transaction ID</span>
              <span className="fw-bold">{confirmedPayment.transaction_reference}</span>
            </div>
            <div className="d-flex justify-content-between py-1 border-bottom">
              <span className="text-muted">Order / Sub-Order</span>
              <span className="fw-semibold">{vo.vendor_order_number}</span>
            </div>
            <div className="d-flex justify-content-between py-1 border-bottom">
              <span className="text-muted">Vendor Stall</span>
              <span className="fw-semibold">{vo.vendor_name}</span>
            </div>
            <div className="d-flex justify-content-between py-1 border-bottom">
              <span className="text-muted">Payment Method</span>
              <span className="fw-semibold">{confirmedPayment.payment_method.replaceAll("_", " ")}</span>
            </div>
            <div className="d-flex justify-content-between py-1 border-bottom">
              <span className="text-muted">Payment Status</span>
              <StatusBadge status={confirmedPayment.status} />
            </div>
            <div className="d-flex justify-content-between py-1 border-bottom">
              <span className="text-muted">Simulated Amount</span>
              <span className="fw-bold">{formatCurrency(confirmedPayment.amount)}</span>
            </div>
            <div className="d-flex justify-content-between py-1">
              <span className="text-muted">Timestamp</span>
              <span>{formatDateTime(confirmedPayment.paid_at || confirmedPayment.created_at)}</span>
            </div>
          </div>

          <div className="d-flex flex-wrap justify-content-center gap-2">
            <Link to="/customer/orders" className="btn sfc-btn-accent px-4 py-2">
              View My Orders &amp; Track Live
            </Link>
            <Link to="/customer/dashboard" className="btn sfc-btn-outline-clean px-4 py-2">
              Customer Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const canPay = vo.status === "ACCEPTED" && vo.payment_status !== "SUCCESS";

  return (
    <div className="mx-auto" style={{ maxWidth: 860 }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <BrandLogo subtitle="Simulated Demo Checkout" light={false} />
        <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-2 fw-semibold">
          DEMO MODE
        </span>
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {!canPay ? (
        <div className="sfc-card p-4 text-center">
          <h5 className="fw-bold mb-2">Payment Not Available</h5>
          <p className="text-muted small mb-3">
            {vo.payment_status === "SUCCESS"
              ? "This sub-order has already been paid."
              : vo.status === "PENDING"
                ? "Waiting for vendor acceptance. Demo payment opens once the vendor accepts."
                : `This sub-order is currently ${vo.status} and cannot be paid.`}
          </p>
          <Link to="/customer/orders" className="btn sfc-btn-navy btn-sm px-4">
            Back to My Orders
          </Link>
        </div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-7">
            <div className="sfc-card p-4 mb-3">
              <h5 className="fw-bold mb-1 d-inline-flex align-items-center gap-2">
                <IconWallet size={18} /> Select Demo Payment Method
              </h5>
              <p className="text-muted small mb-3">
                College project simulation — no real card numbers, CVV, expiry, or UPI PIN are ever collected.
              </p>

              <div className="d-flex flex-column gap-2">
                {DEMO_METHODS.map((opt) => {
                  const selected = method === opt.key;
                  return (
                    <label
                      key={opt.key}
                      className={`border rounded-3 p-3 d-flex align-items-start gap-3 ${
                        selected ? "border-warning bg-warning bg-opacity-10" : "bg-white"
                      }`}
                      style={{ cursor: "pointer" }}
                    >
                      <input
                        type="radio"
                        name="demo-payment-method"
                        className="form-check-input mt-1"
                        checked={selected}
                        disabled={submitting}
                        onChange={() => setMethod(opt.key)}
                      />
                      <div>
                        <div className="fw-bold small">{opt.title}</div>
                        <div className="text-muted" style={{ fontSize: "0.8rem" }}>
                          {opt.subtitle}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="d-flex flex-wrap gap-2 mt-4">
                <button
                  type="button"
                  className="btn sfc-btn-accent flex-grow-1 py-2 d-inline-flex align-items-center justify-content-center gap-2"
                  disabled={submitting}
                  onClick={() => handleSubmit("SUCCESS")}
                >
                  {submitting && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
                  {submitting ? "Processing Demo Payment..." : "Confirm Demo Payment"}
                </button>
                <button
                  type="button"
                  className="btn btn-outline-danger py-2 px-3"
                  disabled={submitting}
                  onClick={() => handleSubmit("FAIL")}
                >
                  Simulate Failure
                </button>
                <button
                  type="button"
                  className="btn sfc-btn-outline-clean py-2 px-3"
                  disabled={submitting}
                  onClick={() => navigate("/customer/orders")}
                >
                  Cancel Payment
                </button>
              </div>
            </div>
          </div>

          <div className="col-lg-5">
            <div className="sfc-card p-4">
              <h5 className="fw-bold mb-3">Order Summary</h5>
              <div className="small mb-3">
                <div className="d-flex justify-content-between py-1">
                  <span className="text-muted">Parent Order</span>
                  <span className="fw-semibold">{order.order_number}</span>
                </div>
                <div className="d-flex justify-content-between py-1">
                  <span className="text-muted">Sub-Order ID</span>
                  <span className="fw-semibold">{vo.vendor_order_number}</span>
                </div>
                <div className="d-flex justify-content-between py-1">
                  <span className="text-muted">Vendor</span>
                  <span className="fw-semibold">{vo.vendor_name}</span>
                </div>
                <div className="d-flex justify-content-between py-1">
                  <span className="text-muted">Order Status</span>
                  <StatusBadge status={vo.status} />
                </div>
                <div className="d-flex justify-content-between py-1">
                  <span className="text-muted">Payment Status</span>
                  <StatusBadge status={vo.payment_status} />
                </div>
              </div>

              <h6 className="fw-bold small text-uppercase text-muted mb-2">Food Items</h6>
              <ul className="list-unstyled small mb-3">
                {(vo.items || []).map((it) => (
                  <li key={it.id} className="d-flex justify-content-between py-1 border-bottom">
                    <span>
                      {it.quantity}x {it.item_name}
                    </span>
                    <span className="fw-semibold">{formatCurrency(it.line_total)}</span>
                  </li>
                ))}
              </ul>

              <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                <span className="fw-bold">Total Payable (Demo)</span>
                <span className="fs-4 fw-bold" style={{ color: "#ea580c" }}>
                  {formatCurrency(vo.subtotal)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
