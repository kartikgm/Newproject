import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';

export default function SidebarLayout({
  portalTitle,
  subtitle,
  navItems,
  activeTab,
  onTabChange,
  children,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div className="brand-logo" style={{ padding: '0.35rem 0.25rem' }}>
          <span className="brand-icon">
            <UtensilsCrossed size={20} />
          </span>
          <div>
            <div style={{ fontSize: '1rem', fontWeight: 800, lineHeight: 1.15 }}>
              Smart<span style={{ color: 'var(--orange-500)' }}>FoodCourt</span>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 500 }}>{portalTitle}</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-item ${activeTab === item.id ? 'active' : ''}`}
                onClick={() => onTabChange(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '0.85rem', marginTop: '0.85rem' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#f8fafc' }}>{user?.full_name}</div>
          <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '0.65rem' }}>{user?.email}</div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.06)',
              borderColor: 'rgba(255,255,255,0.16)',
              color: '#fff',
            }}
            onClick={handleLogout}
          >
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div>
            <h1 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--navy-900)' }}>{portalTitle}</h1>
            {subtitle && <p style={{ fontSize: '0.82rem', color: 'var(--slate-500)' }}>{subtitle}</p>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span className="badge badge-confirmed">{user?.role}</span>
            <NotificationBell />
          </div>
        </header>

        <main className="dashboard-content">{children}</main>
      </div>
    </div>
  );
}
