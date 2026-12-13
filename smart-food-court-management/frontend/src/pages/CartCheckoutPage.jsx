import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, CreditCard, Minus, Plus, ShoppingCart, Store, Trash2, Wallet } from 'lucide-react';
import CustomerLayout from '../layouts/CustomerLayout';
import { EmptyState, StatusBadge } from '../components/CommonUI';
import { useCart } from '../context/CartContext';
import { orderApi } from '../services/api';

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function CartCheckoutPage() {
  const { cart, updateCartItem, removeCartItem, clearCart, loadCart } = useCart();
  const navigate = useNavigate();

  const [paymentMethod, setPaymentMethod] = useState('DEMO_ONLINE');
  const [customerNotes, setCustomerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  const idempotencyKey = useMemo(() => makeIdempotencyKey(), [cart.cart_id, cart.total_items]);

  const handleCheckout = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await orderApi.placeOrder(
        {
          payment_method: paymentMethod,
          customer_notes: customerNotes,
        },
        idempotencyKey
      );
      setConfirmedOrder(res.data);
      await loadCart();
    } catch (err) {
      setError(err.message || 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <CustomerLayout>
        <div className="container" style={{ maxWidth: 760 }}>
          <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
            <CheckCircle2 size={54} color="var(--success)" style={{ margin: '0 auto 0.75rem' }} />
            <h1 style={{ fontSize: '1.6rem', fontWeight: 800 }}>Order Confirmed!</h1>
            <p style={{ color: 'var(--slate-500)', marginTop: 4, marginBottom: '1.25rem' }}>
              Order <strong>{confirmedOrder.order_number}</strong> • Pickup Token:{' '}
              <strong style={{ color: 'var(--orange-600)', fontSize: '1.1rem' }}>#{confirmedOrder.pickup_token}</strong>
            </p>

            <div style={{ textAlign: 'left', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.6rem' }}>
                Vendor Sub-Orders Created ({confirmedOrder.vendor_orders?.length || 0})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {confirmedOrder.vendor_orders?.map((vo) => (
                  <div
                    key={vo.id}
                    style={{
                      border: '1px solid var(--border-light)',
                      borderRadius: 10,
                      padding: '0.75rem 1rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <strong>{vo.vendor_name}</strong> ({vo.vendor_stall})
                      <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>{vo.vendor_order_number}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <strong>₹{Number(vo.subtotal_amount).toFixed(2)}</strong>
                      <StatusBadge status={vo.status} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
              <button type="button" className="btn btn-primary" onClick={() => navigate('/orders')}>
                Track Live Order
              </button>
              <Link to="/" className="btn btn-outline">
                Order More Food
              </Link>
            </div>
          </div>
        </div>
      </CustomerLayout>
    );
  }

  return (
    <CustomerLayout>
      <div className="container">
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '1.25rem' }}>
          Multi-Vendor Cart & Checkout
        </h1>

        {error && <div className="alert alert-error">{error}</div>}

        {cart.items.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="Your cart is empty"
            description="Add delicious dishes from multiple food court vendors and check out in one single bill."
            action={
              <Link to="/" className="btn btn-primary">
                Browse Food Court
              </Link>
            }
          />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(300px, 1fr)', gap: '1.25rem', alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {cart.vendor_groups.map((grp) => (
                <div key={grp.vendor_id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.65rem', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Store size={18} color="var(--orange-600)" />
                      <strong>{grp.vendor_name}</strong>
                      <span className="badge badge-completed">{grp.vendor_stall}</span>
                    </div>
                    <span style={{ fontWeight: 700 }}>Vendor Subtotal: ₹{Number(grp.subtotal).toFixed(2)}</span>
                  </div>

                  {grp.items.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.6rem 0',
                        borderBottom: '1px solid var(--bg-grey)',
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600 }}>{item.item_name}</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--slate-500)' }}>
                          ₹{Number(item.unit_price).toFixed(2)} each {item.notes ? `• Note: ${item.notes}` : ''}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => updateCartItem(item.id, item.quantity - 1)}
                        >
                          <Minus size={13} />
                        </button>
                        <strong style={{ minWidth: 22, textAlign: 'center' }}>{item.quantity}</strong>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => updateCartItem(item.id, item.quantity + 1)}
                        >
                          <Plus size={13} />
                        </button>
                      </div>

                      <div style={{ minWidth: 75, textAlign: 'right', fontWeight: 700 }}>
                        ₹{Number(item.line_total).toFixed(2)}
                      </div>

                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ color: 'var(--danger)' }}
                        onClick={() => removeCartItem(item.id)}
                        title="Remove"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ))}

              <div>
                <button type="button" className="btn btn-outline btn-sm" onClick={clearCart}>
                  Clear Cart
                </button>
              </div>
            </div>

            <form className="card" onSubmit={handleCheckout}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.9rem' }}>Order Summary</h2>

              <div className="alert alert-info" style={{ fontSize: '0.82rem' }}>
                This checkout will automatically split into <strong>{cart.vendor_count}</strong> vendor order(s) under one parent receipt.
              </div>

              <div className="form-group">
                <label className="form-label">Payment Method (Simulation)</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      padding: '0.7rem',
                      border: `1.5px solid ${paymentMethod === 'DEMO_ONLINE' ? 'var(--orange-500)' : 'var(--border-light)'}`,
                      borderRadius: 8,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value="DEMO_ONLINE"
                      checked={paymentMethod === 'DEMO_ONLINE'}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    />
                    <CreditCard size={18} color="var(--orange-600)" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Demo Online Payment</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--slate-500)' }}>
                        Instant simulated confirmation (no real card charged)
                      </div>
                    </div>
                  </label>

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.6rem',
                      padding: '0.7rem',
                      border: `1.5px solid ${paymentMethod === 'CASH_ON_PICKUP' ? 'var(--orange-500)' : 'var(--border-light)'}`,
                      borderRadius: 8,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value="CASH_ON_PICKUP"
                      checked={paymentMethod === 'CASH_ON_PICKUP'}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    />
                    <Wallet size={18} color="var(--navy-700)" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Cash on Pickup</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--slate-500)' }}>
                        Pay when collecting from stall counters
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Pickup Notes</label>
                <textarea
                  rows={2}
                  className="form-control"
                  placeholder="Optional instructions for stalls..."
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                />
              </div>

              <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '0.85rem', marginBottom: '1rem', fontSize: '0.92rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span>Subtotal</span>
                  <span>₹{Number(cart.subtotal).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span>GST (5%)</span>
                  <span>₹{Number(cart.tax_amount).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.15rem', fontWeight: 800 }}>
                  <span>Grand Total</span>
                  <span style={{ color: 'var(--orange-600)' }}>₹{Number(cart.grand_total).toFixed(2)}</span>
                </div>
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
                {submitting ? 'Processing Order...' : `Place Multi-Vendor Order • ₹${Number(cart.grand_total).toFixed(2)}`}
              </button>
            </form>
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
