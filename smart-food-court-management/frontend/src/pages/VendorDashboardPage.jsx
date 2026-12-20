import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  Plus,
  Store,
  Trash2,
  Upload,
  UtensilsCrossed,
} from 'lucide-react';
import SidebarLayout from '../layouts/SidebarLayout';
import MiniBarChart from '../components/MiniBarChart';
import { ConfirmDialog, EmptyState, LoadingState, StatusBadge } from '../components/CommonUI';
import { orderApi, publicApi, vendorApi } from '../services/api';

const EMPTY_FORM = {
  name: '',
  category_id: '',
  price: '',
  prep_time_mins: '12',
  description: '',
  image_url: '',
  is_veg: true,
  is_available: true,
};

export default function VendorDashboardPage() {
  const [tab, setTab] = useState('overview');
  const [dashboard, setDashboard] = useState(null);
  const [orders, setOrders] = useState([]);
  const [menu, setMenu] = useState([]);
  const [categories, setCategories] = useState([]);
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Menu modal state
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState(EMPTY_FORM);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Vendor profile form
  const [vendorForm, setVendorForm] = useState({ name: '', cuisine_type: '', description: '', prep_time_mins: 15, is_open: true });

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, ordRes, menuRes, catRes, repRes] = await Promise.all([
        vendorApi.getDashboard(),
        vendorApi.getOrders(),
        vendorApi.getMenu(),
        publicApi.listCategories(),
        vendorApi.getReports(30),
      ]);
      setDashboard(dashRes.data);
      setOrders(ordRes.data || []);
      setMenu(menuRes.data || []);
      setCategories(catRes.data || []);
      setReports(repRes.data);
      const v = dashRes.data.vendor;
      setVendorForm({
        name: v.name,
        cuisine_type: v.cuisine_type,
        description: v.description || '',
        prep_time_mins: v.prep_time_mins,
        is_open: v.is_open,
      });
    } catch (err) {
      setError(err.message || 'Failed to load vendor portal');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flashSuccess = (text) => {
    setSuccess(text);
    setTimeout(() => setSuccess(''), 3000);
  };

  const handleOrderStatus = async (voId, status, rejectionReason = '') => {
    setError('');
    try {
      await orderApi.updateStatus(voId, { status, rejection_reason: rejectionReason || undefined });
      flashSuccess(`Order updated to ${status}`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Status update failed');
    }
  };

  const openAddItem = () => {
    setEditingItem(null);
    setItemForm({ ...EMPTY_FORM, category_id: categories[0]?.id || '' });
    setShowItemModal(true);
  };

  const openEditItem = (item) => {
    setEditingItem(item);
    setItemForm({
      name: item.name,
      category_id: item.category_id,
      price: item.price,
      prep_time_mins: item.prep_time_mins,
      description: item.description || '',
      image_url: item.image_url || '',
      is_veg: item.is_veg,
      is_available: item.is_available,
    });
    setShowItemModal(true);
  };

  const handleUploadImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setError('');
    try {
      const res = await vendorApi.uploadImage(file);
      setItemForm((prev) => ({ ...prev, image_url: res.data.image_url }));
      flashSuccess('Image uploaded!');
    } catch (err) {
      setError(err.message || 'Image upload failed');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveMenuItem = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...itemForm,
        category_id: Number(itemForm.category_id),
        price: Number(itemForm.price),
        prep_time_mins: Number(itemForm.prep_time_mins),
      };
      if (editingItem) {
        await vendorApi.updateMenuItem(editingItem.id, payload);
        flashSuccess('Menu item updated!');
      } else {
        await vendorApi.createMenuItem(payload);
        flashSuccess('Menu item added!');
      }
      setShowItemModal(false);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to save menu item');
    }
  };

  const handleToggleAvailability = async (item) => {
    try {
      await vendorApi.updateMenuItem(item.id, { is_available: !item.is_available });
      await loadAll();
    } catch (err) {
      setError(err.message || 'Toggle failed');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await vendorApi.deleteMenuItem(deleteTarget.id);
      setDeleteTarget(null);
      flashSuccess('Menu item deleted');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Delete failed');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await vendorApi.updateVendorProfile(dashboard.vendor.id, vendorForm);
      flashSuccess('Stall profile updated');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to update stall profile');
    }
  };

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Incoming Orders', icon: ClipboardList },
    { id: 'completed', label: 'Completed Orders', icon: CheckCircle2 },
    { id: 'menu', label: 'Menu & Pricing', icon: UtensilsCrossed },
    { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
    { id: 'profile', label: 'Stall Profile', icon: Store },
  ];

  const vendor = dashboard?.vendor;
  const activeOrders = orders.filter((o) => !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status));
  const completedOrders = orders.filter((o) => ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status));

  return (
    <SidebarLayout
      portalTitle="Vendor Portal"
      subtitle={vendor ? `${vendor.name} • Stall ${vendor.stall_number}` : 'Manage your stall & orders'}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
    >
      {vendor && vendor.approval_status !== 'APPROVED' && (
        <div className={`alert ${vendor.approval_status === 'BLOCKED' ? 'alert-error' : 'alert-warning'}`}>
          Stall Approval Status: <strong>{vendor.approval_status}</strong> —{' '}
          {vendor.approval_status === 'PENDING'
            ? 'An administrator must approve your stall before customers can place orders.'
            : 'Your stall is currently restricted from accepting orders.'}
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {loading ? (
        <LoadingState message="Loading vendor workspace..." />
      ) : (
        <>
          {tab === 'overview' && dashboard && (
            <>
              <div className="grid-kpis">
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">Total Revenue</div>
                    <div className="kpi-value">₹{Number(dashboard.kpis.total_revenue).toFixed(2)}</div>
                  </div>
                  <div className="kpi-icon"><BarChart3 size={20} /></div>
                </div>
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">Pending / New</div>
                    <div className="kpi-value">{dashboard.kpis.pending_orders}</div>
                  </div>
                  <div className="kpi-icon"><ClipboardList size={20} /></div>
                </div>
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">In Kitchen</div>
                    <div className="kpi-value">{dashboard.kpis.active_orders}</div>
                  </div>
                  <div className="kpi-icon"><Store size={20} /></div>
                </div>
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">Available Dishes</div>
                    <div className="kpi-value">
                      {dashboard.kpis.menu_items_available}/{dashboard.kpis.menu_items_total}
                    </div>
                  </div>
                  <div className="kpi-icon"><UtensilsCrossed size={20} /></div>
                </div>
              </div>

              <div className="grid-2">
                <MiniBarChart data={dashboard.sales_chart} title="Recent Daily Sales" />
                <div className="card">
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.85rem' }}>Top Selling Dishes</h3>
                  {dashboard.top_items.length === 0 ? (
                    <p style={{ color: 'var(--slate-500)', fontSize: '0.88rem' }}>No item sales recorded yet.</p>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>Dish</th>
                          <th>Qty Sold</th>
                          <th>Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.top_items.map((ti) => (
                          <tr key={ti.item_name}>
                            <td>{ti.item_name}</td>
                            <td>{ti.quantity_sold}</td>
                            <td><strong>₹{ti.revenue.toFixed(2)}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          )}

          {(tab === 'orders' || tab === 'completed') && (
            <div className="card">
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem' }}>
                {tab === 'orders' ? `Incoming & Active Orders (${activeOrders.length})` : `Completed & Closed Orders (${completedOrders.length})`}
              </h2>
              {(tab === 'orders' ? activeOrders : completedOrders).length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No orders in this list"
                  description="Orders assigned to your stall will appear here."
                />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Order #</th>
                        <th>Token</th>
                        <th>Customer</th>
                        <th>Items</th>
                        <th>Subtotal</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(tab === 'orders' ? activeOrders : completedOrders).map((vo) => (
                        <tr key={vo.id}>
                          <td><strong>{vo.vendor_order_number}</strong></td>
                          <td>#{vo.pickup_token}</td>
                          <td>{vo.customer_name}</td>
                          <td>
                            {vo.items.map((it) => (
                              <div key={it.id} style={{ fontSize: '0.82rem' }}>
                                {it.quantity}× {it.item_name}
                              </div>
                            ))}
                          </td>
                          <td><strong>₹{Number(vo.subtotal_amount).toFixed(2)}</strong></td>
                          <td><StatusBadge status={vo.status} /></td>
                          <td>
                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                              {['PENDING', 'CONFIRMED'].includes(vo.status) && (
                                <>
                                  <button type="button" className="btn btn-primary btn-sm" onClick={() => handleOrderStatus(vo.id, 'ACCEPTED')}>
                                    Accept
                                  </button>
                                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleOrderStatus(vo.id, 'REJECTED', 'Item out of stock')}>
                                    Reject
                                  </button>
                                </>
                              )}
                              {vo.status === 'ACCEPTED' && (
                                <button type="button" className="btn btn-primary btn-sm" onClick={() => handleOrderStatus(vo.id, 'PREPARING')}>
                                  Start Preparing
                                </button>
                              )}
                              {vo.status === 'PREPARING' && (
                                <button type="button" className="btn btn-success btn-sm" onClick={() => handleOrderStatus(vo.id, 'READY')}>
                                  Mark Ready
                                </button>
                              )}
                              {vo.status === 'READY' && (
                                <button type="button" className="btn btn-navy btn-sm" onClick={() => handleOrderStatus(vo.id, 'COMPLETED')}>
                                  Complete Pickup
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'menu' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Stall Menu ({menu.length} items)</h2>
                <button type="button" className="btn btn-primary" onClick={openAddItem}>
                  <Plus size={16} /> Add Food Item
                </button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Dish</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Prep</th>
                      <th>Availability</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {menu.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <span className={`veg-dot ${item.is_veg ? '' : 'non-veg'}`} />
                            <strong>{item.name}</strong>
                          </div>
                        </td>
                        <td>{item.category_name}</td>
                        <td><strong>₹{Number(item.price).toFixed(2)}</strong></td>
                        <td>{item.prep_time_mins} mins</td>
                        <td>
                          <button
                            type="button"
                            className={`btn btn-sm ${item.is_available ? 'btn-success' : 'btn-outline'}`}
                            onClick={() => handleToggleAvailability(item)}
                          >
                            {item.is_available ? 'Available' : 'Unavailable'}
                          </button>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => openEditItem(item)}>
                              Edit
                            </button>
                            <button type="button" className="btn btn-outline btn-sm" style={{ color: 'var(--danger)' }} onClick={() => setDeleteTarget(item)}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'reports' && reports && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="grid-kpis">
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">30-Day Orders</div>
                    <div className="kpi-value">{reports.total_orders}</div>
                  </div>
                </div>
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">Completed Orders</div>
                    <div className="kpi-value">{reports.completed_orders}</div>
                  </div>
                </div>
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">30-Day Revenue</div>
                    <div className="kpi-value">₹{reports.total_revenue.toFixed(2)}</div>
                  </div>
                </div>
              </div>
              <div className="grid-2">
                <MiniBarChart data={reports.daily_sales} labelKey="date" title="Daily Sales Report" />
                <MiniBarChart data={reports.monthly_sales} labelKey="month" title="Monthly Sales Report" />
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="card" style={{ maxWidth: 640 }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem' }}>Stall Profile & Status</h2>
              <form onSubmit={handleSaveProfile}>
                <div className="form-group">
                  <label className="form-label">Stall Name</label>
                  <input className="form-control" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} required />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                  <div className="form-group">
                    <label className="form-label">Cuisine Type</label>
                    <input className="form-control" value={vendorForm.cuisine_type} onChange={(e) => setVendorForm({ ...vendorForm, cuisine_type: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Average Prep Time (mins)</label>
                    <input type="number" min={1} className="form-control" value={vendorForm.prep_time_mins} onChange={(e) => setVendorForm({ ...vendorForm, prep_time_mins: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea rows={3} className="form-control" value={vendorForm.description} onChange={(e) => setVendorForm({ ...vendorForm, description: e.target.value })} />
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', fontWeight: 600 }}>
                  <input type="checkbox" checked={vendorForm.is_open} onChange={(e) => setVendorForm({ ...vendorForm, is_open: e.target.checked })} />
                  Stall is currently OPEN for customer orders
                </label>
                <div>
                  <button type="submit" className="btn btn-primary">Save Stall Settings</button>
                </div>
              </form>
            </div>
          )}
        </>
      )}

      {showItemModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel">
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '1rem' }}>
              {editingItem ? 'Edit Food Item' : 'Add Food Item'}
            </h3>
            <form onSubmit={handleSaveMenuItem}>
              <div className="form-group">
                <label className="form-label">Item Name</label>
                <input className="form-control" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.65rem' }}>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select className="form-control" value={itemForm.category_id} onChange={(e) => setItemForm({ ...itemForm, category_id: e.target.value })} required>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Price (₹)</label>
                  <input type="number" step="0.01" min="1" className="form-control" value={itemForm.price} onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Prep (mins)</label>
                  <input type="number" min="1" className="form-control" value={itemForm.prep_time_mins} onChange={(e) => setItemForm({ ...itemForm, prep_time_mins: e.target.value })} required />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea rows={2} className="form-control" value={itemForm.description} onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Image URL or Upload</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input className="form-control" style={{ flex: 1 }} value={itemForm.image_url} onChange={(e) => setItemForm({ ...itemForm, image_url: e.target.value })} placeholder="https://... or upload image" />
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={15} /> {uploadingImg ? 'Uploading...' : 'Upload'}
                    <input type="file" accept="image/*" hidden onChange={handleUploadImage} />
                  </label>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '1.25rem', marginBottom: '1rem' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.9rem', fontWeight: 600 }}>
                  <input type="checkbox" checked={itemForm.is_veg} onChange={(e) => setItemForm({ ...itemForm, is_veg: e.target.checked })} />
                  Vegetarian
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.9rem', fontWeight: 600 }}>
                  <input type="checkbox" checked={itemForm.is_available} onChange={(e) => setItemForm({ ...itemForm, is_available: e.target.checked })} />
                  Available Now
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowItemModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingItem ? 'Save Changes' : 'Create Dish'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Menu Item?"
        message={`Remove '${deleteTarget?.name}' permanently from your menu?`}
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </SidebarLayout>
  );
}
