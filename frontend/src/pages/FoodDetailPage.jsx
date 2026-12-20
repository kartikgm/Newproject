import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import EmptyState from "../components/EmptyState";
import { IconArrowRight, IconCart, IconClock, IconStore } from "../components/Icons";
import LoadingSpinner from "../components/LoadingSpinner";
import ToastBanner from "../components/ToastBanner";
import { usePortalAuth } from "../contexts/AuthContext";
import { PORTALS } from "../services/apiClient";
import { catalogService } from "../services/catalogService";
import { customerService } from "../services/customerService";
import { extractErrorMessage, formatCurrency, resolveMediaUrl } from "../utils/format";

function RelatedDishCard({ item, basePath }) {
  return (
    <div className="col-md-6 col-lg-4">
      <Link
        to={`${basePath}/${item.id}`}
        className="sfc-card sfc-hover-card h-100 d-flex flex-column overflow-hidden text-decoration-none text-dark"
      >
        <div className="sfc-img-zoom-wrap">
          {item.image_url ? (
            <img
              src={resolveMediaUrl(item.image_url)}
              alt={item.name}
              className="sfc-food-img"
              style={{ height: 155 }}
            />
          ) : (
            <div className="sfc-food-placeholder" style={{ height: 155 }}>
              <IconStore size={22} />
              <span>Prepared Fresh</span>
            </div>
          )}
          <span className="sfc-prep-pill">~{item.preparation_time_mins} mins</span>
        </div>
        <div className="p-3 d-flex flex-column flex-grow-1">
          <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
            <div className="d-flex align-items-center gap-2 min-w-0">
              <span
                className={`sfc-diet-dot ${
                  item.is_vegetarian ? "sfc-diet-dot-veg" : "sfc-diet-dot-nonveg"
                }`}
              />
              <h6 className="fw-bold mb-0 text-truncate">{item.name}</h6>
            </div>
            <span
              className={`badge flex-shrink-0 ${
                item.is_vegetarian
                  ? "bg-success-subtle text-success-emphasis border border-success-subtle"
                  : "bg-danger-subtle text-danger-emphasis border border-danger-subtle"
              }`}
              style={{ fontSize: "0.64rem" }}
            >
              {item.is_vegetarian ? "VEG" : "NON-VEG"}
            </span>
          </div>
          <div className="small text-muted mb-2 text-truncate">
            {item.vendor_name} • {item.category_name}
          </div>
          {item.main_ingredients && (
            <div className="small px-2 py-1 rounded-2 bg-light border mb-2 text-dark text-truncate">
              <span className="text-muted fw-semibold">Main:</span> {item.main_ingredients}
            </div>
          )}
          <div className="d-flex justify-content-between align-items-center mt-auto pt-2 border-top">
            <span className="fw-bold text-dark">{formatCurrency(item.price)}</span>
            <span className="small fw-semibold d-inline-flex align-items-center gap-1" style={{ color: "#ea580c" }}>
              View Dish <IconArrowRight size={14} />
            </span>
          </div>
        </div>
      </Link>
    </div>
  );
}

