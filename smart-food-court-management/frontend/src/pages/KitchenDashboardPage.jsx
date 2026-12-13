import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChefHat, Clock, Flame, RefreshCw } from 'lucide-react';
import SidebarLayout from '../layouts/SidebarLayout';
import { EmptyState, LoadingState, StatusBadge } from '../components/CommonUI';
import { kitchenApi } from '../services/api';

export default function KitchenDashboardPage() {
  const [tab, setTab] = useState('active');
  const [staff, setStaff] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadOrders = async (viewMode = tab) => {
    setLoading(true);
    setError('');
    try {
      const res = await kitchenApi.getOrders(viewMode);
      setStaff(res.data.staff);
      setOrders(res.data.orders || []);
    } catch (err) {
      setError(err.message || 'Failed to load kitchen queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders(tab);
  }, [tab]);

  const handleClaim = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await kitchenApi.claimOrder(id);
      await loadOrders(tab);
    } catch (err) {
      setError(err.message || 'Failed to claim task');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatus = async (id, status) => {
    setBusyId(id);
    setError('');
    try {
      await kitchenApi.updateStatus(id, { status, note: `Kitchen updated to ${status}` });
      await loadOrders(tab);
    } catch (err) {
      setError(err.message || 'Failed to update status');
    } finally {
      setBusyId(null);
    }
  };

  const navItems = [
    { id: 'active', label: 'Incoming & Active Queue', icon: Flame },
    { id: 'completed', label: 'Completed Orders', icon: CheckCircle2 },
  ];

  return (
    <SidebarLayout
      portalTitle="Kitchen Display System"
      subtitle={
        staff
          ? `${staff.station_name} • ${staff.vendor_name} • Shift: ${staff.shift}`
          : 'Live Food Preparation Queue'
      }
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
        <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>
          {tab === 'active' ? 'Active Preparation Queue' : 'Completed Preparation History'}
        </h2>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => loadOrders(tab)}>
          <RefreshCw size={15} /> Refresh Queue
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <LoadingState message="Loading kitchen tickets..." />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title={tab === 'active' ? 'No active kitchen orders' : 'No completed orders yet'}
          description="Incoming confirmed and accepted orders will appear here for preparation."
        />
      ) : (
        <div className="grid-cards">
          {orders.map((vo) => (
            <div key={vo.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--orange-600)' }}>
                    {vo.vendor_name} ({vo.vendor_stall})
                  </span>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800 }}>{vo.vendor_order_number}</h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--slate-500)' }}>
                    Token <strong>#{vo.pickup_token}</strong> • {vo.customer_name}
                  </div>
                </div>
                <StatusBadge status={vo.status} />
              </div>

              <div style={{ background: 'var(--bg-soft)', borderRadius: 8, padding: '0.75rem', flex: 1 }}>
                {vo.items.map((it) => (
                  <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: '0.9rem' }}>
                    <span>
                      <strong>{it.quantity}×</strong> {it.item_name}
                    </span>
                  </div>
                ))}
              </div>

              <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Clock size={13} />
                Assigned: <strong>{vo.assigned_kitchen_staff_name || 'Unassigned'}</strong>
              </div>

              {tab === 'active' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {!vo.assigned_kitchen_staff_id && (
                    <button
                      type="button"
                      className="btn btn-navy btn-sm"
                      disabled={busyId === vo.id}
                      onClick={() => handleClaim(vo.id)}
                    >
                      Accept Task
                    </button>
                  )}
                  {['CONFIRMED', 'ACCEPTED'].includes(vo.status) && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === vo.id}
                      onClick={() => handleStatus(vo.id, 'PREPARING')}
                    >
                      Start Preparing
                    </button>
                  )}
                  {vo.status === 'PREPARING' && (
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={busyId === vo.id}
                      onClick={() => handleStatus(vo.id, 'READY')}
                    >
                      Mark READY
                    </button>
                  )}
                  {vo.status === 'READY' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={busyId === vo.id}
                      onClick={() => handleStatus(vo.id, 'COMPLETED')}
                    >
                      Handover Completed
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </SidebarLayout>
  );
}
