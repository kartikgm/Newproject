import React, { useCallback, useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatDateTime } from "../../utils/format";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);
  const [form, setForm] = useState({ setting_key: "", setting_value: "", description: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await adminService.getSettings();
      setSettings(data || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setAlert(null);
    try {
      await adminService.saveSetting(form);
      setForm({ setting_key: "", setting_value: "", description: "" });
      setAlert({ type: "success", message: "Platform setting saved." });
      await load();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading platform settings..." />;

  return (
    <div>
      <h3 className="fw-bold mb-1">System Settings</h3>
      <p className="text-muted small mb-4">Manage persisted food court platform configuration key-values</p>
      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="row g-4">
        <div className="col-lg-4">
          <form className="sfc-card p-4" onSubmit={handleSave}>
            <h5 className="fw-bold mb-3">Save Setting</h5>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Setting Key</label>
              <input type="text" className="form-control" required placeholder="e.g., food_court_name" value={form.setting_key} onChange={(e) => setForm({ ...form, setting_key: e.target.value })} />
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Value</label>
              <input type="text" className="form-control" required value={form.setting_value} onChange={(e) => setForm({ ...form, setting_value: e.target.value })} />
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Description</label>
              <input type="text" className="form-control" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <button type="submit" className="btn sfc-btn-accent w-100" disabled={saving}>
              {saving ? "Saving..." : "Save Setting"}
            </button>
          </form>
        </div>

        <div className="col-lg-8">
          {settings.length === 0 ? (
            <EmptyState title="No platform settings configured" description="Add configuration key-values using the form." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <table className="table mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Key</th>
                    <th>Value</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {settings.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="fw-bold small">{s.setting_key}</div>
                        <div className="small text-muted">{s.description || "—"}</div>
                      </td>
                      <td className="small">{s.setting_value}</td>
                      <td className="small text-muted">{formatDateTime(s.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
