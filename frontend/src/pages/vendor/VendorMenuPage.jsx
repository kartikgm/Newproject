import React, { useCallback, useEffect, useState } from "react";
import ConfirmDialog from "../../components/ConfirmDialog";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { catalogService } from "../../services/catalogService";
import { vendorService } from "../../services/vendorService";
import { extractErrorMessage, formatCurrency, resolveMediaUrl } from "../../utils/format";

const INITIAL_FORM = {
  name: "",
  main_ingredients: "",
  category_id: "",
  price: "",
  preparation_time_mins: "15",
  description: "",
  is_available: true,
  is_vegetarian: false,
};

export default function VendorMenuPage() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);

  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [menuRes, catRes] = await Promise.all([
        vendorService.getMenu({ per_page: 100 }),
        catalogService.getCategories(),
      ]);
      setItems(menuRes.data || []);
      setCategories(catRes || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setAlert(null);
    try {
      const payload = {
        ...form,
        category_id: Number(form.category_id),
        price: Number(form.price),
        preparation_time_mins: Number(form.preparation_time_mins || 15),
      };
      if (editingId) {
        await vendorService.updateMenuItem(editingId, payload);
        setAlert({ type: "success", message: "Menu item updated." });
      } else {
        await vendorService.createMenuItem(payload);
        setAlert({ type: "success", message: "Menu item added to your stall." });
      }
      setForm(INITIAL_FORM);
      setEditingId(null);
      await loadData();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      main_ingredients: item.main_ingredients || "",
      category_id: String(item.category_id),
      price: String(item.price),
      preparation_time_mins: String(item.preparation_time_mins),
      description: item.description || "",
      is_available: item.is_available,
      is_vegetarian: item.is_vegetarian,
    });
  };

  const handleImageUpload = async (itemId, file) => {
    if (!file) return;
    try {
      await vendorService.uploadMenuImage(itemId, file);
      setAlert({ type: "success", message: "Food image uploaded." });
      await loadData();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const handleToggleAvailable = async (item) => {
    try {
      await vendorService.toggleAvailability(item.id, !item.is_available);
      await loadData();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await vendorService.deleteMenuItem(deleteTarget.id);
      setAlert({ type: "success", message: `"${deleteTarget.name}" removed from menu.` });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading vendor menu..." />;

  return (
    <div>
      <h3 className="fw-bold mb-1">Menu & Availability Management</h3>
      <p className="text-muted small mb-4">Add, edit, upload real food photos, or toggle item availability</p>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="row g-4">
        <div className="col-lg-4">
          <form className="sfc-card p-4" onSubmit={handleSubmit}>
            <h5 className="fw-bold mb-3">{editingId ? "Edit Menu Item" : "Add New Food Item"}</h5>

            {categories.length === 0 && (
              <div className="alert alert-warning small">
                No active food categories exist yet. Ask an Admin to create categories first.
              </div>
            )}

            <div className="mb-3">
              <label className="form-label small fw-semibold">Item Name</label>
              <input
                type="text"
                className="form-control"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">Main Items / Key Highlights</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g., Paneer, Mozzarella (or Chicken, Cheddar)"
                maxLength={200}
                value={form.main_ingredients}
                onChange={(e) => setForm({ ...form, main_ingredients: e.target.value })}
              />
              <div className="form-text">List only key main items to clarify Veg/Non-Veg contents.</div>
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">Category</label>
              <select
                className="form-select"
                required
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              >
                <option value="">Select category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="row g-2 mb-3">
              <div className="col-6">
                <label className="form-label small fw-semibold">Price (INR)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="form-control"
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </div>
              <div className="col-6">
                <label className="form-label small fw-semibold">Prep Mins</label>
                <input
                  type="number"
                  min="1"
                  max="180"
                  className="form-control"
                  value={form.preparation_time_mins}
                  onChange={(e) => setForm({ ...form, preparation_time_mins: e.target.value })}
                />
              </div>
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">Description</label>
              <textarea
                className="form-control"
                rows="2"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="d-flex gap-3 mb-3">
              <div className="form-check">
                <input
                  id="availCheck"
                  type="checkbox"
                  className="form-check-input"
                  checked={form.is_available}
                  onChange={(e) => setForm({ ...form, is_available: e.target.checked })}
                />
                <label className="form-check-label small" htmlFor="availCheck">
                  Available
                </label>
              </div>
              <div className="form-check">
                <input
                  id="vegCheck"
                  type="checkbox"
                  className="form-check-input"
                  checked={form.is_vegetarian}
                  onChange={(e) => setForm({ ...form, is_vegetarian: e.target.checked })}
                />
                <label className="form-check-label small" htmlFor="vegCheck">
                  Vegetarian
                </label>
              </div>
            </div>

            <div className="d-flex gap-2">
              <button
                type="submit"
                className="btn sfc-btn-accent flex-grow-1"
                disabled={saving || categories.length === 0}
              >
                {saving ? "Saving..." : editingId ? "Update Item" : "Add Item"}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => {
                    setEditingId(null);
                    setForm(INITIAL_FORM);
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="col-lg-8">
          {items.length === 0 ? (
            <EmptyState
              title="No menu items yet"
              description="Use the form on the left to add your stall's first food item."
            />
          ) : (
            <div className="row g-3">
              {items.map((item) => (
                <div className="col-md-6" key={item.id}>
                  <div className="sfc-card h-100 d-flex flex-column">
                    {item.image_url ? (
                      <img
                        src={resolveMediaUrl(item.image_url)}
                        alt={item.name}
                        className="sfc-food-img"
                      />
                    ) : (
                      <div className="sfc-food-placeholder">No photo uploaded</div>
                    )}
                    <div className="p-3 d-flex flex-column flex-grow-1">
                      <div className="d-flex justify-content-between align-items-start mb-1">
                        <h6 className="fw-bold mb-0">{item.name}</h6>
                        <span className="fw-bold">{formatCurrency(item.price)}</span>
                      </div>
                      <div className="small text-muted mb-2">
                        {item.category_name} • {item.preparation_time_mins} mins
                      </div>
                      <div className="mb-3">
                        <label className="btn btn-sm btn-outline-secondary w-100 mb-0">
                          Upload Photo (JPG/PNG/WEBP)
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp"
                            hidden
                            onChange={(e) => handleImageUpload(item.id, e.target.files?.[0])}
                          />
                        </label>
                      </div>
                      <div className="d-flex justify-content-between align-items-center mt-auto pt-2 border-top gap-2">
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            item.is_available ? "btn-outline-success" : "btn-outline-secondary"
                          }`}
                          onClick={() => handleToggleAvailable(item)}
                        >
                          {item.is_available ? "Available" : "Paused"}
                        </button>
                        <div className="d-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-dark"
                            onClick={() => startEdit(item)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => setDeleteTarget(item)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        show={Boolean(deleteTarget)}
        title="Delete Menu Item"
        message={`Are you sure you want to remove "${deleteTarget?.name}" from your menu?`}
        confirmLabel="Delete Item"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
