import React, { useEffect, useState } from "react";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { vendorService } from "../../services/vendorService";
import { extractErrorMessage, resolveMediaUrl } from "../../utils/format";

export default function VendorProfilePage() {
  const [vendor, setVendor] = useState(null);
  const [form, setForm] = useState({
    cuisine_type: "",
    stall_number: "",
    contact_phone: "",
    description: "",
    is_open: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    vendorService
      .getProfile()
      .then((res) => {
        setVendor(res.vendor);
        setForm({
          cuisine_type: res.vendor?.cuisine_type || "",
          stall_number: res.vendor?.stall_number || "",
          contact_phone: res.vendor?.contact_phone || "",
          description: res.vendor?.description || "",
          is_open: Boolean(res.vendor?.is_open),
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
      const updated = await vendorService.updateProfile(form);
      setVendor(updated);
      setAlert({ type: "success", message: "Vendor stall profile saved." });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (file) => {
    if (!file) return;
    try {
      const updated = await vendorService.uploadLogo(file);
      setVendor(updated);
      setAlert({ type: "success", message: "Stall logo updated." });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  if (loading) return <LoadingSpinner label="Loading stall profile..." />;

  return (
    <div style={{ maxWidth: 680 }}>
      <h3 className="fw-bold mb-1">Stall Profile & Storefront</h3>
      <p className="text-muted small mb-4">Control stall hours, description, and logo</p>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="sfc-card p-4 mb-4 d-flex align-items-center gap-3">
        {vendor?.logo_url ? (
          <img
            src={resolveMediaUrl(vendor.logo_url)}
            alt={vendor.stall_name}
            className="rounded-3 object-fit-cover"
            style={{ width: 84, height: 84 }}
          />
        ) : (
          <div
            className="rounded-3 bg-light d-flex align-items-center justify-content-center text-muted small"
            style={{ width: 84, height: 84 }}
          >
            No Logo
          </div>
        )}
        <div>
          <h5 className="fw-bold mb-1">{vendor?.stall_name}</h5>
          <label className="btn btn-sm btn-outline-dark mb-0">
            Upload Stall Logo
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              hidden
              onChange={(e) => handleLogoUpload(e.target.files?.[0])}
            />
          </label>
        </div>
      </div>

      <form className="sfc-card p-4" onSubmit={handleSave}>
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Cuisine Type</label>
            <input
              type="text"
              className="form-control"
              value={form.cuisine_type}
              onChange={(e) => setForm({ ...form, cuisine_type: e.target.value })}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Stall Number</label>
            <input
              type="text"
              className="form-control"
              value={form.stall_number}
              onChange={(e) => setForm({ ...form, stall_number: e.target.value })}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Phone</label>
            <input
              type="text"
              className="form-control"
              value={form.contact_phone}
              onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
            />
          </div>
          <div className="col-12">
            <label className="form-label small fw-semibold">Description</label>
            <textarea
              className="form-control"
              rows="3"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="col-12">
            <div className="form-check form-switch">
              <input
                id="stallOpenSwitch"
                type="checkbox"
                className="form-check-input"
                checked={form.is_open}
                onChange={(e) => setForm({ ...form, is_open: e.target.checked })}
              />
              <label className="form-check-label fw-semibold" htmlFor="stallOpenSwitch">
                Stall is currently OPEN for customer orders
              </label>
            </div>
          </div>
        </div>
        <button type="submit" className="btn sfc-btn-accent mt-4" disabled={saving}>
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </div>
  );
}
