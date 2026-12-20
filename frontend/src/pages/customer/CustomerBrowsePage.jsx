import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import EmptyState from "../../components/EmptyState";
import { IconCart } from "../../components/Icons";
import LoadingSpinner from "../../components/LoadingSpinner";
import ToastBanner from "../../components/ToastBanner";
import { catalogService } from "../../services/catalogService";
import { customerService } from "../../services/customerService";
import { extractErrorMessage, formatCurrency, resolveMediaUrl } from "../../utils/format";

export default function CustomerBrowsePage() {
  const [searchParams] = useSearchParams();
  const [vendors, setVendors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);

  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [categoryId, setCategoryId] = useState(() => searchParams.get("category") || "");
  const [vendorId, setVendorId] = useState("");
  const [dietary, setDietary] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, cRes, mRes] = await Promise.all([
        catalogService.getVendors({ per_page: 50 }),
        catalogService.getCategories(),
        catalogService.getMenuItems({
          search: search.trim() || undefined,
          category_id: categoryId || undefined,
          vendor_id: vendorId || undefined,
          dietary: dietary || undefined,
          per_page: 50,
        }),
      ]);
      setVendors(vRes.data || []);
      setCategories(cRes || []);
      setItems(mRes.data || []);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, vendorId, dietary]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddToCart = async (menuItemId, name) => {
    try {
      await customerService.addToCart({ menu_item_id: menuItemId, quantity: 1 });
      setAlert({ type: "success", message: `Added "${name}" to your cart.` });
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err) });
    }
  };

  const vegItems = items.filter((i) => i.is_vegetarian);
  const nonVegItems = items.filter((i) => !i.is_vegetarian);

  const renderMenuSection = (title, isVeg, sectionItems) => {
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
          <span className="small text-muted d-none d-sm-inline">Click any dish to view related items</span>
        </div>

        <div className="row g-4">
          {sectionItems.map((item) => (
            <div className="col-md-6 col-lg-4" key={item.id}>
              <div className="sfc-card sfc-hover-card h-100 d-flex flex-column overflow-hidden">
                <Link to={`/customer/foods/${item.id}`} className="sfc-img-zoom-wrap text-decoration-none">
                  {item.image_url ? (
                    <img
                      src={resolveMediaUrl(item.image_url)}
                      alt={item.name}
                      className="sfc-food-img"
                    />
                  ) : (
                    <div className="sfc-food-placeholder">No image uploaded</div>
                  )}
                  <span className="sfc-prep-pill">~{item.preparation_time_mins} mins</span>
                </Link>
                <div className="p-3 d-flex flex-column flex-grow-1">
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                    <Link to={`/customer/foods/${item.id}`} className="text-decoration-none text-dark min-w-0">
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
                  <div className="small text-muted mb-2">
                    <Link to={`/customer/vendors/${item.vendor_id}`} className="text-decoration-none">
                      {item.vendor_name}
                    </Link>{" "}
                    • {item.category_name}
                  </div>
                  {item.main_ingredients && (
                    <div className="small px-2 py-1 rounded-2 bg-light border mb-2 text-dark">
                      <span className="text-muted fw-semibold">Main:</span> {item.main_ingredients}
                    </div>
                  )}
                  <p className="small text-secondary flex-grow-1 mb-3">
                    {item.description || "Prepared fresh on order."}
                  </p>
                  <div className="d-flex justify-content-between align-items-center pt-2 border-top gap-2">
                    <span className="fw-bold fs-6">{formatCurrency(item.price)}</span>
                    <div className="d-flex gap-2">
                      <Link to={`/customer/foods/${item.id}`} className="btn btn-sm sfc-btn-outline-clean">
                        Related
                      </Link>
                      <button
                        type="button"
                        className="btn btn-sm sfc-btn-accent"
                        onClick={() => handleAddToCart(item.id, item.name)}
                      >
                        Add to Cart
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

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <div>
          <h3 className="fw-bold mb-1">Explore Food Stalls &amp; Menus</h3>
          <p className="text-muted small mb-0">Mix Veg &amp; Non-Veg dishes from multiple open stalls into one unified order</p>
        </div>
        <Link to="/customer/cart" className="btn sfc-btn-navy d-inline-flex align-items-center gap-2">
          <IconCart size={16} /> Go to Cart &amp; Checkout
        </Link>
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {/* Search & Filters */}
      <div className="sfc-card p-3 mb-4">
        <div className="row g-2 align-items-center">
          <div className="col-md-4">
            <input
              type="text"
              className="form-control"
              placeholder="Search food, main items, cuisine, or stall..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
            >
              <option value="">All Vendors</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.stall_name}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <select
              className="form-select"
              aria-label="Dietary preference"
              value={dietary}
              onChange={(e) => setDietary(e.target.value)}
            >
              <option value="">All (Veg &amp; Non-Veg)</option>
              <option value="veg">Veg Only</option>
              <option value="nonveg">Non-Veg Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* Vendors Strip */}
      {vendors.length > 0 && (
        <div className="mb-4">
          <h5 className="fw-bold mb-2">Approved Food Stalls</h5>
          <div className="row g-3">
            {vendors.map((v) => (
              <div className="col-md-4 col-lg-3" key={v.id}>
                <div className="sfc-card sfc-hover-card p-3 h-100 d-flex flex-column">
                  <div className="d-flex justify-content-between align-items-start mb-1 gap-2">
                    <span className="fw-bold">{v.stall_name}</span>
                    <span
                      className={`badge rounded-pill ${
                        v.is_open
                          ? "bg-success-subtle text-success-emphasis border border-success-subtle"
                          : "bg-secondary-subtle text-secondary-emphasis border"
                      }`}
                    >
                      {v.is_open ? "OPEN" : "CLOSED"}
                    </span>
                  </div>
                  <div className="small text-muted mb-2">{v.cuisine_type || "Food Court Stall"}</div>
                  <Link to={`/customer/vendors/${v.id}`} className="btn btn-sm sfc-btn-outline-clean mt-auto">
                    View Stall Menu
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Menu Items: Above Veg, Below Non-Veg (Side-by-Side) */}
      {loading ? (
        <LoadingSpinner label="Loading menu items..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No menu items found"
          description="No matching dishes are currently available. Try clearing filters or check back after vendors add menu items."
        />
      ) : (
        <>
          {renderMenuSection("Pure Vegetarian Dishes", true, vegItems)}
          {renderMenuSection("Non-Vegetarian Dishes", false, nonVegItems)}
        </>
      )}
    </div>
  );
}
