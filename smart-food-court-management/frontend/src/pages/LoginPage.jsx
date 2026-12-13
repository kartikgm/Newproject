import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'customer@smartfoodcourt.in', pass: 'Customer@123' },
  { label: 'Vendor (Pizza)', email: 'pizza@smartfoodcourt.in', pass: 'Vendor@123' },
  { label: 'Kitchen Staff', email: 'kitchen@smartfoodcourt.in', pass: 'Kitchen@123' },
  { label: 'Admin', email: 'admin@smartfoodcourt.in', pass: 'Admin@123' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const routeByRole = (role) => {
    if (role === 'ADMIN') return '/admin';
    if (role === 'VENDOR') return '/vendor';
    if (role === 'KITCHEN_STAFF') return '/kitchen';
    return '/';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(routeByRole(user.role));
    } catch (err) {
      setError(err.message || 'Login failed');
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
      <div className="card" style={{ maxWidth: 440, width: '100%', padding: '2rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div className="brand-icon" style={{ margin: '0 auto 0.75rem', width: 48, height: 48 }}>
            <UtensilsCrossed size={24} />
          </div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 800 }}>Sign in to SmartFoodCourt</h1>
          <p style={{ fontSize: '0.88rem', color: 'var(--slate-500)', marginTop: 4 }}>
            Multi-vendor ordering, kitchen & management portal
          </p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--slate-400)' }} />
              <input
                type="email"
                className="form-control"
                style={{ paddingLeft: 36, width: '100%' }}
                placeholder="you@smartfoodcourt.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--slate-400)' }} />
              <input
                type="password"
                className="form-control"
                style={{ paddingLeft: 36, width: '100%' }}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.4rem' }} disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div style={{ marginTop: '1.35rem', borderTop: '1px solid var(--border-light)', paddingTop: '1rem' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--slate-500)', marginBottom: '0.5rem', textTransform: 'uppercase' }}>
            Quick Demo Credentials
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.label}
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>

        <p style={{ textAlign: 'center', fontSize: '0.88rem', color: 'var(--slate-500)', marginTop: '1.25rem' }}>
          New here?{' '}
          <Link to="/register" style={{ color: 'var(--orange-600)', fontWeight: 700 }}>
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
