import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import {
  IconChart,
  IconHome,
  IconLogOut,
  IconMenuBook,
  IconReceipt,
  IconSettings,
  IconShield,
  IconStore,
  IconTag,
  IconUser,
  IconUsers,
  IconWallet,
} from "../components/Icons";
import NotificationBell from "../components/NotificationBell";
import { usePortalAuth } from "../contexts/AuthContext";
import { PORTALS } from "../services/apiClient";

export default function AdminLayout() {
  const { user, logout } = usePortalAuth(PORTALS.ADMIN);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/admin/login");
  };

  const initials = (user?.full_name || "A").slice(0, 2).toUpperCase();

  return (
    <div className="sfc-dashboard-shell flex-column flex-lg-row">
      <aside className="sfc-sidebar p-3">
        <div className="d-flex justify-content-between align-items-center mb-lg-3 pb-lg-3 border-bottom border-secondary border-opacity-25">
          <NavLink to="/admin/dashboard" className="text-decoration-none">
            <BrandLogo subtitle="Central Administration" />
          </NavLink>
          <button
            className="btn btn-sm btn-outline-light d-lg-none"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#adminSidebarNav"
          >
            Menu
          </button>
        </div>

        <div className="collapse d-lg-flex flex-column flex-grow-1" id="adminSidebarNav">
          <nav className="nav flex-column gap-1 flex-grow-1 mt-2 mt-lg-0">
            <div className="sfc-sidebar-label">Overview</div>
            <NavLink className="nav-link" to="/admin/dashboard">
              <IconHome size={16} /> Dashboard Overview
            </NavLink>
            <div className="sfc-sidebar-label mt-3">Management</div>
            <NavLink className="nav-link" to="/admin/customers">
              <IconUsers size={16} /> Customer Management
            </NavLink>
            <NavLink className="nav-link" to="/admin/vendors">
              <IconStore size={16} /> Vendor Management
            </NavLink>
            <NavLink className="nav-link" to="/admin/orders">
              <IconReceipt size={16} /> Order Management
            </NavLink>
            <NavLink className="nav-link" to="/admin/users">
              <IconUsers size={16} /> All Accounts
            </NavLink>
            <NavLink className="nav-link" to="/admin/categories">
              <IconTag size={16} /> Categories
            </NavLink>
            <NavLink className="nav-link" to="/admin/menus">
              <IconMenuBook size={16} /> Menu Catalog
            </NavLink>
            <div className="sfc-sidebar-label mt-3">Insights &amp; System</div>
            <NavLink className="nav-link" to="/admin/reports">
              <IconChart size={16} /> Reports &amp; Analytics
            </NavLink>
            <NavLink className="nav-link" to="/admin/payments">
              <IconWallet size={16} /> Payments
            </NavLink>
            <NavLink className="nav-link" to="/admin/audit-logs">
              <IconShield size={16} /> Audit Logs
            </NavLink>
            <NavLink className="nav-link" to="/admin/profile">
              <IconUser size={16} /> Profile Settings
            </NavLink>
            <NavLink className="nav-link" to="/admin/settings">
              <IconSettings size={16} /> Settings
            </NavLink>
          </nav>

          <div className="pt-3 mt-3 border-top border-secondary border-opacity-25">
            <div className="small text-secondary mb-2 text-truncate">{user?.email}</div>
            <button
              type="button"
              className="btn btn-sm btn-outline-light w-100 d-inline-flex align-items-center justify-content-center gap-2"
              onClick={handleLogout}
            >
              <IconLogOut size={15} /> Sign Out
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-grow-1 d-flex flex-column min-w-0">
        <header className="sfc-topbar">
          <div className="d-flex align-items-center gap-2">
            <span className="badge rounded-pill bg-danger-subtle text-danger-emphasis border border-danger-subtle px-3 py-1">
              ADMIN
            </span>
            <span className="text-muted small d-none d-sm-inline">Food Court Central Administration</span>
          </div>
          <div className="d-flex align-items-center gap-3">
            <NotificationBell portal={PORTALS.ADMIN} />
            <NavLink to="/admin/profile" className="d-flex align-items-center gap-2 text-decoration-none text-dark">
              <span className="sfc-avatar-pill">{initials}</span>
              <span className="small fw-semibold d-none d-md-inline">{user?.full_name}</span>
            </NavLink>
          </div>
        </header>

        <main className="p-3 p-md-4 flex-grow-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
