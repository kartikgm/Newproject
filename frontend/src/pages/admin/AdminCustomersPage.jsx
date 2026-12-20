import React, { useCallback, useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatDateTime } from "../../utils/format";

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);

  const loadCustomers = useCallback(async () => {
    try {
      const res = await adminService.getCustomers({ search: search.trim() || undefined, per_page: 50 });
      setCustomers(res.data || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const toggleStatus = async (c) => {
    try {
      await adminService.setCustomerStatus(c.id, !c.is_active);
      await loadCustomers();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  if (loading) return <LoadingSpinner label="Loading customers..." />;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 className="fw-bold mb-1">Customer Management</h3>
          <p className="text-muted small mb-0">View registered customer accounts and manage account access</p>
        </div>
        <input
          type="text"
          className="form-control form-control-sm"
          style={{ width: 260 }}
          placeholder="Search name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {customers.length === 0 ? (
        <EmptyState title="No customers registered" description="Customer accounts appear here after registration." />
      ) : (
        <div className="sfc-card overflow-hidden">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Joined</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <td className="fw-semibold">{c.full_name}</td>
                  <td>{c.email}</td>
                  <td className="small text-muted">{c.phone || "—"}</td>
                  <td className="small text-muted">{formatDateTime(c.created_at)}</td>
                  <td>
                    <span className={`badge ${c.is_active ? "bg-success" : "bg-danger"}`}>
                      {c.is_active ? "Active" : "Suspended"}
                    </span>
                  </td>
                  <td>
                    <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => toggleStatus(c)}>
                      {c.is_active ? "Suspend" : "Activate"}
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
