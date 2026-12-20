import React, { useState } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "../../components/BrandLogo";
import PasswordInput from "../../components/PasswordInput";
import { authService } from "../../services/authService";
import { extractErrorMessage } from "../../utils/format";

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^[0-9+\-\s()]{7,25}$/;

export default function VendorApplyPage() {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: "",
    stall_name: "",
    cuisine_type: "",
    stall_number: "",
    description: "",
  });
  const [error, setError] = useState("");
  const [submittedMsg, setSubmittedMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const validateForm = () => {
    if (!form.full_name.trim()) return "Full name is required.";
    if (!form.stall_name.trim()) return "Business / stall name is required.";
    if (!EMAIL_RE.test(form.email.trim())) return "Please enter a valid email address.";
    if (!PHONE_RE.test(form.phone.trim())) return "Please enter a valid phone number.";
    if (form.password.length < 8) return "Password must be at least 8 characters long.";
    if (!/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/\d/.test(form.password)) {
      return "Password must include at least one uppercase letter, one lowercase letter, and one digit.";
    }
    if (form.password !== form.confirm_password) return "Password and confirm password do not match.";
    return "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErr = validateForm();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setError("");
    setLoading(true);
    try {
      const res = await authService.applyVendor({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
        stall_name: form.stall_name.trim(),
        cuisine_type: form.cuisine_type.trim() || undefined,
        stall_number: form.stall_number.trim() || undefined,
        description: form.description.trim() || undefined,
      });
      setSubmittedMsg(
        res.message ||
          "Registration submitted with status PENDING. Your vendor account will remain inactive until approved by an Administrator."
      );
    } catch (err) {
      setError(extractErrorMessage(err, "Could not submit vendor registration."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sfc-portal-auth-bg sfc-dark-auth">
      <div className="sfc-card p-4 p-md-5 w-100" style={{ maxWidth: 580 }}>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <BrandLogo subtitle="Vendor Registration" light={false} />
          <span className="badge bg-dark">APPLICATION</span>
        </div>

        <h4 className="fw-bold mb-1">Vendor Registration</h4>
        <p className="text-muted small mb-4">
          New vendor accounts start with status <strong>PENDING</strong> and require Administrator approval before login access is granted.
        </p>

        {error && <div className="alert alert-danger small">{error}</div>}
        {submittedMsg ? (
          <div className="alert alert-success">
            <div className="fw-bold mb-1">Registration Submitted (Status: PENDING)</div>
            <p className="small mb-3">{submittedMsg}</p>
            <Link to="/vendor/login" className="btn btn-sm sfc-btn-navy">
              Go to Vendor Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="v-apply-name">Full Name</label>
                <input
                  id="v-apply-name"
                  type="text"
                  className="form-control"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="v-apply-stall">Business / Stall Name</label>
                <input
                  id="v-apply-stall"
                  type="text"
                  className="form-control"
                  required
                  value={form.stall_name}
                  onChange={(e) => setForm({ ...form, stall_name: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="v-apply-email">Email</label>
                <input
                  id="v-apply-email"
                  type="email"
                  className="form-control"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="v-apply-phone">Phone Number</label>
                <input
                  id="v-apply-phone"
                  type="tel"
                  className="form-control"
                  required
                  placeholder="+91 98765 43210"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="v-apply-password">Password</label>
                <PasswordInput
                  id="v-apply-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="v-apply-confirm-password">Confirm Password</label>
                <PasswordInput
                  id="v-apply-confirm-password"
                  value={form.confirm_password}
                  onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="v-apply-cuisine">Cuisine Type <span className="text-muted fw-normal">(optional)</span></label>
                <input
                  id="v-apply-cuisine"
                  type="text"
                  className="form-control"
                  value={form.cuisine_type}
                  onChange={(e) => setForm({ ...form, cuisine_type: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="v-apply-stall-no">Requested Stall # <span className="text-muted fw-normal">(optional)</span></label>
                <input
                  id="v-apply-stall-no"
                  type="text"
                  className="form-control"
                  value={form.stall_number}
                  onChange={(e) => setForm({ ...form, stall_number: e.target.value })}
                />
              </div>
              <div className="col-12">
                <label className="form-label small fw-semibold" htmlFor="v-apply-desc">Business Description <span className="text-muted fw-normal">(optional)</span></label>
                <textarea
                  id="v-apply-desc"
                  className="form-control"
                  rows="2"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
            </div>
            <div className="small text-muted mt-2">
              Password must be at least 8 characters with uppercase, lowercase, and a number.
            </div>
            <button type="submit" className="btn sfc-btn-accent w-100 mt-3 py-2" disabled={loading}>
              {loading ? "Submitting..." : "Register Vendor Account"}
            </button>
          </form>
        )}

        <hr className="my-4" />
        <div className="d-flex justify-content-between small">
          <Link to="/vendor/login" className="text-decoration-none fw-semibold">
            Already approved? Vendor Sign In
          </Link>
          <Link to="/" className="text-muted text-decoration-none">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
