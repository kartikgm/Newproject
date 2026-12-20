import React, { useState } from 'react';
import { Clock, Plus, Minus, ShoppingBag, Store, X } from 'lucide-react';

const FALLBACK_FOOD_IMG =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80';

export default function FoodDetailModal({ item, onClose, onAddToCart, adding }) {
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');

  if (!item) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ position: 'relative' }}>
          <img
            src={item.image_url || FALLBACK_FOOD_IMG}
            alt={item.name}
            style={{ width: '100%', height: 220, objectFit: 'cover', display: 'block' }}
          />
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
            style={{
              position: 'absolute',
              top: 12,
              right: 12,
              background: 'rgba(255,255,255,0.92)',
              borderRadius: '50%',
              padding: '0.4rem',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1.35rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.35rem' }}>
            <span className={`veg-dot ${item.is_veg ? '' : 'non-veg'}`} />
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--orange-600)' }}>
              {item.category_name}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>{item.name}</h2>
            <span style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--navy-900)' }}>
              ₹{Number(item.price).toFixed(2)}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '1rem',
              fontSize: '0.84rem',
              color: 'var(--slate-500)',
              marginTop: '0.4rem',
              marginBottom: '0.85rem',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Store size={14} /> {item.vendor_name} ({item.vendor_stall})
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={14} /> ~{item.prep_time_mins} mins
            </span>
          </div>

          <p style={{ color: 'var(--navy-600)', fontSize: '0.92rem', marginBottom: '1rem' }}>
            {item.description || 'Prepared fresh at our food court stall.'}
          </p>

          <div className="form-group">
            <label className="form-label">Special Instructions (Optional)</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g., Less spicy, extra sauce, no onions"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', marginTop: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', border: '1px solid var(--border-light)', borderRadius: 8, padding: '0.25rem' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ border: 'none' }}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
              >
                <Minus size={15} />
              </button>
              <strong style={{ minWidth: 26, textAlign: 'center' }}>{qty}</strong>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ border: 'none' }}
                onClick={() => setQty((q) => q + 1)}
              >
                <Plus size={15} />
              </button>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={adding || !item.is_available}
              onClick={() => onAddToCart(item.id, qty, notes)}
            >
              <ShoppingBag size={17} />
              {item.is_available
                ? adding
                  ? 'Adding...'
                  : `Add to Cart • ₹${(Number(item.price) * qty).toFixed(2)}`
                : 'Currently Unavailable'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
