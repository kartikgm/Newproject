import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  ChefHat,
  ClipboardList,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  Plus,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import SidebarLayout from '../layouts/SidebarLayout';
import MiniBarChart from '../components/MiniBarChart';
import { ConfirmDialog, LoadingState, StatusBadge } from '../components/CommonUI';
import { adminApi } from '../services/api';

export default function AdminDashboardPage() {
  const [tab, setTab] = useState('overview');
  const [dashboard, setDashboard] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [users, setUsers] = useState([]);
  const [kitchenStaff, setKitchenStaff] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Forms & Dialogs
  const [confirmAction, setConfirmAction] = useState(null);
  const [newCat, setNewCat] = useState({ name: '', description: '' });
  const [newStaff, setNewStaff] = useState({ full_name: '', email: '', password: '', vendor_id: '', station_name: 'Main Prep Line', shift: 'DAY' });

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [dRes, vRes, uRes, kRes, cRes, oRes, pRes, aRes] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.listVendors(),
        adminApi.listUsers(),
        adminApi.listKitchenStaff(),
        adminApi.listCategories(),
        adminApi.listOrders(),
        adminApi.listPayments(),
        adminApi.getAuditLogs(),
      ]);
      setDashboard(dRes.data);
      setVendors(vRes.data || []);
      setUsers(uRes.data || []);
      setKitchenStaff(kRes.data || []);
      setCategories(cRes.data || []);
      setOrders(oRes.data || []);
      setPayments(pRes.data || []);
      setAuditLogs(aRes.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load admin console');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flash = (msg) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 3000);
  };

  const executeConfirm = async () => {
    if (!confirmAction) return;
    try {
      await confirmAction.run();
      flash(confirmAction.doneMsg);
      setConfirmAction(null);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Action failed');
      setConfirmAction(null);
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    try {
      await adminApi.createCategory(newCat);
      setNewCat({ name: '', description: '' });
      flash('Category added');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to create category');
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      await adminApi.createKitchenStaff({
        ...newStaff,
        vendor_id: newStaff.vendor_id ? Number(newStaff.vendor_id) : null,
      });
      setNewStaff({ full_name: '', email: '', password: '', vendor_id: '', station_name: 'Main Prep Line', shift: 'DAY' });
      flash('Kitchen staff created');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to create kitchen staff');
    }
  };

  const navItems = [
    { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
    { id: 'vendors', label: 'Vendors & Approvals', icon: Store },
    { id: 'customers', label: 'Customers & Users', icon: Users },
    { id: 'kitchen', label: 'Kitchen Staff', icon: ChefHat },
    { id: 'categories', label: 'Food Categories', icon: FolderKanban },
    { id: 'orders', label: 'Monitor Orders', icon: ClipboardList },
    { id: 'payments', label: 'Monitor Payments', icon: CreditCard },
    { id: 'reports', label: 'Revenue & Reports', icon: BarChart3 },
    { id: 'audit', label: 'Audit Logs', icon: ShieldCheck },
  ];

  const kpis = dashboard?.kpis || {};

  return (
    <SidebarLayout
      portalTitle="Admin Control Center"
      subtitle="Food Court Governance, Revenue Analytics & Audit Compliance"
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
    >
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {loading ? (
        <LoadingState message="Loading executive analytics..." />
      ) : (
        <>
          {tab === 'overview' && dashboard && (
            <>
              <div className="grid-kpis">
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">Total Revenue</div>
                    <div className="kpi-value">₹{Number(kpis.total_revenue || 0).toFixed(2)}</div>
                  </div>
                  <div className="kpi-icon"><BarChart3 size={20} /></div>
                </div>
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">Total Orders</div>
                    <div className="kpi-value">{kpis.total_orders || 0}</div>
                  </div>
                  <div className="kpi-icon"><ClipboardList size={20} /></div>
                </div>
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">Vendors (Pending)</div>
                    <div className="kpi-value">
                      {kpis.approved_vendors}/{kpis.total_vendors}{' '}
                      <span style={{ fontSize: '0.9rem', color: 'var(--orange-600)' }}>({kpis.pending_vendors})</span>
                    </div>
                  </div>
                  <div className="kpi-icon"><Store size={20} /></div>
                </div>
                <div className="kpi-card">
                  <div>
                    <div className="kpi-label">Customers / Kitchen</div>
                    <div className="kpi-value">{kpis.total_customers} / {kpis.total_kitchen_staff}</div>
                  </div>
                  <div className="kpi-icon"><Users size={20} /></div>
                </div>
              </div>

              <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
                <MiniBarChart data={dashboard.daily_stats} labelKey="date" title="Daily Food Court Revenue" />
                <MiniBarChart data={dashboard.vendor_sales} labelKey="vendor_name" title="Revenue by Vendor" />
              </div>

              <div className="card">
                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.85rem' }}>Vendor Sales Breakdown</h3>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Stall</th>
                        <th>Vendor</th>
                        <th>Orders</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.vendor_sales.map((vs) => (
                        <tr key={vs.vendor_id}>
                          <td>{vs.stall_number}</td>
                          <td><strong>{vs.vendor_name}</strong></td>
                          <td>{vs.order_count}</td>
                          <td><strong>₹{Number(vs.revenue).toFixed(2)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'vendors' && (
            <div className="card">
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem' }}>Vendor Approvals & Governance</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Stall</th>
                      <th>Vendor Name</th>
                      <th>Cuisine</th>
                      <th>Owner</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendors.map((v) => (
                      <tr key={v.id}>
                        <td><strong>{v.stall_number}</strong></td>
                        <td>{v.name}</td>
                        <td>{v.cuisine_type}</td>
                        <td>{v.owner?.full_name || '—'}<div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>{v.owner?.email}</div></td>
                        <td><StatusBadge status={v.approval_status} /></td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                            {v.approval_status !== 'APPROVED' && (
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                onClick={() =>
                                  setConfirmAction({
                                    title: `Approve ${v.name}?`,
                                    message: 'This stall will become visible to customers and can accept orders.',
                                    confirmLabel: 'Approve Vendor',
                                    variant: 'btn-success',
                                    doneMsg: `${v.name} approved`,
                                    run: () => adminApi.approveVendor(v.id, 'APPROVED'),
                                  })
                                }
                              >
                                Approve
                              </button>
                            )}
                            {v.approval_status === 'PENDING' && (
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() =>
                                  setConfirmAction({
                                    title: `Reject ${v.name}?`,
                                    message: 'Mark this vendor application as REJECTED.',
                                    confirmLabel: 'Reject',
                                    variant: 'btn-danger',
                                    doneMsg: `${v.name} rejected`,
                                    run: () => adminApi.approveVendor(v.id, 'REJECTED', 'Did not meet requirements'),
                                  })
                                }
                              >
                                Reject
                              </button>
                            )}
                            {v.approval_status !== 'BLOCKED' ? (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() =>
                                  setConfirmAction({
                                    title: `Block ${v.name}?`,
                                    message: 'Blocked vendors cannot receive new orders.',
                                    confirmLabel: 'Block Vendor',
                                    variant: 'btn-danger',
                                    doneMsg: `${v.name} blocked`,
                                    run: () => adminApi.blockVendor(v.id, true, 'Admin policy block'),
                                  })
                                }
                              >
                                Block
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() =>
                                  setConfirmAction({
                                    title: `Unblock ${v.name}?`,
                                    message: 'Restore vendor status to APPROVED.',
                                    confirmLabel: 'Unblock',
                                    variant: 'btn-primary',
                                    doneMsg: `${v.name} unblocked`,
                                    run: () => adminApi.blockVendor(v.id, false),
                                  })
                                }
                              >
                                Unblock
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

          {tab === 'customers' && (
            <div className="card">
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem' }}>All Platform Users ({users.length})</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Phone</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td><strong>{u.full_name}</strong></td>
                        <td>{u.email}</td>
                        <td><span className="badge badge-confirmed">{u.role}</span></td>
                        <td>{u.phone || '—'}</td>
                        <td><StatusBadge status={u.is_active ? 'APPROVED' : 'BLOCKED'} /></td>
                        <td>
                          {u.role !== 'ADMIN' && (
                            <button
                              type="button"
                              className={`btn btn-sm ${u.is_active ? 'btn-outline' : 'btn-success'}`}
                              onClick={() =>
                                setConfirmAction({
                                  title: `${u.is_active ? 'Deactivate' : 'Activate'} ${u.full_name}?`,
                                  message: u.is_active ? 'User will be logged out immediately.' : 'Restore account access.',
                                  confirmLabel: u.is_active ? 'Deactivate' : 'Activate',
                                  variant: u.is_active ? 'btn-danger' : 'btn-success',
                                  doneMsg: 'User status updated',
                                  run: () => adminApi.toggleUserStatus(u.id, !u.is_active),
                                })
                              }
                            >
                              {u.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'kitchen' && (
            <div className="grid-2" style={{ alignItems: 'start' }}>
              <div className="card">
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '0.9rem' }}>Kitchen Staff Directory</h2>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Chef / Staff</th>
                        <th>Assigned Vendor</th>
                        <th>Station</th>
                        <th>Shift</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kitchenStaff.map((s) => (
                        <tr key={s.id}>
                          <td><strong>{s.user?.full_name}</strong><div style={{ fontSize: '0.76rem', color: 'var(--slate-500)' }}>{s.user?.email}</div></td>
                          <td>{s.vendor_name}</td>
                          <td>{s.station_name}</td>
                          <td>{s.shift}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <form className="card" onSubmit={handleCreateStaff}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.9rem' }}>Add Kitchen Staff</h3>
                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input className="form-control" value={newStaff.full_name} onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input type="email" className="form-control" value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Temporary Password</label>
                  <input type="password" minLength={6} className="form-control" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} required />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <div className="form-group">
                    <label className="form-label">Vendor Assignment</label>
                    <select className="form-control" value={newStaff.vendor_id} onChange={(e) => setNewStaff({ ...newStaff, vendor_id: e.target.value })}>
                      <option value="">Central Food Court (All)</option>
                      {vendors.map((v) => (
                        <option key={v.id} value={v.id}>{v.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Station</label>
                    <input className="form-control" value={newStaff.station_name} onChange={(e) => setNewStaff({ ...newStaff, station_name: e.target.value })} />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary"><Plus size={15} /> Create Staff Account</button>
              </form>
            </div>
          )}

          {tab === 'categories' && (
            <div className="grid-2" style={{ alignItems: 'start' }}>
              <div className="card">
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '0.9rem' }}>Food Categories</h2>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Slug</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((c) => (
                        <tr key={c.id}>
                          <td><strong>{c.name}</strong></td>
                          <td>{c.slug}</td>
                          <td><StatusBadge status={c.is_active ? 'APPROVED' : 'BLOCKED'} /></td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={async () => {
                                await adminApi.updateCategory(c.id, { is_active: !c.is_active });
                                await loadAll();
                              }}
                            >
                              {c.is_active ? 'Disable' : 'Enable'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <form className="card" onSubmit={handleCreateCategory}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: '0.9rem' }}>Add Category</h3>
                <div className="form-group">
                  <label className="form-label">Category Name</label>
                  <input className="form-control" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <input className="form-control" value={newCat.description} onChange={(e) => setNewCat({ ...newCat, description: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Category</button>
              </form>
            </div>
          )}

          {tab === 'orders' && (
            <div className="card">
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem' }}>All Customer Orders ({orders.length})</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Customer</th>
                      <th>Vendor Sub-Orders</th>
                      <th>Grand Total</th>
                      <th>Order Status</th>
                      <th>Payment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td><strong>{o.order_number}</strong><div style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>Token #{o.pickup_token}</div></td>
                        <td>{o.customer_name}</td>
                        <td>
                          {o.vendor_orders?.map((vo) => (
                            <div key={vo.id} style={{ fontSize: '0.8rem' }}>
                              {vo.vendor_name}: <StatusBadge status={vo.status} />
                            </div>
                          ))}
                        </td>
                        <td><strong>₹{Number(o.grand_total).toFixed(2)}</strong></td>
                        <td><StatusBadge status={o.overall_status} /></td>
                        <td><StatusBadge status={o.payment_status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="card">
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem' }}>Payment Simulation Ledger</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Transaction Ref</th>
                      <th>Order #</th>
                      <th>Method</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.transaction_ref}</strong></td>
                        <td>{p.order_number}</td>
                        <td>{p.payment_method}</td>
                        <td><strong>₹{Number(p.amount).toFixed(2)}</strong></td>
                        <td><StatusBadge status={p.status} /></td>
                        <td style={{ fontSize: '0.82rem', color: 'var(--slate-500)' }}>{p.simulation_note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'reports' && dashboard && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="grid-2">
                <MiniBarChart data={dashboard.daily_stats} labelKey="date" title="Daily Statistics (Revenue ₹)" />
                <MiniBarChart data={dashboard.monthly_stats} labelKey="month" title="Monthly Statistics (Revenue ₹)" />
              </div>
              <div className="card">
                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.85rem' }}>Payment Status Summary</h3>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Count</th>
                        <th>Total Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.payment_breakdown.map((pb) => (
                        <tr key={pb.status}>
                          <td><StatusBadge status={pb.status} /></td>
                          <td>{pb.count}</td>
                          <td><strong>₹{Number(pb.amount).toFixed(2)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Activity size={20} color="var(--orange-600)" />
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Administrative Audit Logs</h2>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Target</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}>{new Date(log.created_at).toLocaleString()}</td>
                        <td><strong>{log.actor_name}</strong> <span className="badge badge-completed">{log.actor_role}</span></td>
                        <td><strong>{log.action}</strong></td>
                        <td>{log.target_type} #{log.target_id}</td>
                        <td style={{ fontSize: '0.78rem', color: 'var(--slate-500)', maxWidth: 280 }}>{log.details_json}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        confirmLabel={confirmAction?.confirmLabel}
        confirmVariant={confirmAction?.variant || 'btn-primary'}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </SidebarLayout>
  );
}
