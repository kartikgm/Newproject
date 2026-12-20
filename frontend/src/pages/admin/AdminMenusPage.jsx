import React, { useCallback, useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatCurrency } from "../../utils/format";

export default function AdminMenusPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await adminService.getMenuItems({ per_page: 60 });
      setItems(res.data || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (item) => {
    try {
      await adminService.toggleMenuItemAvailability(item.id, !item.is_available);
      await load();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  if (loading) return <LoadingSpinner label="Loading platform menus..." />;

  return (
    <div>
      <h3 className="fw-bold mb-1">Menu Monitoring</h3>
      <p className="text-muted small mb-4">Monitor all vendor menu items across the food court</p>
      <ToastBanner alert={alert} onClose={() => setAlert(null)} />
      {items.length === 0 ? (
        <EmptyState title="No menu items yet" description="Menu items published by vendors appear here." />
      ) : (
        <div className="sfc-card overflow-hidden">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Item</th>
                <th>Vendor</th>
                <th>Category</th>
                <th>Price</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((m) => (
                <tr key={m.id}>
                  <td className="fw-semibold">{m.name}</td>
                  <td>{m.vendor_name}</td>
                  <td className="small text-muted">{m.category_name}</td>
                  <td>{formatCurrency(m.price)}</td>
                  <td>
                    <span className={`badge ${m.is_available ? "bg-success" : "bg-secondary"}`}>
                      {m.is_available ? "Available" : "Paused"}
                    </span>
                  </td>
                  <td>
                    <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => toggle(m)}>
                      {m.is_available ? "Pause" : "Enable"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
