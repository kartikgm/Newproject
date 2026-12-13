import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, FileText, RefreshCw, XCircle } from 'lucide-react';
import CustomerLayout from '../layouts/CustomerLayout';
import InvoiceModal from '../components/InvoiceModal';
import { ConfirmDialog, EmptyState, LoadingState, StatusBadge } from '../components/CommonUI';
import { orderApi } from '../services/api';

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await orderApi.listOrders();
      setOrders(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to fetch orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const handleOpenInvoice = async (orderId) => {
    try {
      const res = await orderApi.getInvoice(orderId);
      setInvoice(res.data);
    } catch (err) {
      setError(err.message || 'Failed to load invoice');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await orderApi.updateStatus(cancelTarget.id, { status: 'CANCELLED', note: 'Cancelled by customer' });
      setCancelTarget(null);
      await loadOrders();
    } catch (err) {
      setError(err.message || 'Unable to cancel vendor order');
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>My Orders & Live Tracking</h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--slate-500)' }}>
              Track individual stall preparation statuses, view timestamps, and download invoices.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadOrders}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <LoadingState message="Loading your order history..." />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No orders yet"
            description="Your food court orders will appear here with real-time stall preparation progress."
            action={
              <Link to="/" className="btn btn-primary">
                Explore Menu
              </Link>
            }
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {orders.map((order) => (
              <div key={order.id} className="card">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.75rem',
                    borderBottom: '1px solid var(--border-light)',
                    paddingBottom: '0.85rem',
                    marginBottom: '0.9rem',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.05rem' }}>{order.order_number}</strong>
                      <StatusBadge status={order.overall_status} />
                      <StatusBadge status={order.payment_status} />
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--slate-500)', marginTop: 3 }}>
                      Placed: {new Date(order.created_at).toLocaleString()} • Pickup Token:{' '}
                      <strong style={{ color: 'var(--orange-600)' }}>#{order.pickup_token}</strong> •{' '}
                      {order.payment_method}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.76rem', color: 'var(--slate-500)' }}>Grand Total</div>
                      <strong style={{ fontSize: '1.15rem' }}>₹{Number(order.grand_total).toFixed(2)}</strong>
                    </div>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => handleOpenInvoice(order.id)}>
                      <FileText size={15} /> Invoice
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.85rem' }}>
                  {order.vendor_orders?.map((vo) => {
                    const canCancel = ['PENDING', 'CONFIRMED'].includes(vo.status);
                    return (
                      <div
                        key={vo.id}
                        style={{
                          border: '1px solid var(--border-light)',
                          borderRadius: 10,
                          padding: '0.9rem',
                          background: 'var(--bg-soft)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                          <div>
                            <strong>{vo.vendor_name}</strong>{' '}
                            <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>({vo.vendor_stall})</span>
                            <div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>{vo.vendor_order_number}</div>
                          </div>
                          <StatusBadge status={vo.status} />
                        </div>

                        <ul style={{ listStyle: 'none', fontSize: '0.86rem', marginBottom: '0.65rem' }}>
                          {vo.items.map((it) => (
                            <li key={it.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                              <span>
                                {it.quantity}× {it.item_name}
                              </span>
                              <strong>₹{Number(it.line_total).toFixed(2)}</strong>
                            </li>
                          ))}
                        </ul>

                        {vo.status_history?.length > 0 && (
                          <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: '0.5rem', fontSize: '0.76rem', color: 'var(--slate-500)' }}>
                            <strong style={{ color: 'var(--navy-700)' }}>Timeline:</strong>
                            {vo.status_history.map((h) => (
                              <div key={h.id}>
                                • {h.to_status} ({new Date(h.created_at).toLocaleTimeString()}) — {h.note}
                              </div>
                            ))}
                          </div>
                        )}

                        {canCancel && (
                          <div style={{ marginTop: '0.6rem', textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ color: 'var(--danger)', borderColor: '#fecaca' }}
                              onClick={() => setCancelTarget(vo)}
                            >
                              <XCircle size={14} /> Cancel Stall Order
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <InvoiceModal invoice={invoice} onClose={() => setInvoice(null)} />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Vendor Sub-Order?"
        message={`Cancel ${cancelTarget?.vendor_order_number} from ${cancelTarget?.vendor_name}? Paid amounts will be marked as refunded in simulation.`}
        confirmLabel="Yes, Cancel Order"
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
        busy={cancelling}
      />
    </CustomerLayout>
  );
}
