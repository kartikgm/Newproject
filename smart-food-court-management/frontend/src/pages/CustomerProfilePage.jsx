import React, { useState } from 'react';
import { Award, Save, User } from 'lucide-react';
import CustomerLayout from '../layouts/CustomerLayout';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';

export default function CustomerProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    default_pickup_note: user?.customer_profile?.default_pickup_note || '',
    address_line: user?.customer_profile?.address_line || '',
    city: user?.customer_profile?.city || '',
    preferred_payment_method: user?.customer_profile?.preferred_payment_method || 'DEMO_ONLINE',
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      await authApi.updateProfile(form);
      await refreshProfile();
      setMsg('Profile updated successfully.');
    } catch (error) {
      setErr(error.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="container" style={{ maxWidth: 720 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div className="kpi-icon">
                <User size={22} />
              </div>
              <div>
                <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>{user?.full_name}</h1>
                <p style={{ fontSize: '0.85rem', color: 'var(--slate-500)' }}>{user?.email}</p>
              </div>
            </div>
            <div className="badge badge-approved" style={{ padding: '0.45rem 0.85rem', fontSize: '0.85rem' }}>
              <Award size={15} /> {user?.customer_profile?.loyalty_points || 0} Loyalty Points
            </div>
          </div>

          {msg && <div className="alert alert-success">{msg}</div>}
          {err && <div className="alert alert-error">{err}</div>}

          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input
                  className="form-control"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input
                  className="form-control"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label">City</label>
                <input
                  className="form-control"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Preferred Payment Method</label>
                <select
                  className="form-control"
                  value={form.preferred_payment_method}
                  onChange={(e) => setForm({ ...form, preferred_payment_method: e.target.value })}
                >
                  <option value="DEMO_ONLINE">Demo Online Payment</option>
                  <option value="CASH_ON_PICKUP">Cash on Pickup</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Default Pickup Note</label>
              <input
                className="form-control"
                value={form.default_pickup_note}
                onChange={(e) => setForm({ ...form, default_pickup_note: e.target.value })}
                placeholder="e.g., Extra napkins"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} /> {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    </CustomerLayout>
  );
}
