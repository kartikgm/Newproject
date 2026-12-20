import React, { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import foodHallCounterImg from "../../assets/food-hall-counter.jpg";
import AuthSplitShell from "../../components/AuthSplitShell";
import { IconArrowRight, IconChart, IconShield, IconStore } from "../../components/Icons";
import PasswordInput from "../../components/PasswordInput";
import { usePortalAuth } from "../../contexts/AuthContext";
import { PORTALS } from "../../services/apiClient";
import { authService } from "../../services/authService";
import { extractErrorMessage } from "../../utils/format";

function formatMmSs(sec) {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

export default function AdminLoginPage() {
  const { isAuthenticated, login, verifyOtp } = usePortalAuth(PORTALS.ADMIN);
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
    return <Navigate to="/admin/dashboard" replace />;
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
      navigate("/admin/dashboard", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "Administrator authentication failed."));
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
      const res = await authService.requestPortalOtp(PORTALS.ADMIN, email.trim());
      setStep("otp");
      setCooldown(res.cooldown_seconds || 60);
      setExpirySeconds((res.expires_in_minutes || 5) * 60);
      setSuccess(
        res.message ||
          "If a registered administrator account exists for this email, a 6-digit verification code has been sent."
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
      navigate("/admin/dashboard", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "Administrator OTP verification failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      portalSubtitle="Administration Portal"
      heroEyebrow="Enterprise Control Center"
      heroTitle="Centralized Food Court Governance & Live Analytics"
      heroDescription="Approve vendor partners, monitor multi-stall order flows, oversee customer accounts, and track revenue from one unified workspace."
      heroImage={foodHallCounterImg}
      heroImageAlt="Smart Food Court operations counter"
      heroCaptionTitle="Multi-Vendor Operations Hub"
      heroCaptionText="Real-time visibility across orders, stalls, and payments"
      highlights={[
        {
          icon: <IconStore size={16} />,
          title: "Vendor Onboarding & Oversight",
          description: "Review, approve, or suspend food court stall partners with full audit history.",
        },
        {
          icon: <IconChart size={16} />,
          title: "Live Orders & Revenue Insights",
          description: "Monitor parent orders, vendor sub-orders, and settlement statuses in real time.",
        },
        {
          icon: <IconShield size={16} />,
          title: "Role-Isolated Access Control",
          description: "Protected JWT sessions, bcrypt hashing, Email OTP, and immutable security audit logs.",
        },
      ]}
      footerNote="Authorized Administrators Only"
    >
      <div className="d-flex justify-content-between align-items-center mb-3">
        <span className="badge rounded-pill bg-danger-subtle text-danger-emphasis border border-danger-subtle px-3 py-1 d-inline-flex align-items-center gap-1 fw-semibold">
          <IconShield size={13} /> ADMIN
        </span>
        <span className="small text-muted fw-medium">
          {mode === "otp" ? "EMAIL OTP" : "PASSWORD"}
        </span>
      </div>

      <h4 className="fw-bold mb-1">Administration Portal</h4>
      <p className="text-muted small mb-3">
        {mode === "password"
          ? "Sign in with your administrator credentials. All sign-in attempts are audited."
          : step === "email"
            ? "Enter your registered administrator email to receive a 6-digit login code."
            : `Enter the 6-digit code sent to ${email.trim()}. Valid for 5 minutes.`}
      </p>

      <div className="sfc-segmented-tabs mb-4" role="tablist" aria-label="Admin sign-in method">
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
        <div className="alert alert-danger small py-2 d-flex align-items-center gap-2" role="alert">
          <span>{error}</span>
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
            <label className="form-label small fw-semibold" htmlFor="admin-email">
              Administrator Email
            </label>
            <input
              id="admin-email"
              type="email"
              className="form-control sfc-auth-input"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@smartfoodcourt.com"
            />
          </div>
          <div className="mb-4">
            <label className="form-label small fw-semibold" htmlFor="admin-password">
              Password
            </label>
            <PasswordInput
              id="admin-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
            />
          </div>
          <button
            type="submit"
            className="btn sfc-btn-navy w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
            style={{ height: 46 }}
            disabled={submitting}
          >
            {submitting && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
            {submitting ? "Authenticating..." : "Sign In to Admin Portal"}
          </button>
        </form>
      ) : step === "email" ? (
        <form onSubmit={handleRequestOtp}>
          <div className="mb-4">
            <label className="form-label small fw-semibold" htmlFor="admin-otp-email">
              Registered Administrator Email
            </label>
            <input
              id="admin-otp-email"
              type="email"
              className="form-control sfc-auth-input"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@smartfoodcourt.com"
            />
          </div>
          <button
            type="submit"
            className="btn sfc-btn-navy w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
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
            <label className="form-label small fw-semibold" htmlFor="admin-otp-email-readonly">
              Email Address
            </label>
            <div className="input-group">
              <input
                id="admin-otp-email-readonly"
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
            <label className="form-label small fw-semibold" htmlFor="admin-otp-code">
              6-Digit Verification Code
            </label>
            <input
              id="admin-otp-code"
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
            className="btn sfc-btn-navy w-100 py-2 mb-3 d-inline-flex align-items-center justify-content-center gap-2"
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

      <div className="mt-4 pt-3 border-top small text-muted text-center">
        Admin accounts are provisioned securely via CLI — public signup is disabled.
      </div>
    </AuthSplitShell>
  );
}
