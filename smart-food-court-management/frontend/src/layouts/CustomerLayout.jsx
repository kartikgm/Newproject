import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChefHat,
  ClipboardList,
  LogOut,
  ShoppingCart,
  Store,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import NotificationBell from '../components/NotificationBell';

export default function CustomerLayout({ children }) {
  const { user, logout } = useAuth();
  const { cart } = useCart();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="top-navbar">
        <div className="top-navbar-inner">
          <Link to="/" className="brand-logo">
            <span className="brand-icon">
              <UtensilsCrossed size={20} />
            </span>
            <span>
              Smart<span style={{ color: 'var(--orange-500)' }}>FoodCourt</span>
            </span>
          </Link>

          <nav className="nav-links">
            <Link to="/" className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}>
              <Store size={16} /> Browse Stalls
            </Link>
            {user?.role === 'CUSTOMER' && (
              <>
                <Link
                  to="/orders"
                  className={`nav-link ${location.pathname === '/orders' ? 'active' : ''}`}
                >
                  <ClipboardList size={16} /> My Orders
                </Link>
                <Link
                  to="/profile"
                  className={`nav-link ${location.pathname === '/profile' ? 'active' : ''}`}
                >
                  <User size={16} /> Profile
                </Link>
              </>
            )}
            {user?.role === 'VENDOR' && (
              <Link to="/vendor" className="nav-link">
                <Store size={16} /> Vendor Portal
              </Link>
            )}
            {user?.role === 'KITCHEN_STAFF' && (
              <Link to="/kitchen" className="nav-link">
                <ChefHat size={16} /> Kitchen Display
              </Link>
            )}
            {user?.role === 'ADMIN' && (
              <Link to="/admin" className="nav-link">
                <ClipboardList size={16} /> Admin Console
              </Link>
            )}
          </nav>

          <div className="nav-actions">
            {user?.role === 'CUSTOMER' && (
              <Link to="/cart" className="btn btn-primary btn-sm">
                <ShoppingCart size={16} />
                <span>Cart ({cart.total_items || 0})</span>
              </Link>
            )}
            {user ? (
              <>
                <NotificationBell />
                <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout} style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.16)', color: '#fff' }}>
                  <LogOut size={15} /> Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-outline btn-sm" style={{ background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,0.25)' }}>
                  Sign In
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main style={{ flex: 1 }}>{children}</main>

      <footer
        style={{
          background: 'var(--navy-950)',
          color: '#94a3b8',
          padding: '1.25rem',
          fontSize: '0.84rem',
          textAlign: 'center',
        }}
      >
        Smart Food Court Management System • Multi-Vendor Cloud Platform (AWS Three-Tier Architecture Ready)
      </footer>
    </div>
  );
}
