import React from 'react';
import { Printer, X } from 'lucide-react';
import { StatusBadge } from './CommonUI';

export default function InvoiceModal({ invoice, onClose }) {
  if (!invoice) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel" style={{ maxWidth: 680 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Tax Invoice</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--slate-500)' }}>{invoice.invoice_number}</p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
              <Printer size={15} /> Print
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div
          style={{
            background: 'var(--bg-soft)',
            padding: '0.95rem 1rem',
            borderRadius: 10,
            border: '1px solid var(--border-light)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '0.75rem',
            marginBottom: '1rem',
            fontSize: '0.86rem',
          }}
        >
          <div>
            <div style={{ color: 'var(--slate-500)' }}>Customer</div>
            <strong>{invoice.customer?.name}</strong>
            <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>{invoice.customer?.email}</div>
          </div>
          <div>
            <div style={{ color: 'var(--slate-500)' }}>Order & Pickup Token</div>
            <strong>{invoice.order_number}</strong>
            <div>
              Token: <strong style={{ color: 'var(--orange-600)' }}>#{invoice.pickup_token}</strong>
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--slate-500)' }}>Payment</div>
            <div style={{ fontWeight: 600 }}>{invoice.payment_method}</div>
            <StatusBadge status={invoice.payment_status} />
          </div>
        </div>

        {invoice.vendor_breakdowns?.map((vb) => (
          <div
            key={vb.vendor_order_number}
            style={{
              border: '1px solid var(--border-light)',
              borderRadius: 10,
              padding: '0.85rem',
              marginBottom: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <div>
                <strong>{vb.vendor_name}</strong>{' '}
                <span style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>({vb.stall_number})</span>
              </div>
              <StatusBadge status={vb.status} />
            </div>
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Unit Price</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {vb.items.map((it) => (
                  <tr key={it.id}>
                    <td>{it.item_name}</td>
                    <td>{it.quantity}</td>
                    <td>₹{it.unit_price.toFixed(2)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>₹{it.line_total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        <div style={{ borderTop: '2px solid var(--border-light)', paddingTop: '0.85rem', fontSize: '0.92rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span>Items Subtotal</span>
            <span>₹{invoice.subtotal?.toFixed(2)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span>GST (5%)</span>
            <span>₹{invoice.tax_amount?.toFixed(2)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.12rem', fontWeight: 800 }}>
            <span>Grand Total</span>
            <span style={{ color: 'var(--orange-600)' }}>₹{invoice.grand_total?.toFixed(2)}</span>
          </div>
        </div>

        <p style={{ marginTop: '0.85rem', fontSize: '0.78rem', color: 'var(--slate-500)', textAlign: 'center' }}>
          {invoice.disclaimer}
        </p>
      </div>
    </div>
  );
}
