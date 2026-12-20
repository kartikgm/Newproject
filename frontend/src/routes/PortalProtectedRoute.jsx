import React, { useEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import { IconShield } from "../components/Icons";
import LoadingSpinner from "../components/LoadingSpinner";
import { useAllPortalSessions, usePortalAuth } from "../contexts/AuthContext";
import { PORTALS, ROLE_FOR_PORTAL } from "../services/apiClient";

const PORTAL_LABELS = {
  [PORTALS.CUSTOMER]: "Customer",
  [PORTALS.VENDOR]: "Vendor",
  [PORTALS.ADMIN]: "Admin",
};

export default function PortalProtectedRoute({ portal, loginPath }) {
  const { isAuthenticated, user, verifySession } = usePortalAuth(portal);
  const allSessions = useAllPortalSessions();
  const [checking, setChecking] = useState(true);
  const [verified, setVerified] = useState(false);
  const location = useLocation();

  useEffect(() => {
    let active = true;
    async function runCheck() {
      if (!isAuthenticated) {
        if (active) {
          setVerified(false);
          setChecking(false);
        }
        return;
      }
      const res = await verifySession();
      if (active) {
        setVerified(Boolean(res && res.user?.role === ROLE_FOR_PORTAL[portal]));
        setChecking(false);
      }
    }
    runCheck();
    return () => {
      active = false;
    };
  }, [portal, isAuthenticated, verifySession]);

  if (checking) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light">
        <LoadingSpinner label={`Verifying ${PORTAL_LABELS[portal] || portal} portal session...`} />
      </div>
    );
  }

  if (!verified || !user || user.role !== ROLE_FOR_PORTAL[portal]) {
    // Detect if the user is currently logged into a DIFFERENT role's portal
    const otherPortal = Object.values(PORTALS).find(
      (p) =>
        p !== portal &&
        allSessions[p]?.accessToken &&
        allSessions[p]?.user?.role === ROLE_FOR_PORTAL[p]
    );

    if (otherPortal) {
      return (
        <div className="sfc-portal-auth-bg">
          <div className="sfc-card p-4 p-md-5 text-center shadow-lg w-100" style={{ maxWidth: 480 }}>
            <div className="mb-3 d-flex justify-content-center">
              <BrandLogo subtitle="Access Control" light={false} />
            </div>
            <div
              className="mx-auto mb-3 d-inline-flex align-items-center justify-content-center rounded-circle bg-danger-subtle text-danger"
              style={{ width: 56, height: 56 }}
            >
              <IconShield size={26} />
            </div>
            <span className="badge rounded-pill bg-danger-subtle text-danger-emphasis border border-danger-subtle mb-2">
              403 • UNAUTHORIZED ACCESS
            </span>
            <h4 className="fw-bold mb-2">Portal Access Denied</h4>
            <p className="text-muted small mb-4">
              You are currently signed in to the <strong>{PORTAL_LABELS[otherPortal]}</strong> portal and cannot access the{" "}
              <strong>{PORTAL_LABELS[portal]}</strong> dashboard.
            </p>
            <div className="d-grid gap-2">
              <Link to={`/${otherPortal}/dashboard`} className="btn sfc-btn-accent py-2">
                Return to {PORTAL_LABELS[otherPortal]} Dashboard
              </Link>
              <Link to={loginPath} className="btn sfc-btn-outline-clean py-2">
                Sign In with {PORTAL_LABELS[portal]} Credentials
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return <Navigate to={loginPath} state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}
