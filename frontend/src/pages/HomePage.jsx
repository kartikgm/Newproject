import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import foodHallCounterImg from "../assets/food-hall-counter.jpg";
import heroFoodImg from "../assets/hero-food-spread.jpg";
import BrandLogo from "../components/BrandLogo";
import {
  IconArrowRight,
  IconCart,
  IconCheckCircle,
  IconClock,
  IconReceipt,
  IconSearch,
  IconShield,
  IconTag,
} from "../components/Icons";
import LoadingSpinner from "../components/LoadingSpinner";
import { usePortalAuth } from "../contexts/AuthContext";
import { PORTALS } from "../services/apiClient";
import { catalogService } from "../services/catalogService";
import { resolveMediaUrl } from "../utils/format";

export default function HomePage() {
  const { isAuthenticated: isCustomerLoggedIn } = usePortalAuth(PORTALS.CUSTOMER);
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const carouselRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    async function loadCatalogPreview() {
      try {
        const [cRes, mRes] = await Promise.all([
          catalogService.getCategories(),
          catalogService.getMenuItems({ per_page: 40 }),
        ]);
        if (!mounted) return;
        setCategories(cRes || []);
        setMenuItems(mRes.data || []);
      } catch {
        if (mounted) setError("Unable to reach the live food court catalog right now.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadCatalogPreview();
    return () => {
      mounted = false;
    };
  }, []);

  const menuBrowseBase = isCustomerLoggedIn ? "/customer/browse" : "/menu";

  const scrollOptionsCarousel = (delta) => {
    if (carouselRef.current) {
      carouselRef.current.scrollBy({ left: delta, behavior: "smooth" });
    }
  };

  const handleHeroSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      navigate(`${menuBrowseBase}?search=${encodeURIComponent(q)}`);
    } else {
      navigate(menuBrowseBase);
    }
  };

  return (
    <div id="top" className="min-vh-100 d-flex flex-column bg-white">
      {/* Sticky Commercial Navigation Header */}
      <header className="sfc-public-header">
        <nav className="navbar navbar-expand-lg py-2 px-3">
          <div className="container">
            <a className="navbar-brand" href="#top">
              <BrandLogo subtitle="Multi-Vendor Dining" light={false} />
            </a>
            <button
              className="navbar-toggler"
              type="button"
              data-bs-toggle="collapse"
              data-bs-target="#publicMainNav"
              aria-label="Toggle navigation"
            >
              <span className="navbar-toggler-icon" />
            </button>
            <div className="collapse navbar-collapse" id="publicMainNav">
              <ul className="navbar-nav mx-auto mb-2 mb-lg-0 gap-lg-1">
                <li className="nav-item">
                  <a className="nav-link sfc-public-nav-link" href="#top">
                    Home
                  </a>
                </li>
                <li className="nav-item">
                  <Link className="nav-link sfc-public-nav-link" to={menuBrowseBase}>
                    Menu
                  </Link>
                </li>
                <li className="nav-item">
                  <Link className="nav-link sfc-public-nav-link" to="/stalls">
                    Explore Stalls
                  </Link>
                </li>
                <li className="nav-item">
                  <a className="nav-link sfc-public-nav-link" href="#about">
                    About
                  </a>
                </li>
                <li className="nav-item">
                  <a className="nav-link sfc-public-nav-link" href="#contact">
                    Contact
                  </a>
                </li>
              </ul>

              <div className="d-flex align-items-center gap-2 mt-2 mt-lg-0">
                {isCustomerLoggedIn ? (
                  <Link to="/customer/dashboard" className="btn sfc-btn-accent px-3 py-2">
                    Go to Dashboard
                  </Link>
                ) : (
                  <>
                    <Link to="/customer/login" className="btn sfc-btn-outline-clean px-3 py-2">
                      Customer Sign In
                    </Link>
                    <Link to="/customer/register" className="btn sfc-btn-accent px-3 py-2">
                      Get Started
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </nav>
      </header>

      {/* Hero Section */}
      <section className="sfc-landing-hero">
        <div className="container">
          <div className="row align-items-center g-5">
            <div className="col-lg-6">
              <span className="sfc-hero-kicker mb-3">
                Smart Multi-Vendor Food Court
              </span>
              <h1 className="sfc-hero-title mb-3">
                Your Favourite Food. Every Stall. One Checkout.
              </h1>
              <p className="fs-5 text-secondary mb-4" style={{ maxWidth: 540 }}>
                Discover diverse food stalls across the food court, mix veg &amp; non-veg dishes from multiple vendors in one cart, and track live preparation progress.
              </p>

              {/* Interactive Live Search Bar -> navigates to fresh /menu page */}
              <form
                onSubmit={handleHeroSearchSubmit}
                className="sfc-hero-search-bar d-flex align-items-center gap-2 mb-4"
              >
                <span className="text-muted flex-shrink-0">
                  <IconSearch size={18} />
                </span>
                <input
                  type="text"
                  className="form-control border-0 shadow-none px-1"
                  placeholder="Search pizza, chicken ramen, biryani, or stall..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search food or stalls"
                />
                <button type="submit" className="btn sfc-btn-accent px-3 py-2 flex-shrink-0">
                  Find Food
                </button>
              </form>

              <div className="d-flex flex-wrap gap-3 mb-4">
                <Link
                  to={menuBrowseBase}
                  className="btn sfc-btn-navy px-4 py-2 d-inline-flex align-items-center gap-2"
                >
                  Explore Full Menu <IconArrowRight size={16} />
                </Link>
                <Link
                  to={isCustomerLoggedIn ? "/customer/browse" : "/customer/register"}
                  className="btn sfc-btn-outline-clean px-4 py-2"
                >
                  Get Started
                </Link>
              </div>

              <div className="row g-3 pt-3 border-top">
                <div className="col-4">
                  <div className="d-flex align-items-center gap-2 small fw-semibold text-dark">
                    <span style={{ color: "#ea580c" }}><IconCart size={16} /></span>
                    Single Unified Cart
                  </div>
                </div>
                <div className="col-4">
                  <div className="d-flex align-items-center gap-2 small fw-semibold text-dark">
                    <span className="text-success"><IconClock size={16} /></span>
                    Live Order Status
                  </div>
                </div>
                <div className="col-4">
                  <div className="d-flex align-items-center gap-2 small fw-semibold text-dark">
                    <span className="text-primary"><IconCheckCircle size={16} /></span>
                    Skip Queue Pickup
                  </div>
                </div>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="sfc-hero-image-frame">
                <img
                  src={heroFoodImg}
                  alt="Artisan dishes from multiple food court stalls arranged on a stone table"
                />
                <div className="sfc-floating-chip d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <div className="d-flex align-items-center gap-3">
                    <span className="sfc-feature-icon" style={{ width: 40, height: 40 }}>
                      <IconReceipt size={18} />
                    </span>
                    <div>
                      <div className="fw-bold small text-dark">Multi-Stall Single Checkout</div>
                      <div className="text-muted" style={{ fontSize: "0.78rem" }}>
                        Orders automatically route to each vendor stall directly
                      </div>
                    </div>
                  </div>
                  <span className="badge rounded-pill bg-success-subtle text-success-emphasis border border-success-subtle px-3 py-2">
                    Live Tracking
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Order Our Best Food Options (Clicking opens dedicated /menu?category= page) */}
      <section id="categories" className="py-5 bg-white">
        <div className="container py-2">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
            <div>
              <span className="text-uppercase fw-bold small" style={{ color: "#ea580c", letterSpacing: "0.06em" }}>
                Curated Cuisines
              </span>
              <h2 className="fw-bold mb-0 mt-1" style={{ fontSize: "1.6rem" }}>
                Order our best food options
              </h2>
            </div>
            <div className="d-flex align-items-center gap-2">
              <Link
                to={menuBrowseBase}
                className="btn btn-sm sfc-btn-outline-clean px-3 py-2 d-none d-sm-inline-flex align-items-center gap-1"
              >
                View All Menu <IconArrowRight size={14} />
              </Link>
              {categories.length > 0 && (
                <>
                  <button
                    type="button"
                    className="sfc-carousel-arrow"
                    aria-label="Scroll food options left"
                    onClick={() => scrollOptionsCarousel(-340)}
                  >
                    &larr;
                  </button>
                  <button
                    type="button"
                    className="sfc-carousel-arrow"
                    aria-label="Scroll food options right"
                    onClick={() => scrollOptionsCarousel(340)}
                  >
                    &rarr;
                  </button>
                </>
              )}
            </div>
          </div>

          {error && <div className="alert alert-warning mb-4">{error}</div>}

          {loading ? (
            <LoadingSpinner label="Loading food options..." />
          ) : categories.length === 0 ? (
            <div className="sfc-card p-4 d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div className="d-flex align-items-center gap-3">
                <span className="sfc-step-number">
                  <IconTag size={18} />
                </span>
                <div>
                  <div className="fw-bold">No food categories configured yet</div>
                  <div className="text-muted small">
                    Categories created by platform administrators will appear here automatically.
                  </div>
                </div>
              </div>
              <Link to="/customer/register" className="btn btn-sm sfc-btn-outline-clean">
                Create Customer Account
              </Link>
            </div>
          ) : (
            <div
              ref={carouselRef}
              className={`sfc-food-options-track ${categories.length < 7 ? "sfc-single-row" : ""}`}
            >
              {categories.map((cat) => {
                const sampleDish = menuItems.find((m) => m.category_id === cat.id && m.image_url);
                return (
                  <Link
                    key={cat.id}
                    to={`${menuBrowseBase}?category=${cat.id}`}
                    className="sfc-food-option-tile text-decoration-none"
                  >
                    <div className="sfc-food-option-circle">
                      {sampleDish?.image_url ? (
                        <img
                          src={resolveMediaUrl(sampleDish.image_url)}
                          alt={cat.name}
                        />
                      ) : (
                        <span className="text-muted">
                          <IconTag size={28} />
                        </span>
                      )}
                    </div>
                    <div className="sfc-food-option-label">{cat.name}</div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Why Choose Smart Food Court (About) */}
      <section id="about" className="py-5 bg-light border-top">
        <div className="container py-3">
          <div className="row align-items-center g-5">
            <div className="col-lg-6">
              <div className="sfc-hero-image-frame">
                <img
                  src={foodHallCounterImg}
                  alt="Modern food court counter with freshly prepared dishes ready for pickup"
                  style={{ height: 400 }}
                />
              </div>
            </div>
            <div className="col-lg-6">
              <span className="text-uppercase fw-bold small" style={{ color: "#ea580c", letterSpacing: "0.06em" }}>
                Why Choose Smart Food Court
              </span>
              <h2 className="fw-bold mt-1 mb-3">
                Engineered for Multi-Vendor Speed, Clarity &amp; Security
              </h2>
              <p className="text-secondary mb-4">
                Unlike single-restaurant apps, Smart Food Court coordinates multiple independent vendor stalls behind one seamless customer experience.
              </p>

              <div className="d-flex flex-column gap-3">
                <div className="d-flex gap-3 align-items-start">
                  <span className="sfc-feature-icon"><IconCart size={18} /></span>
                  <div>
                    <h6 className="fw-bold mb-1">Multi-Stall Single Checkout</h6>
                    <p className="small text-muted mb-0">
                      One atomic transaction splits your cart into per-vendor sub-orders with idempotent double-submit protection.
                    </p>
                  </div>
                </div>

                <div className="d-flex gap-3 align-items-start">
                  <span className="sfc-feature-icon"><IconClock size={18} /></span>
                  <div>
                    <h6 className="fw-bold mb-1">Real-Time Order Tracking</h6>
                    <p className="small text-muted mb-0">
                      Follow every dish from pending vendor acceptance to active preparation and counter-ready pickup alerts.
                    </p>
                  </div>
                </div>

                <div className="d-flex gap-3 align-items-start">
                  <span className="sfc-feature-icon"><IconShield size={18} /></span>
                  <div>
                    <h6 className="fw-bold mb-1">Enterprise Security &amp; Cloud Architecture</h6>
                    <p className="small text-muted mb-0">
                      Email OTP customer login, strict server-side role isolation, JWT session revocation, and AWS 3-tier readiness.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Commercial Footer / Contact */}
      <footer id="contact" className="sfc-footer-dark py-5 mt-auto">
        <div className="container">
          <div className="row g-4 pb-4 border-bottom border-secondary border-opacity-25">
            <div className="col-lg-4">
              <BrandLogo subtitle="Multi-Vendor Dining Platform" />
              <p className="small text-secondary mt-3 mb-0" style={{ maxWidth: 320 }}>
                A centralized multi-vendor food court ordering and management platform built with React, Flask, MySQL 8, and AWS 3-tier architecture.
              </p>
            </div>
            <div className="col-6 col-lg-3">
              <h6 className="text-white fw-bold small text-uppercase mb-3">Platform</h6>
              <ul className="list-unstyled small d-flex flex-column gap-2 mb-0">
                <li><a href="#top">Home</a></li>
                <li><Link to={menuBrowseBase}>Full Menu</Link></li>
                <li><Link to="/stalls">Explore Stalls</Link></li>
                <li><Link to="/customer/login">Customer Sign In</Link></li>
                <li><Link to="/customer/register">Customer Registration</Link></li>
              </ul>
            </div>
            <div className="col-6 col-lg-2">
              <h6 className="text-white fw-bold small text-uppercase mb-3">Partners</h6>
              <ul className="list-unstyled small d-flex flex-column gap-2 mb-0">
                <li><Link to="/vendor/apply">Become a Vendor</Link></li>
                <li><a href="#about">About Platform</a></li>
              </ul>
            </div>
            <div className="col-lg-3">
              <h6 className="text-white fw-bold small text-uppercase mb-3">Contact &amp; Support</h6>
              <ul className="list-unstyled small text-secondary d-flex flex-column gap-2 mb-0">
                <li>Concierge: support@smartfoodcourt.local</li>
                <li>Hours: Daily Food Court Operations</li>
                <li>Infrastructure: AWS ap-south-1</li>
              </ul>
            </div>
          </div>
          <div className="pt-3 d-flex flex-wrap justify-content-between align-items-center small text-secondary gap-2">
            <span>© {new Date().getFullYear()} Smart Food Court Management System</span>
            <span>Production Full-Stack &amp; AWS 3-Tier Portfolio Project</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
