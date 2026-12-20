import React, { useEffect, useState } from "react";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { customerService } from "../../services/customerService";
import { extractErrorMessage } from "../../utils/format";

export default function CustomerProfilePage() {
  const [form, setForm] = useState({ full_name: "", phone: "", preferred_pickup_note: "" });
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    customerService
      .getProfile()
      .then((res) => {
        setEmail(res.user?.email || "");
        setForm({
          full_name: res.user?.full_name || "",
          phone: res.user?.phone || "",
          preferred_pickup_note: res.profile?.preferred_pickup_note || "",
        });
      })
      .catch((err) => setAlert({ type: "error", message: extractErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setAlert(null);
    try {
      await customerService.updateProfile(form);
      setAlert({ type: "success", message: "Customer profile updated." });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading profile..." />;

  return (
    <div style={{ maxWidth: 620 }}>
      <h3 className="fw-bold mb-1">My Profile</h3>
      <p className="text-muted small mb-4">Manage your contact details and default pickup preferences</p>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <form className="sfc-card p-4" onSubmit={handleSave}>
        <div className="mb-3">
          <label className="form-label small fw-semibold">Email Address</label>
          <input type="email" className="form-control" value={email} disabled />
        </div>
        <div className="mb-3">
          <label className="form-label small fw-semibold">Full Name</label>
          <input
            type="text"
            className="form-control"
            required
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
        </div>
        <div className="mb-3">
          <label className="form-label small fw-semibold">Phone</label>
          <input
            type="text"
            className="form-control"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        <div className="mb-4">
          <label className="form-label small fw-semibold">Preferred Pickup Note</label>
          <input
            type="text"
            className="form-control"
            placeholder="e.g., No cutlery needed"
            value={form.preferred_pickup_note}
            onChange={(e) => setForm({ ...form, preferred_pickup_note: e.target.value })}
          />
        </div>
        <button type="submit" className="btn sfc-btn-accent" disabled={saving}>
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </div>
  );
}
