import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import { IconShield, IconStore, IconUsers } from "../../components/Icons";
import LoadingSpinner from "../../components/LoadingSpinner";
import StatusBadge from "../../components/StatusBadge";
import ToastBanner from "../../components/ToastBanner";
import { usePortalAuth } from "../../contexts/AuthContext";
import { adminService } from "../../services/adminService";
import { PORTALS } from "../../services/apiClient";
import { extractErrorMessage, formatDateTime } from "../../utils/format";

const ROLE_LABELS = {
  ADMIN: { label: "Admin", cls: "bg-danger-subtle text-danger-emphasis border border-danger-subtle" },
  VENDOR: { label: "Vendor", cls: "bg-dark text-white" },
  CUSTOMER: { label: "Customer", cls: "bg-warning-subtle text-warning-emphasis border border-warning-subtle" },
};

export default function AdminUsersPage() {
  const { user: currentAdmin } = usePortalAuth(PORTALS.ADMIN);
  const [summary, setSummary] = useState(null);
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [alert, setAlert] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [sumRes, usersRes] = await Promise.all([
        adminService.getUsersSummary(),
        adminService.getUsers({
          role: roleFilter || undefined,
          status: statusFilter || undefined,
          search: search.trim() || undefined,
          per_page: 100,
        }),
      ]);
      setSummary(sumRes);
      setUsers(usersRes.data || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err, "Could not load registered users.") });
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusChange = async (targetUser, nextStatus) => {
    setUpdatingId(targetUser.id);
    setAlert(null);
    try {
      await adminService.updateUserStatus(targetUser.id, nextStatus);
      setAlert({
        type: "success",
        message: `${targetUser.full_name} (${targetUser.email}) updated to ${nextStatus}.`,
      });
      await loadData();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) return <LoadingSpinner label="Loading accounts..." />;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h3 className="fw-bold mb-1">All Accounts</h3>
          <p className="text-muted small mb-0">
            Live account counts and access controls for Admin, Vendor, and Customer accounts
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link to="/admin/vendors" className="btn sfc-btn-accent btn-sm px-3">
            Manage Vendors
          </Link>
          <Link to="/admin/customers" className="btn btn-sm sfc-btn-outline-clean px-3">
            Manage Customers
          </Link>
        </div>
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="row g-3 mb-4">
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Admins</span>
              <span className="text-danger"><IconShield size={16} /></span>
            </div>
            <div className="fs-2 fw-bold mt-2">{summary?.total_admins ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Vendors</span>
              <IconStore size={16} />
            </div>
            <div className="fs-2 fw-bold mt-2">{summary?.total_vendor_accounts ?? 0}</div>
            <div className="small text-muted">{summary?.pending_vendors ?? 0} pending</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Customers</span>
              <IconUsers size={16} />
            </div>
            <div className="fs-2 fw-bold mt-2">{summary?.total_customers ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Active</span>
              <span className="text-success"><IconUsers size={16} /></span>
            </div>
            <div className="fs-2 fw-bold text-success mt-2">{summary?.active_accounts ?? 0}</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl">
          <div className="sfc-stat-card h-100">
            <div className="d-flex justify-content-between align-items-center text-muted small">
              <span>Blocked / Rej.</span>
              <span className="text-danger"><IconUsers size={16} /></span>
            </div>
            <div className="fs-2 fw-bold text-danger mt-2">
              {(summary?.blocked_accounts ?? 0) + (summary?.rejected_accounts ?? 0)}
            </div>
          </div>
        </div>
      </div>

      <div className="sfc-card p-3 mb-4 d-flex flex-wrap gap-2 align-items-center justify-content-between">
        <div className="d-flex flex-wrap gap-2">
          <select
            className="form-select form-select-sm"
            style={{ width: 160 }}
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
          >
            <option value="">All Roles</option>
            <option value="ADMIN">Admin</option>
            <option value="VENDOR">Vendor</option>
            <option value="CUSTOMER">Customer</option>
          </select>
          <select
            className="form-select form-select-sm"
            style={{ width: 160 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="blocked">Blocked</option>
            <option value="rejected">Rejected</option>
          </select>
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

      {users.length === 0 ? (
        <EmptyState title="No users found" description="Try clearing the filters or searching a different term." />
      ) : (
        <div className="sfc-card overflow-hidden">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Vendor Stall</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const roleInfo = ROLE_LABELS[u.role] || { label: u.role, cls: "bg-light text-dark border" };
                  const isSelf = currentAdmin?.id === u.id;
                  const busy = updatingId === u.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="fw-semibold">{u.full_name}</div>
                        {u.phone && <div className="small text-muted">{u.phone}</div>}
                      </td>
                      <td className="small">{u.email}</td>
                      <td>
                        <span className={`badge rounded-pill px-2 py-1 fw-semibold ${roleInfo.cls}`}>
                          {roleInfo.label}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="small text-muted">
                        {u.vendor_name ? <span className="text-dark fw-semibold">{u.vendor_name}</span> : "—"}
                      </td>
                      <td className="small text-muted">{formatDateTime(u.created_at)}</td>
                      <td>
                        {isSelf ? (
                          <span className="small text-muted">Current Admin</span>
                        ) : (
                          <div className="d-flex flex-wrap gap-1">
                            {u.status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success"
                                  disabled={busy}
                                  onClick={() => handleStatusChange(u, "active")}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger"
                                  disabled={busy}
                                  onClick={() => handleStatusChange(u, "rejected")}
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {u.status === "active" && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                disabled={busy}
                                onClick={() => handleStatusChange(u, "blocked")}
                              >
                                Block
                              </button>
                            )}
                            {(u.status === "blocked" || u.status === "rejected") && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success"
                                disabled={busy}
                                onClick={() => handleStatusChange(u, "active")}
                              >
                                Activate
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
