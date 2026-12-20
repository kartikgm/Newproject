import React, { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import heroFoodImg from "../../assets/hero-food-spread.jpg";
import AuthSplitShell from "../../components/AuthSplitShell";
import { IconArrowRight, IconCheckCircle, IconMenuBook, IconReceipt, IconStore } from "../../components/Icons";
import PasswordInput from "../../components/PasswordInput";
import { usePortalAuth } from "../../contexts/AuthContext";
import { PORTALS } from "../../services/apiClient";
import { authService } from "../../services/authService";
import { extractErrorMessage } from "../../utils/format";

function formatMmSs(sec) {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

export default function VendorLoginPage() {
  const { isAuthenticated, login, verifyOtp } = usePortalAuth(PORTALS.VENDOR);
  const navigate = useNavigate();

  const [mode, setMode] = useState("password"); // "password" | "otp"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState("email"); // "email" | "otp"
  const [cooldown, setCooldown] = useState(0);
  const [expirySeconds, setExpirySeconds] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showForgotInfo, setShowForgotInfo] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => setCooldown((prev) => (prev > 1 ? prev - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (expirySeconds <= 0) return undefined;
    const timer = setInterval(() => setExpirySeconds((prev) => (prev > 1 ? prev - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [expirySeconds]);

  if (isAuthenticated) {
    return <Navigate to="/vendor/dashboard" replace />;
  }

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setSuccess("");
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate("/vendor/dashboard", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "Vendor portal login failed."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const res = await authService.requestPortalOtp(PORTALS.VENDOR, email.trim());
      setStep("otp");
      setCooldown(res.cooldown_seconds || 60);
      setExpirySeconds((res.expires_in_minutes || 5) * 60);
      setSuccess(
        res.message ||
          "If a registered vendor account exists for this email, a 6-digit verification code has been sent."
      );
    } catch (err) {
      const retryAfter = err?.response?.data?.error?.details?.retry_after_seconds;
      if (retryAfter) {
        setCooldown(Number(retryAfter));
        setStep("otp");
      }
      setError(extractErrorMessage(err, "Unable to send verification code."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Please enter the 6-digit verification code sent to your email.");
      return;
    }
    setSubmitting(true);
    try {
      await verifyOtp(email.trim(), otp.trim());
      navigate("/vendor/dashboard", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "Vendor OTP verification failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      portalSubtitle="Vendor Partner Portal"
      heroEyebrow="Stall Operations Workspace"
      heroTitle="Manage Your Menu, Orders & Revenue From One Screen"
      heroDescription="Accept incoming orders, control preparation stages from start to handover, update dish availability, and track stall earnings effortlessly."
      heroImage={heroFoodImg}
      heroImageAlt="Dishes prepared by Smart Food Court vendor partners"
      heroCaptionTitle="Complete Order Ownership"
      heroCaptionText="Pending → Accepted → Preparing → Ready → Completed"
      highlights={[
        {
          icon: <IconReceipt size={16} />,
          title: "End-to-End Order Lifecycle",
          description: "Accept or reject incoming sub-orders and advance them through preparation and pickup.",
        },
        {
          icon: <IconMenuBook size={16} />,
          title: "Live Menu & Availability",
          description: "Add dishes, upload photos, adjust pricing, and pause sold-out items instantly.",
        },
        {
          icon: <IconCheckCircle size={16} />,
          title: "Isolated Stall Reporting",
          description: "See only your stall's orders, customer pickup notes, and completed sales revenue.",
        },
      ]}
      footerNote="Approved Food Court Partners"
    >
      <div className="d-flex justify-content-between align-items-center mb-3">
        <span className="badge rounded-pill bg-dark text-white px-3 py-1 d-inline-flex align-items-center gap-1 fw-semibold">
          <IconStore size={13} /> VENDOR
        </span>
        <span className="small text-muted fw-medium">
          {mode === "otp" ? "EMAIL OTP" : "PASSWORD"}
        </span>
      </div>

      <h4 className="fw-bold mb-1">Vendor Portal Sign In</h4>
      <p className="text-muted small mb-3">
        {mode === "password"
          ? "Sign in with your approved vendor email and password."
          : step === "email"
            ? "Enter your registered vendor email to receive a 6-digit login code."
            : `Enter the 6-digit code sent to ${email.trim()}. Valid for 5 minutes.`}
      </p>

      <div className="sfc-segmented-tabs mb-4" role="tablist" aria-label="Vendor sign-in method">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "password"}
          className={`sfc-segmented-tab ${mode === "password" ? "is-active" : ""}`}
          onClick={() => switchMode("password")}
        >
          Password Login
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "otp"}
          className={`sfc-segmented-tab ${mode === "otp" ? "is-active" : ""}`}
          onClick={() => switchMode("otp")}
        >
          Email OTP Login
        </button>
      </div>

      {error && (
        <div className="alert alert-danger small py-2" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="alert alert-success small py-2" role="status">
          {success}
        </div>
      )}

      {mode === "password" ? (
        <form onSubmit={handlePasswordSubmit}>
          <div className="mb-3">
            <label className="form-label small fw-semibold" htmlFor="vendor-email">
              Vendor Email
            </label>
            <input
              id="vendor-email"
              type="email"
              className="form-control sfc-auth-input"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vendor@smartfoodcourt.com"
            />
          </div>
          <div className="mb-2">
            <label className="form-label small fw-semibold" htmlFor="vendor-password">
              Password
            </label>
            <PasswordInput
              id="vendor-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter vendor password"
            />
          </div>

          <div className="d-flex justify-content-end mb-4">
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-decoration-none small"
              onClick={() => setShowForgotInfo((s) => !s)}
            >
              Forgot password?
            </button>
          </div>

          {showForgotInfo && (
            <div className="alert alert-info small py-2 mb-3">
              You can sign in using <strong>Email OTP Login</strong> above, or contact Food Court Administration to reset your stall password.
            </div>
          )}

          <button
            type="submit"
            className="btn sfc-btn-accent w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
            style={{ height: 46 }}
            disabled={submitting}
          >
            {submitting && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
            {submitting ? "Verifying Stall Access..." : "Sign In to Vendor Portal"}
          </button>
        </form>
      ) : step === "email" ? (
        <form onSubmit={handleRequestOtp}>
          <div className="mb-4">
            <label className="form-label small fw-semibold" htmlFor="vendor-otp-email">
              Registered Vendor Email
            </label>
            <input
              id="vendor-otp-email"
              type="email"
              className="form-control sfc-auth-input"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vendor@smartfoodcourt.com"
            />
          </div>

          <button
            type="submit"
            className="btn sfc-btn-accent w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
            style={{ height: 46 }}
            disabled={submitting}
          >
            {submitting && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
            {submitting ? "Sending OTP..." : "Send OTP"} {!submitting && <IconArrowRight size={16} />}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp}>
          <div className="mb-3">
            <label className="form-label small fw-semibold" htmlFor="vendor-otp-email-readonly">
              Email Address
            </label>
            <div className="input-group">
              <input
                id="vendor-otp-email-readonly"
                type="email"
                className="form-control sfc-auth-input bg-light"
                value={email}
                readOnly
              />
              <button
                type="button"
                className="btn btn-outline-secondary small"
                onClick={() => {
                  setStep("email");
                  setOtp("");
                  setError("");
                  setSuccess("");
                }}
              >
                Change
              </button>
            </div>
          </div>

          <div className="mb-4">
            <label className="form-label small fw-semibold" htmlFor="vendor-otp-code">
              6-Digit Verification Code
            </label>
            <input
              id="vendor-otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              className="form-control sfc-auth-input text-center fw-bold"
              style={{ letterSpacing: "0.45em", fontSize: "1.35rem" }}
              placeholder="••••••"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </div>

          <button
            type="submit"
            className="btn sfc-btn-accent w-100 py-2 mb-3 d-inline-flex align-items-center justify-content-center gap-2"
            style={{ height: 46 }}
            disabled={submitting || otp.length !== 6}
          >
            {submitting && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
            {submitting ? "Verifying OTP..." : "Verify OTP & Sign In"}
          </button>

          <div className="d-flex justify-content-between align-items-center small">
            <span className="text-muted">
              {expirySeconds > 0
                ? `Code expires in ${formatMmSs(expirySeconds)}`
                : "Code expired — click Resend OTP"}
            </span>
            <button
              type="button"
              className="btn btn-link btn-sm p-0 fw-semibold text-decoration-none"
              disabled={cooldown > 0 || submitting}
              onClick={() => handleRequestOtp(null)}
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
            </button>
          </div>
        </form>
      )}

      <div className="mt-4 pt-3 border-top d-flex justify-content-between align-items-center small">
        <span className="text-muted">New food court partner?</span>
        <Link to="/vendor/apply" className="fw-semibold text-decoration-none" style={{ color: "#ea580c" }}>
          Apply as a Vendor &rarr;
        </Link>
      </div>
    </AuthSplitShell>
  );
}
