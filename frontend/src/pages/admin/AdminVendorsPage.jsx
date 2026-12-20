import React, { useCallback, useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import PasswordInput from "../../components/PasswordInput";
import StatusBadge from "../../components/StatusBadge";
import ToastBanner from "../../components/ToastBanner";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatDateTime } from "../../utils/format";

export default function AdminVendorsPage() {
  const [vendors, setVendors] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    stall_name: "",
    cuisine_type: "",
    stall_number: "",
    description: "",
  });
  const [creating, setCreating] = useState(false);

  const loadVendors = useCallback(async () => {
    try {
      const res = await adminService.getVendors({ status: statusFilter || undefined, per_page: 50 });
      setVendors(res.data || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadVendors();
  }, [loadVendors]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setAlert(null);
    try {
      await adminService.createVendor(form);
      setForm({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        stall_name: "",
        cuisine_type: "",
        stall_number: "",
        description: "",
      });
      setAlert({ type: "success", message: "Vendor stall and owner account created & approved." });
      await loadVendors();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setCreating(false);
    }
  };

  const handleApprove = async (id) => {
    try {
      await adminService.approveVendor(id);
      setAlert({ type: "success", message: "Vendor approved and activated." });
      await loadVendors();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const handleReject = async (id) => {
    try {
      await adminService.rejectVendor(id, "Rejected by Food Court Admin");
      setAlert({ type: "success", message: "Vendor application rejected." });
      await loadVendors();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const handleSuspend = async (id, nextStatus) => {
    try {
      await adminService.updateVendorStatus(id, nextStatus);
      setAlert({ type: "success", message: `Vendor status changed to ${nextStatus}.` });
      await loadVendors();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  if (loading) return <LoadingSpinner label="Loading vendors..." />;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h3 className="fw-bold mb-1">Vendor Management & Approvals</h3>
          <p className="text-muted small mb-0">Review pending stall onboarding requests or onboard approved vendors</p>
        </div>
        <select
          className="form-select form-select-sm"
          style={{ width: 180 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="PENDING">PENDING</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REJECTED">REJECTED</option>
          <option value="SUSPENDED">SUSPENDED</option>
        </select>
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="row g-4">
        <div className="col-lg-4">
          <form className="sfc-card p-4" onSubmit={handleCreate}>
            <h5 className="fw-bold mb-3">Onboard Approved Vendor</h5>
            <div className="mb-2">
              <label className="form-label small fw-semibold">Stall Name</label>
              <input type="text" className="form-control form-control-sm" required value={form.stall_name} onChange={(e) => setForm({ ...form, stall_name: e.target.value })} />
            </div>
            <div className="row g-2 mb-2">
              <div className="col-6">
                <label className="form-label small fw-semibold">Cuisine</label>
                <input type="text" className="form-control form-control-sm" value={form.cuisine_type} onChange={(e) => setForm({ ...form, cuisine_type: e.target.value })} />
              </div>
              <div className="col-6">
                <label className="form-label small fw-semibold">Stall #</label>
                <input type="text" className="form-control form-control-sm" value={form.stall_number} onChange={(e) => setForm({ ...form, stall_number: e.target.value })} />
              </div>
            </div>
            <div className="mb-2">
              <label className="form-label small fw-semibold">Owner Full Name</label>
              <input type="text" className="form-control form-control-sm" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div className="mb-2">
              <label className="form-label small fw-semibold">Owner Email</label>
              <input type="email" className="form-control form-control-sm" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="mb-2">
              <label className="form-label small fw-semibold">Phone</label>
              <input type="text" className="form-control form-control-sm" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="admin-v-pass">Temporary Password</label>
              <PasswordInput
                id="admin-v-pass"
                size="sm"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <button type="submit" className="btn sfc-btn-accent btn-sm w-100" disabled={creating}>
              {creating ? "Creating..." : "Create & Approve Vendor"}
            </button>
          </form>
        </div>

        <div className="col-lg-8">
          {vendors.length === 0 ? (
            <EmptyState title="No vendors found" description="Approved or pending vendor applications will appear here." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Stall</th>
                      <th>Contact</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendors.map((v) => (
                      <tr key={v.id}>
                        <td>
                          <div className="fw-bold">{v.stall_name}</div>
                          <div className="small text-muted">{v.cuisine_type || "—"} • {v.stall_number || "No #"}</div>
                        </td>
                        <td className="small">{v.contact_email}</td>
                        <td><StatusBadge status={v.approval_status} /></td>
                        <td className="small text-muted">{formatDateTime(v.created_at)}</td>
                        <td>
                          <div className="d-flex gap-1">
                            {v.approval_status === "PENDING" && (
                              <>
                                <button type="button" className="btn btn-sm btn-success" onClick={() => handleApprove(v.id)}>
                                  Approve
                                </button>
                                <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleReject(v.id)}>
                                  Reject
                                </button>
                              </>
                            )}
                            {v.approval_status === "APPROVED" && (
                              <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleSuspend(v.id, "SUSPENDED")}>
                                Deactivate
                              </button>
                            )}
                            {v.approval_status === "SUSPENDED" && (
                              <button type="button" className="btn btn-sm btn-outline-success" onClick={() => handleSuspend(v.id, "APPROVED")}>
                                Activate
                              </button>
                            )}
                            {v.approval_status === "REJECTED" && (
                              <button type="button" className="btn btn-sm btn-outline-success" onClick={() => handleApprove(v.id)}>
                                Approve
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
