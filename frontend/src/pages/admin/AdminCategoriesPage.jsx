import React, { useCallback, useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { adminService } from "../../services/adminService";
import { extractErrorMessage } from "../../utils/format";

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);
  const [form, setForm] = useState({ name: "", description: "", display_order: "0" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await adminService.getCategories();
      setCategories(data || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setAlert(null);
    try {
      await adminService.createCategory({
        name: form.name.trim(),
        description: form.description.trim() || null,
        display_order: Number(form.display_order || 0),
      });
      setForm({ name: "", description: "", display_order: "0" });
      setAlert({ type: "success", message: "Category created." });
      await load();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (cat) => {
    try {
      await adminService.updateCategory(cat.id, { is_active: !cat.is_active });
      await load();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const handleDelete = async (cat) => {
    try {
      await adminService.deleteCategory(cat.id);
      setAlert({ type: "success", message: "Category deleted." });
      await load();
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  if (loading) return <LoadingSpinner label="Loading categories..." />;

  return (
    <div>
      <h3 className="fw-bold mb-1">Food Category Management</h3>
      <p className="text-muted small mb-4">Manage food court categories used by vendors and customer filters</p>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="row g-4">
        <div className="col-lg-4">
          <form className="sfc-card p-4" onSubmit={handleCreate}>
            <h5 className="fw-bold mb-3">Add Category</h5>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Category Name</label>
              <input type="text" className="form-control" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Description</label>
              <input type="text" className="form-control" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Display Order</label>
              <input type="number" className="form-control" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: e.target.value })} />
            </div>
            <button type="submit" className="btn sfc-btn-accent w-100" disabled={saving}>
              {saving ? "Saving..." : "Create Category"}
            </button>
          </form>
        </div>

        <div className="col-lg-8">
          {categories.length === 0 ? (
            <EmptyState title="No categories created yet" description="Create food categories before vendors add menu items." />
          ) : (
            <div className="sfc-card overflow-hidden">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Name</th>
                    <th>Order</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="fw-bold">{c.name}</div>
                        <div className="small text-muted">{c.description || "—"}</div>
                      </td>
                      <td>{c.display_order}</td>
                      <td>
                        <span className={`badge ${c.is_active ? "bg-success" : "bg-secondary"}`}>
                          {c.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="d-flex gap-1">
                        <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => toggleActive(c)}>
                          {c.is_active ? "Disable" : "Enable"}
                        </button>
                        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(c)}>
                          Delete
                        </button>
                      </td>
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
