import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { usePopup } from "../../contexts/PopupContext";
import { customerService } from "../../services/customerService";
import { extractErrorMessage, formatCurrency } from "../../utils/format";

export default function CustomerCartPage() {
  const navigate = useNavigate();
  const { showPopup, showToast } = usePopup();
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);
  const [pickupNotes, setPickupNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadCart = useCallback(async () => {
    try {
      const data = await customerService.getCart();
      setCart(data);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  const handleQtyChange = async (cartItemId, newQty) => {
    if (newQty < 1) return;
    try {
      const updated = await customerService.updateCartItem(cartItemId, { quantity: newQty });
      setCart(updated);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const handleRemove = async (cartItemId) => {
    try {
      const updated = await customerService.removeCartItem(cartItemId);
      setCart(updated);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setAlert(null);
    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `ord-${Date.now()}`;
      const order = await customerService.placeOrder({
        pickup_notes: pickupNotes.trim() || null,
        idempotency_key: idempotencyKey,
      });
      const subCount = (order.vendor_orders || []).length || cart?.vendor_count || 1;
      showToast({
        type: "success",
        title: "Order Placed",
        message: `${order.order_number} sent to ${subCount} vendor stall(s).`,
      });
      showPopup({
        variant: "placed",
        badge: "ORDER PLACED",
        title: "Order Placed Successfully!",
        subtitle: "Your order has been sent to the vendor stall(s) for confirmation.",
        details: [
          { label: "Order Number", value: order.order_number, bold: true },
          { label: "Vendor Stall(s)", value: String(subCount) },
          { label: "Total Amount", value: formatCurrency(order.total_amount), bold: true, accent: true },
          { label: "Order Status", value: order.overall_status || "PENDING" },
          { label: "Payment Status", value: "NOT PAID (Pay after acceptance)" },
        ],
        notice: "No payment is deducted yet. Once a vendor confirms your order, click Pay Now to complete Demo Payment.",
        primaryAction: {
          label: "Track My Orders",
        },
      });
      navigate("/customer/orders", {
        state: { createdOrderNumber: order.order_number },
      });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err, "Unable to place order.") });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading your cart..." />;

  const items = cart?.items || [];

  return (
    <div>
      <h3 className="fw-bold mb-1">Cart &amp; Multi-Vendor Order</h3>
      <p className="text-muted small mb-4">
        Items from multiple vendors are split automatically into vendor sub-orders. You pay only after each vendor accepts.
      </p>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {items.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          description="Add dishes from one or more food court stalls to place an order."
          action={
            <Link to="/customer/browse" className="btn sfc-btn-accent btn-sm">
              Browse Food Stalls
            </Link>
          }
        />
      ) : (
        <div className="row g-4">
          <div className="col-lg-8">
            <div className="sfc-card overflow-hidden">
              <div className="table-responsive">
                <table className="table align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Item</th>
                      <th>Vendor</th>
                      <th>Unit Price</th>
                      <th>Qty</th>
                      <th>Total</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((ci) => (
                      <tr key={ci.id}>
                        <td>
                          <div className="fw-semibold">{ci.item_name}</div>
                          {!ci.is_available && (
                            <span className="badge bg-danger">Unavailable</span>
                          )}
                        </td>
                        <td className="small text-muted">{ci.vendor_name}</td>
                        <td>{formatCurrency(ci.unit_price)}</td>
                        <td>
                          <div className="input-group input-group-sm" style={{ width: 105 }}>
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              onClick={() => handleQtyChange(ci.id, ci.quantity - 1)}
                            >
                              -
                            </button>
                            <span className="form-control text-center">{ci.quantity}</span>
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              onClick={() => handleQtyChange(ci.id, ci.quantity + 1)}
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="fw-semibold">{formatCurrency(ci.line_total)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => handleRemove(ci.id)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="col-lg-4">
            <form className="sfc-card p-4" onSubmit={handlePlaceOrder}>
              <h5 className="fw-bold mb-3">Order Summary</h5>
              <div className="d-flex justify-content-between small mb-2">
                <span className="text-muted">Items ({cart.item_count})</span>
                <span>{cart.vendor_count} Vendor(s)</span>
              </div>
              <div className="d-flex justify-content-between fs-5 fw-bold border-top pt-2 mb-3">
                <span>Order Total</span>
                <span>{formatCurrency(cart.subtotal)}</span>
              </div>

              <div className="alert alert-info small py-2 mb-3">
                <div className="fw-semibold mb-1">Pay Only After Vendor Acceptance</div>
                <div>
                  No payment is charged now. Once a vendor accepts your order, a <strong>Pay Now</strong> button will appear in <strong>My Orders</strong> to open the <strong>Demo Payment</strong> page (no real money deducted).
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold" htmlFor="pickup-notes">
                  Pickup Notes (Optional)
                </label>
                <textarea
                  id="pickup-notes"
                  className="form-control"
                  rows="2"
                  placeholder="Table number or pickup instructions..."
                  value={pickupNotes}
                  onChange={(e) => setPickupNotes(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="btn sfc-btn-accent w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
                disabled={submitting}
              >
                {submitting && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
                {submitting ? "Placing Order..." : "Place Order"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
