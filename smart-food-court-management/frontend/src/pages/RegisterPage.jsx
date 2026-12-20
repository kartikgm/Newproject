import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Store, User, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState('CUSTOMER');
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    city: 'Mumbai',
    vendor_name: '',
    stall_number: '',
    cuisine_type: '',
    vendor_description: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = { ...form, role };
      const user = await register(payload);
      navigate(user.role === 'VENDOR' ? '/vendor' : '/');
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, var(--navy-950), var(--navy-800))',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
      }}
    >
      <div className="card" style={{ maxWidth: 520, width: '100%', padding: '2rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
          <div className="brand-icon" style={{ margin: '0 auto 0.7rem', width: 46, height: 46 }}>
            <UtensilsCrossed size={22} />
          </div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>Create Your Account</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--slate-500)' }}>
            Join SmartFoodCourt as a Customer or Stall Vendor
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            className={`btn ${role === 'CUSTOMER' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setRole('CUSTOMER')}
          >
            <User size={16} /> Customer
          </button>
          <button
            type="button"
            className={`btn ${role === 'VENDOR' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setRole('VENDOR')}
          >
            <Store size={16} /> Food Vendor
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input name="full_name" className="form-control" value={form.full_name} onChange={handleChange} required />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input name="email" type="email" className="form-control" value={form.email} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label className="form-label">Phone</label>
              <input name="phone" className="form-control" value={form.phone} onChange={handleChange} placeholder="+91-98..." />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Password (min 6 chars)</label>
            <input name="password" type="password" className="form-control" value={form.password} onChange={handleChange} minLength={6} required />
          </div>

          {role === 'VENDOR' && (
            <div style={{ background: 'var(--bg-soft)', padding: '0.9rem', borderRadius: 10, border: '1px solid var(--border-light)', marginBottom: '0.9rem' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--navy-700)', marginBottom: '0.6rem' }}>
                Stall Registration Details (Requires Admin Approval)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="form-label">Stall / Brand Name</label>
                  <input name="vendor_name" className="form-control" value={form.vendor_name} onChange={handleChange} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Stall No.</label>
                  <input name="stall_number" className="form-control" placeholder="FC-08" value={form.stall_number} onChange={handleChange} required />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Cuisine Type</label>
                <input name="cuisine_type" className="form-control" placeholder="South Indian, Momos, etc." value={form.cuisine_type} onChange={handleChange} />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Description</label>
                <textarea name="vendor_description" rows={2} className="form-control" value={form.vendor_description} onChange={handleChange} />
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Creating Account...' : `Register as ${role === 'VENDOR' ? 'Vendor' : 'Customer'}`}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: '0.88rem', color: 'var(--slate-500)', marginTop: '1.1rem' }}>
          Already registered?{' '}
          <Link to="/login" style={{ color: 'var(--orange-600)', fontWeight: 700 }}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
