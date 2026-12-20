import React, { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import heroFoodImg from "../../assets/hero-food-spread.jpg";
import AuthSplitShell from "../../components/AuthSplitShell";
import { IconArrowRight, IconCart, IconClock, IconShield } from "../../components/Icons";
import PasswordInput from "../../components/PasswordInput";
import { usePortalAuth } from "../../contexts/AuthContext";
import { PORTALS } from "../../services/apiClient";
import { authService } from "../../services/authService";
import { extractErrorMessage } from "../../utils/format";

export default function CustomerLoginPage() {
  const { isAuthenticated, login, verifyCustomerOtp } = usePortalAuth(PORTALS.CUSTOMER);
  const navigate = useNavigate();

  const [mode, setMode] = useState("otp"); // "otp" | "password"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState("email"); // "email" | "otp"
  const [cooldown, setCooldown] = useState(0);
  const [expirySeconds, setExpirySeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (expirySeconds <= 0) return;
    const timer = setInterval(() => {
      setExpirySeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [expirySeconds]);

  const formatMmSs = (sec) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  if (isAuthenticated) {
    return <Navigate to="/customer/dashboard" replace />;
  }

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await authService.requestCustomerOtp(email.trim());
      setStep("otp");
      setCooldown(res.cooldown_seconds || 60);
      setExpirySeconds((res.expires_in_minutes || 5) * 60);
      setSuccess(
        res.message ||
          "If a registered customer account exists for this email, a 6-digit verification code has been sent."
      );
    } catch (err) {
      const retryAfter = err?.response?.data?.error?.details?.retry_after_seconds;
      if (retryAfter) {
        setCooldown(Number(retryAfter));
        setStep("otp");
      }
      setError(extractErrorMessage(err, "Unable to send verification code."));
    } finally {
      setLoading(false);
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
    setLoading(true);
    try {
      await verifyCustomerOtp(email.trim(), otp.trim());
      navigate("/customer/dashboard", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "OTP verification failed."));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate("/customer/dashboard", { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, "Customer sign in failed."));
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setSuccess("");
  };

  return (
    <AuthSplitShell
      portalSubtitle="Customer Portal"
      heroEyebrow="Multi-Stall Dining"
      heroTitle="Order From Every Food Court Stall in One Unified Checkout"
      heroDescription="Mix dishes from different vendors in one cart, skip the waiting lines, and track live order preparation right from your dashboard."
      heroImage={heroFoodImg}
      heroImageAlt="Curated dishes from Smart Food Court stalls"
      heroCaptionTitle="Fast, Seamless Ordering"
      heroCaptionText="Real-time status updates from every stall you order from"
      highlights={[
        {
          icon: <IconCart size={16} />,
          title: "Single Multi-Vendor Cart",
          description: "Combine meals, snacks, and drinks across stalls with one checkout.",
        },
        {
          icon: <IconClock size={16} />,
          title: "Live Order Tracking",
          description: "Watch every sub-order move from Pending to Accepted, Preparing, and Ready.",
        },
        {
          icon: <IconShield size={16} />,
          title: "Secure Customer Access",
          description: "Sign in with Email OTP or your account password with isolated sessions.",
        },
      ]}
      footerNote="Smart Food Court Dining"
    >
      <div className="d-flex justify-content-between align-items-center mb-3">
        <span className="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-1 fw-semibold">
          {mode === "otp" ? "EMAIL OTP" : "PASSWORD"}
        </span>
        <span className="small text-muted fw-medium">Customer Access</span>
      </div>

      <h4 className="fw-bold mb-1">Customer Sign In</h4>
      <p className="text-muted small mb-3">
        {mode === "password"
          ? "Sign in with your registered email address and password."
          : step === "email"
            ? "Enter your registered email address to receive a one-time 6-digit login code."
            : `Enter the 6-digit code sent to ${email.trim()}. Valid for 5 minutes.`}
      </p>

      <div className="sfc-segmented-tabs mb-4" role="tablist" aria-label="Sign-in method">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "otp"}
          className={`sfc-segmented-tab ${mode === "otp" ? "is-active" : ""}`}
          onClick={() => switchMode("otp")}
        >
          Email OTP
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "password"}
          className={`sfc-segmented-tab ${mode === "password" ? "is-active" : ""}`}
          onClick={() => switchMode("password")}
        >
          Password
        </button>
      </div>

      {error && <div className="alert alert-danger small py-2" role="alert">{error}</div>}
      {success && <div className="alert alert-success small py-2" role="status">{success}</div>}

      {mode === "password" ? (
        <form onSubmit={handlePasswordLogin}>
          <div className="mb-3">
            <label className="form-label small fw-semibold" htmlFor="cust-password-email">
              Email Address
            </label>
            <input
              id="cust-password-email"
              type="email"
              className="form-control form-control-lg"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="mb-4">
            <label className="form-label small fw-semibold" htmlFor="cust-password-input">
              Password
            </label>
            <PasswordInput
              id="cust-password-input"
              size="lg"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </div>

          <button
            type="submit"
            className="btn sfc-btn-accent w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
            style={{ height: 46 }}
            disabled={loading}
          >
            {loading && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
            {loading ? "Signing In..." : "Sign In"} {!loading && <IconArrowRight size={16} />}
          </button>

          <div className="text-center mt-3">
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-decoration-none small"
              onClick={() => switchMode("otp")}
            >
              Sign in with Email OTP instead
            </button>
          </div>
        </form>
      ) : step === "email" ? (
        <form onSubmit={handleRequestOtp}>
          <div className="mb-4">
            <label className="form-label small fw-semibold" htmlFor="cust-otp-email">
              Registered Email Address
            </label>
            <input
              id="cust-otp-email"
              type="email"
              className="form-control form-control-lg"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <button
            type="submit"
            className="btn sfc-btn-accent w-100 py-2 d-inline-flex align-items-center justify-content-center gap-2"
            style={{ height: 46 }}
            disabled={loading}
          >
            {loading && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
            {loading ? "Sending OTP..." : "Send OTP"} {!loading && <IconArrowRight size={16} />}
          </button>

          <div className="text-center mt-3">
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-decoration-none small"
              onClick={() => switchMode("password")}
            >
              Sign in with Password instead
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp}>
          <div className="mb-3">
            <label className="form-label small fw-semibold" htmlFor="cust-otp-email-readonly">
              Email Address
            </label>
            <div className="input-group">
              <input
                id="cust-otp-email-readonly"
                type="email"
                className="form-control bg-light"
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
            <label className="form-label small fw-semibold" htmlFor="cust-otp-code">
              6-Digit Verification Code
            </label>
            <input
              id="cust-otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              className="form-control form-control-lg text-center fw-bold"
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
            disabled={loading || otp.length !== 6}
          >
            {loading && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
            {loading ? "Verifying OTP..." : "Verify OTP & Sign In"}
          </button>

          <div className="d-flex justify-content-between align-items-center small mb-2">
            <span className="text-muted">
              {expirySeconds > 0
                ? `Code expires in ${formatMmSs(expirySeconds)}`
                : "Code expired — click Resend OTP"}
            </span>
            <button
              type="button"
              className="btn btn-link btn-sm p-0 fw-semibold text-decoration-none"
              disabled={cooldown > 0 || loading}
              onClick={() => handleRequestOtp(null)}
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
            </button>
          </div>
        </form>
      )}

      <div className="mt-4 pt-3 border-top d-flex justify-content-between align-items-center small">
        <span className="text-muted">New to Smart Food Court?</span>
        <Link to="/customer/register" className="fw-semibold text-decoration-none" style={{ color: "#ea580c" }}>
          Create Customer Account &rarr;
        </Link>
      </div>
    </AuthSplitShell>
  );
}
