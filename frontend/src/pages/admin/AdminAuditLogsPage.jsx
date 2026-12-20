import React, { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatDateTime } from "../../utils/format";

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    adminService
      .getAuditLogs({ per_page: 50 })
      .then((res) => setLogs(res.data || []))
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading security audit logs..." />;
  if (error) return <div className="alert alert-danger">{error}</div>;

  return (
    <div>
      <h3 className="fw-bold mb-1">Security & Audit Logs</h3>
      <p className="text-muted small mb-4">Immutable audit trail of logins, approvals, role enforcement, and order actions</p>

      {logs.length === 0 ? (
        <EmptyState title="No audit events yet" description="Actions performed across portals are recorded here." />
      ) : (
        <div className="sfc-card overflow-hidden">
          <div className="table-responsive">
            <table className="table table-sm table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Role</th>
                  <th>Resource</th>
                  <th>IP</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="fw-semibold small">{l.action}</td>
                    <td className="small">{l.actor_email || "—"}</td>
                    <td className="small text-muted">{l.actor_role || "—"}</td>
                    <td className="small">{l.resource_type} #{l.resource_id || "—"}</td>
                    <td className="small text-muted">{l.ip_address || "—"}</td>
                    <td className="small text-muted">{formatDateTime(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
