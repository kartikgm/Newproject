import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { notificationApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const res = await notificationApi.list();
      setItems(res.data.items || []);
      setUnread(res.data.unread_count || 0);
    } catch {
      // Ignore polling error
    }
  };

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 20000);
    return () => clearInterval(timer);
  }, [user]);

  const handleMarkRead = async (id) => {
    await notificationApi.markRead(id);
    fetchNotifications();
  };

  const handleReadAll = async () => {
    await notificationApi.markAllRead();
    fetchNotifications();
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        style={{
          position: 'relative',
          background: 'rgba(255,255,255,0.08)',
          borderColor: 'rgba(255,255,255,0.16)',
          color: 'inherit',
          padding: '0.45rem 0.65rem',
        }}
        onClick={() => {
          setOpen((v) => !v);
          if (!open) fetchNotifications();
        }}
        title="Notifications"
      >
        <Bell size={18} />
        {unread > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -5,
              right: -5,
              background: 'var(--orange-500)',
              color: '#fff',
              borderRadius: '999px',
              fontSize: '0.68rem',
              fontWeight: 700,
              minWidth: 18,
              height: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 4px',
            }}
          >
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="card"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 8px)',
            width: 330,
            maxHeight: 380,
            overflowY: 'auto',
            zIndex: 70,
            padding: '0.85rem',
            color: 'var(--navy-900)',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <strong style={{ fontSize: '0.92rem' }}>Notifications ({unread} unread)</strong>
            {unread > 0 && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleReadAll}
                style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
              >
                <CheckCheck size={14} /> Mark all
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p style={{ fontSize: '0.85rem', color: 'var(--slate-500)', textAlign: 'center', padding: '1.25rem 0' }}>
              No notifications yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.is_read && handleMarkRead(n.id)}
                  style={{
                    padding: '0.6rem 0.7rem',
                    borderRadius: 8,
                    background: n.is_read ? 'var(--bg-soft)' : 'var(--orange-50)',
                    border: `1px solid ${n.is_read ? 'var(--border-light)' : 'var(--orange-100)'}`,
                    cursor: n.is_read ? 'default' : 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{n.title}</div>
                  <div style={{ fontSize: '0.79rem', color: 'var(--navy-700)', marginTop: 2 }}>{n.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
