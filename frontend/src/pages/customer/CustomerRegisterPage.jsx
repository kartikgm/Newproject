import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import heroFoodImg from "../../assets/hero-food-spread.jpg";
import AuthSplitShell from "../../components/AuthSplitShell";
import { IconCart, IconCheckCircle, IconClock } from "../../components/Icons";
import PasswordInput from "../../components/PasswordInput";
import { usePortalAuth } from "../../contexts/AuthContext";
import { PORTALS } from "../../services/apiClient";
import { extractErrorMessage } from "../../utils/format";

export default function CustomerRegisterPage() {
  const { isAuthenticated, registerCustomer } = usePortalAuth(PORTALS.CUSTOMER);
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/customer/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await registerCustomer({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        password: form.password,
      });
      navigate("/customer/dashboard", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "Registration failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      portalSubtitle="Customer Registration"
      heroEyebrow="Join Smart Food Court"
      heroTitle="Create Your Account & Order From Every Stall"
      heroDescription="Get instant access to all approved food court vendors, unified multi-stall checkout, live order tracking, and complete order history."
      heroImage={heroFoodImg}
      heroImageAlt="Smart Food Court freshly prepared dishes"
      heroCaptionTitle="Zero Queue Pickup"
      heroCaptionText="Order from your phone and pick up when your food is ready"
      highlights={[
        {
          icon: <IconCart size={16} />,
          title: "One Cart Across All Stalls",
          description: "No separate orders needed — checkout once for your whole meal.",
        },
        {
          icon: <IconClock size={16} />,
          title: "Real-Time Status Notifications",
          description: "Know the exact moment each stall starts preparing and finishes your order.",
        },
        {
          icon: <IconCheckCircle size={16} />,
          title: "Secure Password Protection",
          description: "Passwords are encrypted with bcrypt and never stored in plain text.",
        },
      ]}
      footerNote="Smart Food Court Dining"
      wide={true}
    >
      <div className="d-flex justify-content-between align-items-center mb-3">
        <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-1 fw-semibold">
          CUSTOMER
        </span>
        <span className="small text-muted fw-medium">Free Account</span>
      </div>

      <h4 className="fw-bold mb-1">Create Customer Account</h4>
      <p className="text-muted small mb-4">
        Public registration creates a Customer account for browsing and ordering across the food court.
      </p>

      {error && <div className="alert alert-danger small py-2" role="alert">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="row g-3 mb-3">
          <div className="col-sm-6">
            <label className="form-label small fw-semibold" htmlFor="reg-full-name">
              Full Name
            </label>
            <input
              id="reg-full-name"
              type="text"
              className="form-control"
              required
              autoComplete="name"
              placeholder="Your full name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>
          <div className="col-sm-6">
            <label className="form-label small fw-semibold" htmlFor="reg-phone">
              Phone <span className="text-muted fw-normal">(optional)</span>
            </label>
            <input
              id="reg-phone"
              type="tel"
              className="form-control"
              autoComplete="tel"
              placeholder="+91 98765 43210"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
        </div>
        <div className="mb-3">
          <label className="form-label small fw-semibold" htmlFor="reg-email">
            Email Address
          </label>
          <input
            id="reg-email"
            type="email"
            className="form-control"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <div className="row g-3 mb-4">
          <div className="col-sm-6">
            <label className="form-label small fw-semibold" htmlFor="reg-password">
              Password
            </label>
            <PasswordInput
              id="reg-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Create password"
            />
          </div>
          <div className="col-sm-6">
            <label className="form-label small fw-semibold" htmlFor="reg-confirm-password">
              Confirm Password
            </label>
            <PasswordInput
              id="reg-confirm-password"
              value={form.confirm_password}
              onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
              placeholder="Confirm password"
            />
          </div>
          <div className="col-12 mt-1">
            <div className="form-text">
              At least 8 characters with uppercase, lowercase, and a number.
            </div>
          </div>
        </div>
        <button
          type="submit"
          className="btn sfc-btn-accent w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
          style={{ height: 46 }}
          disabled={submitting}
        >
          {submitting && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
          {submitting ? "Creating account..." : "Create Account"}
        </button>
      </form>

      <div className="mt-4 pt-3 border-top d-flex justify-content-between align-items-center small">
        <span className="text-muted">Already have an account?</span>
        <Link to="/customer/login" className="fw-semibold text-decoration-none" style={{ color: "#ea580c" }}>
          Sign In &rarr;
        </Link>
      </div>
    </AuthSplitShell>
  );
}