export default function FoodDetailPage({ insidePortal = false }) {
  const { itemId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated: isCustomerLoggedIn } = usePortalAuth(PORTALS.CUSTOMER);

  const [item, setItem] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");
    setQuantity(1);
    catalogService
      .getMenuItemDetail(itemId)
      .then((res) => {
        if (mounted) setItem(res);
      })
      .catch((err) => {
        if (mounted) setError(extractErrorMessage(err, "Unable to load food details."));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [itemId]);

  const handleAddToCart = async () => {
    if (!isCustomerLoggedIn) {
      navigate("/customer/login");
      return;
    }
    setAdding(true);
    setAlert(null);
    try {
      await customerService.addToCart({ menu_item_id: item.id, quantity });
      setAlert({ type: "success", message: `Added ${quantity}x "${item.name}" to your cart.` });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setAdding(false);
    }
  };

  const baseFoodPath = insidePortal ? "/customer/foods" : "/foods";
  const backPath = insidePortal ? "/customer/browse" : "/";

  const content = loading ? (
    <LoadingSpinner label="Loading dish & related items..." />
  ) : error ? (
    <div className="alert alert-danger">{error}</div>
  ) : !item ? null : (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <Link to={backPath} className="btn btn-sm sfc-btn-outline-clean">
          &larr; {insidePortal ? "Back to Browse" : "Back to Food Court"}
        </Link>
        {isCustomerLoggedIn && (
          <Link to="/customer/cart" className="btn btn-sm sfc-btn-navy d-inline-flex align-items-center gap-2">
            <IconCart size={15} /> Go to Cart
          </Link>
        )}
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {/* Main Dish Showcase */}
      <div className="sfc-card overflow-hidden mb-5">
        <div className="row g-0 align-items-stretch">
          <div className="col-lg-5">
            {item.image_url ? (
              <img
                src={resolveMediaUrl(item.image_url)}
                alt={item.name}
                className="w-100 h-100 object-fit-cover"
                style={{ minHeight: 300, maxHeight: 400 }}
              />
            ) : (
              <div className="sfc-food-placeholder h-100" style={{ minHeight: 300 }}>
                <IconStore size={32} />
                <span>Prepared Fresh at Stall</span>
              </div>
            )}
          </div>
          <div className="col-lg-7 p-4 p-md-5 d-flex flex-column">
            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span
                className={`sfc-diet-dot ${
                  item.is_vegetarian ? "sfc-diet-dot-veg" : "sfc-diet-dot-nonveg"
                }`}
              />
              <span
                className={`badge ${
                  item.is_vegetarian
                    ? "bg-success-subtle text-success-emphasis border border-success-subtle"
                    : "bg-danger-subtle text-danger-emphasis border border-danger-subtle"
                }`}
              >
                {item.is_vegetarian ? "PURE VEG" : "NON-VEG"}
              </span>
              <span className="badge bg-light text-dark border">{item.category_name}</span>
              <span className="badge bg-light text-dark border d-inline-flex align-items-center gap-1">
                <IconClock size={12} /> ~{item.preparation_time_mins} mins
              </span>
            </div>

            <h2 className="fw-bold mb-1">{item.name}</h2>
            <div className="small text-muted mb-3">
              Prepared by{" "}
              <Link
                to={isCustomerLoggedIn ? `/customer/vendors/${item.vendor_id}` : `/stalls/${item.vendor_id}`}
                className="fw-semibold text-decoration-none"
              >
                {item.vendor_name}
              </Link>
            </div>

            {item.main_ingredients && (
              <div className="p-3 rounded-3 bg-light border mb-3">
                <div className="small text-muted fw-semibold text-uppercase" style={{ fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                  Main Items Included
                </div>
                <div className="fw-semibold text-dark mt-1">{item.main_ingredients}</div>
              </div>
            )}

            <p className="text-secondary mb-4 flex-grow-1">
              {item.description || "Freshly prepared to order at the food court stall."}
            </p>

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pt-3 border-top">
              <div>
                <div className="small text-muted">Price</div>
                <div className="fs-3 fw-bold text-dark">{formatCurrency(item.price)}</div>
              </div>

              <div className="d-flex align-items-center gap-3">
                {isCustomerLoggedIn && (
                  <div className="input-group" style={{ width: 120 }}>
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    >
                      -
                    </button>
                    <span className="form-control text-center fw-semibold">{quantity}</span>
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    >
                      +
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  className="btn sfc-btn-accent btn-lg px-4 d-inline-flex align-items-center gap-2"
                  disabled={adding || !item.is_available || !item.vendor_is_open}
                  onClick={handleAddToCart}
                >
                  <IconCart size={18} />
                  {!item.is_available || !item.vendor_is_open
                    ? "Currently Unavailable"
                    : isCustomerLoggedIn
                    ? adding
                      ? "Adding..."
                      : "Add to Cart"
                    : "Sign In to Order"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Related Foods: Same Category */}
      <div className="mb-5">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <div>
            <span className="text-uppercase fw-bold small" style={{ color: "#ea580c", letterSpacing: "0.06em" }}>
              Related Dishes
            </span>
            <h4 className="fw-bold mb-0 mt-1">More in {item.category_name}</h4>
          </div>
        </div>
        {(item.related_by_category || []).length === 0 ? (
          <EmptyState
            title={`No other dishes in ${item.category_name} yet`}
            description="Check other stalls or categories below for more options."
          />
        ) : (
          <div className="row g-4">
            {item.related_by_category.map((rel) => (
              <RelatedDishCard key={rel.id} item={rel} basePath={baseFoodPath} />
            ))}
          </div>
        )}
      </div>

      {/* Related Foods: Same Vendor Stall */}
      <div>
        <div className="d-flex justify-content-between align-items-center mb-3">
          <div>
            <span className="text-uppercase fw-bold small" style={{ color: "#ea580c", letterSpacing: "0.06em" }}>
              From The Same Stall
            </span>
            <h4 className="fw-bold mb-0 mt-1">More from {item.vendor_name}</h4>
          </div>
          <Link
            to={isCustomerLoggedIn ? `/customer/vendors/${item.vendor_id}` : `/stalls/${item.vendor_id}`}
            className="btn btn-sm sfc-btn-navy"
          >
            View Full Stall Menu
          </Link>
        </div>
        {(item.related_by_vendor || []).length === 0 ? (
          <EmptyState
            title={`No other dishes from ${item.vendor_name} yet`}
            description="This stall currently features this signature dish."
          />
        ) : (
          <div className="row g-4">
            {item.related_by_vendor.map((rel) => (
              <RelatedDishCard key={rel.id} item={rel} basePath={baseFoodPath} />
            ))}
          </div>
        )}
      </div>
    </>
  );

  if (insidePortal) {
    return <div>{content}</div>;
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
              {isCustomerLoggedIn ? (
                <Link to="/customer/dashboard" className="btn sfc-btn-accent btn-sm px-3 py-2">
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/customer/login" className="btn sfc-btn-outline-clean btn-sm px-3 py-2">
                    Customer Sign In
                  </Link>
                  <Link to="/customer/register" className="btn sfc-btn-accent btn-sm px-3 py-2">
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </nav>
      </header>

      <main className="container py-4 py-md-5 flex-grow-1">{content}</main>
    </div>
  );
}
