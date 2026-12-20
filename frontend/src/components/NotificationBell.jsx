import React, { useCallback, useEffect, useState } from "react";
import { notificationService } from "../services/notificationService";
import { formatDateTime } from "../utils/format";

export default function NotificationBell({ portal, variant = "light" }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await notificationService.list(portal, { per_page: 8 });
      setItems(data.items || []);
      setUnread(data.unread_count || 0);
    } catch {
      // ignore transient errors in header bell
    }
  }, [portal]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 25000);
    return () => clearInterval(timer);
  }, [load]);

  const handleMarkAll = async () => {
    await notificationService.markAllRead(portal);
    await load();
  };

  const handleMarkOne = async (id) => {
    await notificationService.markRead(portal, id);
    await load();
  };

  const btnCls =
    variant === "dark"
      ? "btn btn-sm btn-outline-light position-relative d-inline-flex align-items-center gap-1"
      : "btn btn-sm sfc-btn-outline-clean position-relative d-inline-flex align-items-center gap-1";

  return (
    <div className="position-relative">
      <button type="button" className={btnCls} onClick={() => setOpen((o) => !o)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        <span className="d-none d-sm-inline">Alerts</span>
        {unread > 0 && (
          <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="card shadow-lg position-absolute end-0 mt-2 border"
          style={{ width: 330, zIndex: 1050, borderRadius: "0.85rem" }}
        >
          <div className="card-header bg-white d-flex justify-content-between align-items-center py-2 px-3">
            <span className="fw-bold small text-dark">Notifications</span>
            {unread > 0 && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                onClick={handleMarkAll}
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="list-group list-group-flush" style={{ maxHeight: 300, overflowY: "auto" }}>
            {items.length === 0 ? (
              <div className="p-4 text-center text-muted small">No notifications yet.</div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => !n.is_read && handleMarkOne(n.id)}
                  className={`list-group-item list-group-item-action text-start py-2 px-3 ${
                    n.is_read ? "bg-white" : "bg-warning-subtle"
                  }`}
                >
                  <div className="fw-semibold small text-dark">{n.title}</div>
                  <div className="text-muted" style={{ fontSize: "0.78rem" }}>
                    {n.message}
                  </div>
                  <div className="text-secondary mt-1" style={{ fontSize: "0.7rem" }}>
                    {formatDateTime(n.created_at)}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
