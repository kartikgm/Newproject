import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import BrandLogo from "../components/BrandLogo";
import EmptyState from "../components/EmptyState";
import { IconCart, IconSearch, IconStore } from "../components/Icons";
import LoadingSpinner from "../components/LoadingSpinner";
import ToastBanner from "../components/ToastBanner";
import { usePortalAuth } from "../contexts/AuthContext";
import { PORTALS } from "../services/apiClient";
import { catalogService } from "../services/catalogService";
import { customerService } from "../services/customerService";
import { extractErrorMessage, formatCurrency, resolveMediaUrl } from "../utils/format";

export default function CategoryMenuPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated: isCustomerLoggedIn } = usePortalAuth(PORTALS.CUSTOMER);

  const selectedCategoryId = searchParams.get("category") || "";
  const urlSearch = searchParams.get("search") || "";

  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [searchInput, setSearchInput] = useState(urlSearch);
  const [dietFilter, setDietFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const loadMenu = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, mRes] = await Promise.all([
        catalogService.getCategories(),
        catalogService.getMenuItems({
          category_id: selectedCategoryId || undefined,
          search: urlSearch.trim() || undefined,
          dietary: dietFilter === "all" ? undefined : dietFilter,
          per_page: 50,
        }),
      ]);
      setCategories(cRes || []);
      setItems(mRes.data || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err, "Unable to load menu.") });
    } finally {
      setLoading(false);
    }
  }, [selectedCategoryId, urlSearch, dietFilter]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const activeCategory = categories.find((c) => String(c.id) === String(selectedCategoryId));

  const updateFilters = (nextCat, nextSearch) => {
    const params = {};
    if (nextCat) params.category = String(nextCat);
    if (nextSearch && nextSearch.trim()) params.search = nextSearch.trim();
    setSearchParams(params);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    updateFilters(selectedCategoryId, searchInput);
  };

  const handleQuickAdd = async (e, item) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isCustomerLoggedIn) {
      navigate("/customer/login");
      return;
    }
    try {
      await customerService.addToCart({ menu_item_id: item.id, quantity: 1 });
      setAlert({ type: "success", message: `Added "${item.name}" to your cart.` });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const vegDishes = items.filter((i) => i.is_vegetarian);
  const nonVegDishes = items.filter((i) => !i.is_vegetarian);
  const foodDetailBase = isCustomerLoggedIn ? "/customer/foods" : "/foods";

  const renderSection = (title, isVeg, sectionItems) => {
    if (sectionItems.length === 0) return null;
    return (
      <div className="mb-5">
        <div className="d-flex align-items-center justify-content-between mb-3 pb-2 border-bottom">
          <div className="d-flex align-items-center gap-2">
            <span className={`sfc-diet-dot ${isVeg ? "sfc-diet-dot-veg" : "sfc-diet-dot-nonveg"}`} />
            <h5 className="fw-bold mb-0">{title}</h5>
            <span
              className={`badge rounded-pill ${
                isVeg
                  ? "bg-success-subtle text-success-emphasis border border-success-subtle"
                  : "bg-danger-subtle text-danger-emphasis border border-danger-subtle"
              }`}
            >
              {sectionItems.length}
            </span>
          </div>
          <span className="small text-muted d-none d-sm-inline">Click any dish to see related items</span>
        </div>

        <div className="row g-4">
          {sectionItems.map((item) => (
            <div className="col-md-6 col-lg-4" key={item.id}>
              <Link
                to={`${foodDetailBase}/${item.id}`}
                className="sfc-card sfc-hover-card h-100 d-flex flex-column overflow-hidden text-decoration-none text-dark"
              >
                <div className="sfc-img-zoom-wrap">
                  {item.image_url ? (
                    <img
                      src={resolveMediaUrl(item.image_url)}
                      alt={item.name}
                      className="sfc-food-img"
                    />
                  ) : (
                    <div className="sfc-food-placeholder">
                      <IconStore size={24} />
                      <span>Prepared Fresh</span>
                    </div>
                  )}
                  <span className="sfc-prep-pill">~{item.preparation_time_mins} mins</span>
                </div>

                <div className="p-3 p-md-4 d-flex flex-column flex-grow-1">
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                    <div className="d-flex align-items-center gap-2 min-w-0 flex-grow-1">
                      <span
                        className={`sfc-diet-dot flex-shrink-0 ${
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
                      style={{ fontSize: "0.66rem" }}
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

                  <p className="small text-secondary flex-grow-1 mb-3">
                    {item.description || "Prepared fresh to order at the stall."}
                  </p>

                  <div className="d-flex justify-content-between align-items-center pt-2 border-top gap-2">
                    <span className="fw-bold fs-5 text-dark">{formatCurrency(item.price)}</span>
                    <button
                      type="button"
                      className="btn btn-sm sfc-btn-accent px-3 py-1"
                      onClick={(e) => handleQuickAdd(e, item)}
                    >
                      {isCustomerLoggedIn ? "Add to Cart" : "Order"}
                    </button>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>
    );
  };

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
              {isCustomerLoggedIn ? (
                <>
                  <Link to="/customer/cart" className="btn btn-sm sfc-btn-navy px-3 py-2 d-inline-flex align-items-center gap-1">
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
        {/* Page Header + Search & Dietary Controls */}
        <div className="sfc-card p-4 mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
            <div>
              <Link to="/" className="small text-decoration-none fw-semibold d-inline-block mb-2">
                &larr; Back to Food Court Home
              </Link>
              <h2 className="fw-bold mb-1">
                {activeCategory ? activeCategory.name : urlSearch ? `Results for "${urlSearch}"` : "Full Food Court Menu"}
              </h2>
              <p className="text-muted small mb-0">
                {activeCategory?.description ||
                  "Browse Veg and Non-Veg dishes across approved stalls. Click any dish to view related items."}
              </p>
            </div>

            <div className="btn-group btn-group-sm" role="group" aria-label="Dietary filter">
              <button
                type="button"
                className={`btn ${dietFilter === "all" ? "sfc-btn-navy" : "sfc-btn-outline-clean"}`}
                onClick={() => setDietFilter("all")}
              >
                All
              </button>
              <button
                type="button"
                className={`btn ${dietFilter === "veg" ? "btn-success" : "sfc-btn-outline-clean"}`}
                onClick={() => setDietFilter("veg")}
              >
                Veg Only
              </button>
              <button
                type="button"
                className={`btn ${dietFilter === "nonveg" ? "btn-danger" : "sfc-btn-outline-clean"}`}
                onClick={() => setDietFilter("nonveg")}
              >
                Non-Veg Only
              </button>
            </div>
          </div>

          <form onSubmit={handleSearchSubmit} className="row g-2 align-items-center mb-3">
            <div className="col-md-9">
              <div className="input-group">
                <span className="input-group-text bg-white text-muted">
                  <IconSearch size={16} />
                </span>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search dish name, main items (paneer, chicken), or stall..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
            </div>
            <div className="col-md-3 d-flex gap-2">
              <button type="submit" className="btn sfc-btn-accent flex-grow-1">
                Search
              </button>
              {(selectedCategoryId || urlSearch) && (
                <button
                  type="button"
                  className="btn sfc-btn-outline-clean"
                  onClick={() => {
                    setSearchInput("");
                    setDietFilter("all");
                    updateFilters("", "");
                  }}
                >
                  Reset
                </button>
              )}
            </div>
          </form>

          {/* Category Quick-Switch Pills */}
          {categories.length > 0 && (
            <div className="d-flex flex-wrap gap-2 pt-2 border-top">
              <button
                type="button"
                onClick={() => updateFilters("", searchInput)}
                className={`btn btn-sm rounded-pill px-3 ${
                  !selectedCategoryId ? "sfc-btn-navy" : "sfc-btn-outline-clean"
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => updateFilters(cat.id, searchInput)}
                  className={`btn btn-sm rounded-pill px-3 ${
                    String(selectedCategoryId) === String(cat.id)
                      ? "sfc-btn-accent"
                      : "sfc-btn-outline-clean"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <ToastBanner alert={alert} onClose={() => setAlert(null)} />

        {loading ? (
          <LoadingSpinner label="Loading dishes..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No dishes found for this selection"
            description="Try switching categories or clearing your search filter."
            action={
              <button
                type="button"
                className="btn btn-sm sfc-btn-accent"
                onClick={() => {
                  setSearchInput("");
                  setDietFilter("all");
                  updateFilters("", "");
                }}
              >
                View Full Menu
              </button>
            }
          />
        ) : (
          <>
            {renderSection("Pure Vegetarian Dishes", true, vegDishes)}
            {renderSection("Non-Vegetarian Dishes", false, nonVegDishes)}
          </>
        )}
      </main>
    </div>
  );
}
