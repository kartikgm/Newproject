import React from 'react';

export function StatusBadge({ status }) {
  const normalized = (status || 'PENDING').toLowerCase();
  return <span className={`badge badge-${normalized}`}>{status}</span>;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmVariant = 'btn-danger',
  onConfirm,
  onCancel,
  busy = false,
}) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel" style={{ maxWidth: 430 }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>{title}</h3>
        <p style={{ color: 'var(--slate-500)', fontSize: '0.93rem', marginBottom: '1.25rem' }}>{message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
          <button type="button" className="btn btn-outline" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={`btn ${confirmVariant}`} onClick={onConfirm} disabled={busy}>
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--slate-500)' }}>
      <div className="spinner" />
      <p style={{ marginTop: '0.85rem', fontSize: '0.9rem', fontWeight: 500 }}>{message}</p>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="empty-state">
      {Icon && (
        <div style={{ display: 'inline-flex', padding: '0.85rem', borderRadius: '50%', background: 'var(--bg-grey)', marginBottom: '0.8rem' }}>
          <Icon size={28} color="var(--slate-500)" />
        </div>
      )}
      <h4 style={{ color: 'var(--navy-900)', fontWeight: 700, marginBottom: '0.3rem' }}>{title}</h4>
      <p style={{ fontSize: '0.9rem', maxWidth: 420, margin: '0 auto 1rem' }}>{description}</p>
      {action}
    </div>
  );
}
