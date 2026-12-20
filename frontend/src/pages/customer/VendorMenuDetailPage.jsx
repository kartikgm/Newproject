import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import BrandLogo from "../../components/BrandLogo";
import EmptyState from "../../components/EmptyState";
import { IconCart, IconStore } from "../../components/Icons";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { usePortalAuth } from "../../contexts/AuthContext";
import { PORTALS } from "../../services/apiClient";
import { catalogService } from "../../services/catalogService";
import { customerService } from "../../services/customerService";
import { extractErrorMessage, formatCurrency, resolveMediaUrl } from "../../utils/format";

export default function VendorMenuDetailPage({ insidePortal = true }) {
  const { vendorId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated: isCustomerLoggedIn } = usePortalAuth(PORTALS.CUSTOMER);
  const [vendor, setVendor] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    let mounted = true;
    catalogService
      .getVendorDetail(vendorId)
      .then((res) => {
        if (!mounted) return;
        setVendor(res.vendor);
        setItems(res.menu_items || []);
      })
      .catch((err) => {
        if (mounted) setError(extractErrorMessage(err));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [vendorId]);

  const handleAdd = async (item) => {
    if (!isCustomerLoggedIn) {
      navigate("/customer/login");
      return;
    }
    try {
      await customerService.addToCart({ menu_item_id: item.id, quantity: 1 });
      setAlert({ type: "success", message: `Added "${item.name}" to cart.` });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const foodBasePath = insidePortal ? "/customer/foods" : "/foods";
  const vegItems = items.filter((i) => i.is_vegetarian);
  const nonVegItems = items.filter((i) => !i.is_vegetarian);

  const renderSection = (title, isVeg, sectionItems) => {
    if (sectionItems.length === 0) return null;
    return (
      <div className="mb-5">
        <div className="d-flex align-items-center gap-2 mb-3">
          <span className={`sfc-diet-dot ${isVeg ? "sfc-diet-dot-veg" : "sfc-diet-dot-nonveg"}`} />
          <h5 className="fw-bold mb-0">{title}</h5>
          <span className="badge rounded-pill bg-light text-dark border">{sectionItems.length}</span>
        </div>
        <div className="row g-4">
          {sectionItems.map((item) => (
            <div className="col-md-6 col-lg-4" key={item.id}>
              <div className="sfc-card sfc-hover-card h-100 d-flex flex-column overflow-hidden">
                <Link to={`${foodBasePath}/${item.id}`} className="sfc-img-zoom-wrap text-decoration-none">
                  {item.image_url ? (
                    <img src={resolveMediaUrl(item.image_url)} alt={item.name} className="sfc-food-img" />
                  ) : (
                    <div className="sfc-food-placeholder">No image uploaded</div>
                  )}
                  <span className="sfc-prep-pill">~{item.preparation_time_mins} mins</span>
                </Link>
                <div className="p-3 d-flex flex-column flex-grow-1">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                    <Link to={`${foodBasePath}/${item.id}`} className="text-decoration-none text-dark min-w-0">
                      <h6 className="fw-bold mb-0 text-truncate">{item.name}</h6>
                    </Link>
                    <span
                      className={`badge flex-shrink-0 ${
                        item.is_vegetarian
                          ? "bg-success-subtle text-success-emphasis border border-success-subtle"
                          : "bg-danger-subtle text-danger-emphasis border border-danger-subtle"
                      }`}
                    >
                      {item.is_vegetarian ? "VEG" : "NON-VEG"}
                    </span>
                  </div>
                  <div className="small text-muted mb-2">{item.category_name}</div>
                  {item.main_ingredients && (
                    <div className="small px-2 py-1 rounded-2 bg-light border mb-2 text-dark">
                      <span className="text-muted fw-semibold">Main:</span> {item.main_ingredients}
                    </div>
                  )}
                  <p className="small text-secondary flex-grow-1">{item.description || "Freshly prepared."}</p>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top gap-2">
                    <span className="fw-bold">{formatCurrency(item.price)}</span>
                    <div className="d-flex gap-2">
                      <Link to={`${foodBasePath}/${item.id}`} className="btn btn-sm sfc-btn-outline-clean">
                        Related
                      </Link>
                      <button
                        type="button"
                        className="btn btn-sm sfc-btn-accent"
                        disabled={!item.is_available || !vendor.is_open}
                        onClick={() => handleAdd(item)}
                      >
                        {isCustomerLoggedIn ? "Add to Cart" : "Order"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const inner = loading ? (
    <LoadingSpinner label="Loading vendor details..." />
  ) : error ? (
    <div className="alert alert-danger">{error}</div>
  ) : !vendor ? null : (
    <div>
      <Link to={insidePortal ? "/customer/browse" : "/"} className="btn btn-sm sfc-btn-outline-clean mb-3">
        &larr; {insidePortal ? "Back to Browse" : "Back to Food Court"}
      </Link>
      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      <div className="sfc-card p-4 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <h3 className="fw-bold mb-0">{vendor.stall_name}</h3>
            <span
              className={`badge rounded-pill px-3 py-1 ${
                vendor.is_open
                  ? "bg-success-subtle text-success-emphasis border border-success-subtle"
                  : "bg-secondary-subtle text-secondary-emphasis border"
              }`}
            >
              {vendor.is_open ? "OPEN NOW" : "CLOSED"}
            </span>
          </div>
          <div className="text-muted small">
            {vendor.cuisine_type || "Multi-Cuisine"} {vendor.stall_number ? `• Stall ${vendor.stall_number}` : ""}
          </div>
          {vendor.description && <p className="mb-0 mt-2 small text-secondary">{vendor.description}</p>}
        </div>
        {isCustomerLoggedIn ? (
          <Link to="/customer/cart" className="btn sfc-btn-navy d-inline-flex align-items-center gap-2">
            <IconCart size={16} /> View Cart
          </Link>
        ) : (
          <Link to="/customer/login" className="btn sfc-btn-accent">
            Sign In to Order
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No menu items published yet"
          description="This vendor has not published any dishes yet."
          icon={<IconStore size={24} />}
        />
      ) : (
        <>
          {renderSection("Pure Vegetarian Dishes", true, vegItems)}
          {renderSection("Non-Vegetarian Dishes", false, nonVegItems)}
        </>
      )}
    </div>
  );

  if (insidePortal) {
    return inner;
  }

  return (
    <div className="min-vh-100 d-flex flex-column bg-light">
      <header className="sfc-public-header">
        <nav className="navbar navbar-expand-lg py-2 px-3">
          <div className="container">
            <Link className="navbar-brand" to="/">
              <BrandLogo subtitle="Multi-Vendor Dining" light={false} />
            </Link>
            <div className="d-flex align-items-center gap-2 ms-auto">
              <Link to="/customer/login" className="btn sfc-btn-outline-clean btn-sm px-3 py-2">
                Customer Sign In
              </Link>
              <Link to="/customer/register" className="btn sfc-btn-accent btn-sm px-3 py-2">
                Get Started
              </Link>
            </div>
          </div>
        </nav>
      </header>
      <main className="container py-4 flex-grow-1">{inner}</main>
    </div>
  );
}
