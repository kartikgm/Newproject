import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import {
  IconChart,
  IconHome,
  IconLogOut,
  IconMenuBook,
  IconReceipt,
  IconStore,
} from "../components/Icons";
import NotificationBell from "../components/NotificationBell";
import { usePortalAuth } from "../contexts/AuthContext";
import { PORTALS } from "../services/apiClient";

export default function VendorLayout() {
  const { user, context, logout } = usePortalAuth(PORTALS.VENDOR);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/vendor/login");
  };

  const initials = (user?.full_name || "V").slice(0, 2).toUpperCase();

  return (
    <div className="sfc-dashboard-shell flex-column flex-lg-row">
      <aside className="sfc-sidebar p-3">
        <div className="d-flex justify-content-between align-items-center mb-lg-3 pb-lg-3 border-bottom border-secondary border-opacity-25">
          <NavLink to="/vendor/dashboard" className="text-decoration-none">
            <BrandLogo subtitle="Vendor Partner Portal" />
          </NavLink>
          <button
            className="btn btn-sm btn-outline-light d-lg-none"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#vendorSidebarNav"
          >
            Menu
          </button>
        </div>

        <div className="collapse d-lg-flex flex-column flex-grow-1" id="vendorSidebarNav">
          <div className="px-3 py-2 rounded-3 bg-white bg-opacity-10 mb-3 mt-2 mt-lg-0">
            <div className="small fw-bold text-white text-truncate">
              {context?.vendor?.stall_name || "Vendor Stall"}
            </div>
            <div className="text-secondary" style={{ fontSize: "0.75rem" }}>
              Stall {context?.vendor?.stall_number || "Partner"}
            </div>
          </div>

          <nav className="nav flex-column gap-1 flex-grow-1">
            <NavLink className="nav-link" to="/vendor/dashboard">
              <IconHome size={17} /> Sales Overview
            </NavLink>
            <NavLink className="nav-link" to="/vendor/orders">
              <IconReceipt size={17} /> Incoming Orders
            </NavLink>
            <NavLink className="nav-link" to="/vendor/menu">
              <IconMenuBook size={17} /> Menu Management
            </NavLink>
            <NavLink className="nav-link" to="/vendor/reports">
              <IconChart size={17} /> Sales Reports
            </NavLink>
            <NavLink className="nav-link" to="/vendor/profile">
              <IconStore size={17} /> Stall Profile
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
            <span className="badge rounded-pill bg-dark text-white px-3 py-1">VENDOR</span>
            <span className="text-muted small d-none d-sm-inline">Vendor Operations Workspace</span>
          </div>
          <div className="d-flex align-items-center gap-3">
            <NotificationBell portal={PORTALS.VENDOR} />
            <div className="d-flex align-items-center gap-2">
              <span className="sfc-avatar-pill">{initials}</span>
              <span className="small fw-semibold d-none d-md-inline">{user?.full_name}</span>
            </div>
          </div>
        </header>

        <main className="p-3 p-md-4 flex-grow-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
