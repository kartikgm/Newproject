import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import EmptyState from "../components/EmptyState";
import { IconArrowRight, IconCart, IconStore } from "../components/Icons";
import LoadingSpinner from "../components/LoadingSpinner";
import { usePortalAuth } from "../contexts/AuthContext";
import { PORTALS } from "../services/apiClient";
import { catalogService } from "../services/catalogService";
import { resolveMediaUrl } from "../utils/format";

export default function StallsPage() {
  const { isAuthenticated: isCustomerLoggedIn } = usePortalAuth(PORTALS.CUSTOMER);
  const [vendors, setVendors] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function loadStalls() {
      try {
        const [vRes, mRes] = await Promise.all([
          catalogService.getVendors({ per_page: 24 }),
          catalogService.getMenuItems({ per_page: 100 }),
        ]);
        if (!mounted) return;
        setVendors(vRes.data || []);
        setMenuItems(mRes.data || []);
      } catch {
        if (mounted) setError("Unable to load food court stalls right now.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadStalls();
    return () => {
      mounted = false;
    };
  }, []);

  const stallDetailBase = isCustomerLoggedIn ? "/customer/vendors" : "/stalls";
  const menuBrowseBase = isCustomerLoggedIn ? "/customer/browse" : "/menu";

  return (
    <div className="min-vh-100 d-flex flex-column bg-light">
      <header className="sfc-public-header">
        <nav className="navbar navbar-expand-lg py-2 px-3">
          <div className="container">
            <Link className="navbar-brand" to="/">
              <BrandLogo subtitle="Multi-Vendor Dining" light={false} />
            </Link>
            <div className="d-flex align-items-center gap-2 ms-auto">
              <Link to="/" className="btn btn-sm sfc-btn-outline-clean px-3 py-2">
                Home
              </Link>
              <Link to={menuBrowseBase} className="btn btn-sm sfc-btn-outline-clean px-3 py-2">
                Full Menu
              </Link>
              {isCustomerLoggedIn ? (
                <>
                  <Link
                    to="/customer/cart"
                    className="btn btn-sm sfc-btn-navy px-3 py-2 d-inline-flex align-items-center gap-1"
                  >
                    <IconCart size={15} /> Cart
                  </Link>
                  <Link to="/customer/dashboard" className="btn btn-sm sfc-btn-accent px-3 py-2">
                    Dashboard
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/customer/login" className="btn btn-sm sfc-btn-outline-clean px-3 py-2">
                    Customer Sign In
                  </Link>
                  <Link to="/customer/register" className="btn btn-sm sfc-btn-accent px-3 py-2">
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </nav>
      </header>

      <main className="container py-4 py-md-5 flex-grow-1">
        <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
          <div>
            <Link to="/" className="small text-decoration-none fw-semibold d-inline-block mb-2">
              &larr; Back to Food Court Home
            </Link>
            <h2 className="fw-bold mb-1">Food Court Stalls</h2>
            <p className="text-muted small mb-0">
              Explore approved vendor stalls currently operating across the food court
            </p>
          </div>
          <Link to={menuBrowseBase} className="btn btn-sm sfc-btn-navy px-3 py-2">
            Browse All Dishes
          </Link>
        </div>

        {error && <div className="alert alert-warning">{error}</div>}

        {loading ? (
          <LoadingSpinner label="Loading approved food stalls..." />
        ) : vendors.length === 0 ? (
          <EmptyState
            title="No food stalls available yet"
            description="Approved food court vendors and their live menus will appear here once onboarded."
            action={
              <Link to="/vendor/apply" className="btn sfc-btn-accent px-4">
                Become a Vendor
              </Link>
            }
          />
        ) : (
          <div className="row g-4">
            {vendors.map((vendor) => {
              const stallDishCount = menuItems.filter((m) => m.vendor_id === vendor.id).length;
              return (
                <div className="col-md-6 col-lg-4" key={vendor.id}>
                  <div className="sfc-card sfc-hover-card h-100 d-flex flex-column overflow-hidden">
                    <div className="sfc-img-zoom-wrap">
                      {vendor.logo_url ? (
                        <img
                          src={resolveMediaUrl(vendor.logo_url)}
                          alt={vendor.stall_name}
                          className="sfc-food-img"
                        />
                      ) : (
                        <div className="sfc-food-placeholder">
                          <IconStore size={26} />
                          <span>Stall {vendor.stall_number || "Partner"}</span>
                        </div>
                      )}
                      {vendor.stall_number && (
                        <span className="sfc-prep-pill">Stall {vendor.stall_number}</span>
                      )}
                    </div>
                    <div className="p-4 d-flex flex-column flex-grow-1">
                      <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                        <div>
                          <h5 className="fw-bold mb-0">{vendor.stall_name}</h5>
                          <div className="small text-muted mt-1">
                            {vendor.cuisine_type || "Food Court Stall"} • {stallDishCount}{" "}
                            {stallDishCount === 1 ? "dish" : "dishes"}
                          </div>
                        </div>
                        <span
                          className={`badge rounded-pill px-2 py-1 fw-semibold ${
                            vendor.is_open
                              ? "bg-success-subtle text-success-emphasis border border-success-subtle"
                              : "bg-secondary-subtle text-secondary-emphasis border"
                          }`}
                        >
                          {vendor.is_open ? "OPEN NOW" : "CLOSED"}
                        </span>
                      </div>
                      <p className="small text-secondary flex-grow-1 mb-3">
                        {vendor.description || "Freshly cooked dishes available for quick counter pickup."}
                      </p>
                      <Link
                        to={`${stallDetailBase}/${vendor.id}`}
                        className="btn sfc-btn-navy w-100 d-inline-flex align-items-center justify-content-center gap-2"
                      >
                        Explore Menu <IconArrowRight size={15} />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
