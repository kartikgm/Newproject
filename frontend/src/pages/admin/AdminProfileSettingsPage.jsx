import React, { useCallback, useEffect, useState } from "react";
import { IconCheckCircle, IconShield, IconUser } from "../../components/Icons";
import LoadingSpinner from "../../components/LoadingSpinner";
import PasswordInput from "../../components/PasswordInput";
import ToastBanner from "../../components/ToastBanner";
import { usePortalAuth } from "../../contexts/AuthContext";
import { usePopup } from "../../contexts/PopupContext";
import { PORTALS } from "../../services/apiClient";
import { adminService } from "../../services/adminService";
import { extractErrorMessage, formatDateTime } from "../../utils/format";

function formatCountdown(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function AdminProfileSettingsPage() {
  const { updateSessionUser } = usePortalAuth(PORTALS.ADMIN);
  const { showToast, showPopup } = usePopup();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState(null);

  // Profile details form
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Change Email (OTP verified)
  const [newEmail, setNewEmail] = useState("");
  const [emailStep, setEmailStep] = useState("input"); // "input" | "otp"
  const [emailOtp, setEmailOtp] = useState("");
  const [emailCooldown, setEmailCooldown] = useState(0);
  const [emailExpiry, setEmailExpiry] = useState(0);
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [emailAlert, setEmailAlert] = useState(null);

  // Change Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordAlert, setPasswordAlert] = useState(null);

  const loadProfile = useCallback(async () => {
    try {
      const data = await adminService.getProfile();
      setProfile(data);
      setFullName(data.full_name || "");
      setPhone(data.phone || "");
      updateSessionUser(data);
    } catch (err) {
      setAlert({ type: "error", message: extractErrorMessage(err, "Failed to load admin profile.") });
    } finally {
      setLoading(false);
    }
  }, [updateSessionUser]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (emailCooldown <= 0) return undefined;
    const t = setInterval(() => setEmailCooldown((prev) => (prev > 1 ? prev - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [emailCooldown]);

  useEffect(() => {
    if (emailExpiry <= 0) return undefined;
    const t = setInterval(() => setEmailExpiry((prev) => (prev > 1 ? prev - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [emailExpiry]);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setAlert(null);
    setSavingProfile(true);
    try {
      const updated = await adminService.updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
      });
      setProfile(updated);
      updateSessionUser(updated);
      setAlert({ type: "success", message: "Admin profile updated successfully." });
      showToast({
        type: "success",
        title: "Profile Updated",
        message: "Your administrator profile details have been saved.",
      });
    } catch (err) {
      const msg = extractErrorMessage(err, "Unable to update profile.");
      setAlert({ type: "error", message: msg });
      showToast({ type: "error", title: "Update Failed", message: msg });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRequestEmailOtp = async (e) => {
    if (e) e.preventDefault();
    setEmailAlert(null);
    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed) {
      setEmailAlert({ type: "error", message: "Please enter a new email address." });
      return;
    }
    setSendingEmailOtp(true);
    try {
      const res = await adminService.requestEmailChangeOtp(trimmed);
      setEmailStep("otp");
      setEmailCooldown(res.cooldown_seconds || 60);
      setEmailExpiry((res.expires_in_minutes || 5) * 60);
      setEmailAlert({
        type: "success",
        message: res.message || `Verification code sent to ${trimmed}.`,
      });
      showToast({
        type: "info",
        title: "Verification Code Sent",
        message: `Check ${trimmed} for your 6-digit OTP.`,
      });
    } catch (err) {
      const retryAfter = err?.response?.data?.error?.details?.retry_after_seconds;
      if (retryAfter) {
        setEmailCooldown(Number(retryAfter));
        setEmailStep("otp");
      }
      setEmailAlert({ type: "error", message: extractErrorMessage(err, "Failed to send OTP.") });
    } finally {
      setSendingEmailOtp(false);
    }
  };

  const handleVerifyEmailOtp = async (e) => {
    e.preventDefault();
    setEmailAlert(null);
    if (!/^\d{6}$/.test(emailOtp.trim())) {
      setEmailAlert({ type: "error", message: "Please enter a valid 6-digit OTP." });
      return;
    }
    setVerifyingEmailOtp(true);
    try {
      const res = await adminService.verifyEmailChangeOtp(newEmail.trim().toLowerCase(), emailOtp.trim());
      setProfile(res.user);
      updateSessionUser(res.user, res.tokens);
      setNewEmail("");
      setEmailOtp("");
      setEmailStep("input");
      setEmailCooldown(0);
      setEmailExpiry(0);
      setEmailAlert({ type: "success", message: res.message || "Email updated successfully." });
      showPopup({
        variant: "confirmed",
        badge: "EMAIL UPDATED",
        title: "Admin Email Updated!",
        subtitle: "Your administrator email address has been verified and updated safely.",
        details: [
          { label: "New Email", value: res.user.email, bold: true, accent: true },
          { label: "Account Role", value: res.user.role },
        ],
        primaryAction: { label: "Done" },
      });
    } catch (err) {
      setEmailAlert({ type: "error", message: extractErrorMessage(err, "Unable to verify OTP.") });
    } finally {
      setVerifyingEmailOtp(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordAlert(null);
    if (newPassword !== confirmPassword) {
      setPasswordAlert({ type: "error", message: "New password and confirm password do not match." });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await adminService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordAlert({ type: "success", message: res.message || "Password updated successfully." });
      showPopup({
        variant: "confirmed",
        badge: "SECURITY UPDATED",
        title: "Password Changed Successfully!",
        subtitle: "Your administrator password has been hashed and saved securely. Use your new password on your next login.",
        primaryAction: { label: "Done" },
      });
    } catch (err) {
      setPasswordAlert({ type: "error", message: extractErrorMessage(err, "Unable to change password.") });
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading admin profile..." />;

  const initials = (profile?.full_name || "AD").slice(0, 2).toUpperCase();

  return (
    <div>
      <div className="mb-4">
        <h3 className="fw-bold mb-1">Admin Profile Settings</h3>
        <p className="text-muted small mb-0">
          Manage your administrator account details, verify email changes via OTP, and update your password securely.
        </p>
      </div>

      <ToastBanner alert={alert} onClose={() => setAlert(null)} />

      {/* Account Overview Header Card */}
      <div className="sfc-card p-4 mb-4">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-inline-flex align-items-center justify-content-center fw-bold text-white shadow-sm"
              style={{ width: 58, height: 58, backgroundColor: "var(--sfc-navy)", fontSize: "1.2rem" }}
            >
              {initials}
            </div>
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <h5 className="fw-bold mb-0">{profile?.full_name}</h5>
                <span className="badge rounded-pill bg-danger-subtle text-danger-emphasis border border-danger-subtle">
                  {profile?.role || "ADMIN"}
                </span>
              </div>
              <div className="small text-muted">{profile?.email}</div>
              {profile?.phone && <div className="small text-muted">{profile.phone}</div>}
            </div>
          </div>

          <div className="d-flex flex-wrap gap-3 small text-muted">
            <div>
              <div className="text-uppercase fw-semibold" style={{ fontSize: "0.68rem" }}>Last Login</div>
              <div className="fw-semibold text-dark">{formatDateTime(profile?.last_login_at)}</div>
            </div>
            <div>
              <div className="text-uppercase fw-semibold" style={{ fontSize: "0.68rem" }}>Account Created</div>
              <div className="fw-semibold text-dark">{formatDateTime(profile?.created_at)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* A. Update Profile Details */}
        <div className="col-lg-6">
          <form className="sfc-card p-4 h-100" onSubmit={handleUpdateProfile}>
            <h5 className="fw-bold mb-1 d-inline-flex align-items-center gap-2">
              <IconUser size={18} /> Profile Information
            </h5>
            <p className="text-muted small mb-3">Update your display name and contact phone number.</p>

            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="admin-profile-name">
                Full Name
              </label>
              <input
                id="admin-profile-name"
                type="text"
                className="form-control sfc-auth-input"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Administrator full name"
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="admin-profile-phone">
                Phone Number (Optional)
              </label>
              <input
                id="admin-profile-phone"
                type="tel"
                className="form-control sfc-auth-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g., 9876543210"
              />
            </div>

            <div className="mb-4">
              <label className="form-label small fw-semibold" htmlFor="admin-profile-current-email">
                Current Registered Email
              </label>
              <input
                id="admin-profile-current-email"
                type="email"
                className="form-control sfc-auth-input bg-light"
                value={profile?.email || ""}
                readOnly
              />
            </div>

            <button
              type="submit"
              className="btn sfc-btn-accent px-4 py-2 d-inline-flex align-items-center gap-2"
              disabled={savingProfile}
            >
              {savingProfile && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
              {savingProfile ? "Updating Profile..." : "Update Profile"}
            </button>
          </form>
        </div>

        {/* B. Change Password */}
        <div className="col-lg-6">
          <form className="sfc-card p-4 h-100" onSubmit={handleChangePassword}>
            <h5 className="fw-bold mb-1 d-inline-flex align-items-center gap-2">
              <IconShield size={18} /> Change Password
            </h5>
            <p className="text-muted small mb-3">
              Password changes require your current password and are stored with bcrypt hashing.
            </p>

            <ToastBanner alert={passwordAlert} onClose={() => setPasswordAlert(null)} />

            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="admin-current-password">
                Current Password
              </label>
              <PasswordInput
                id="admin-current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="admin-new-password">
                New Password
              </label>
              <PasswordInput
                id="admin-new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower, digit, symbol"
              />
            </div>

            <div className="mb-4">
              <label className="form-label small fw-semibold" htmlFor="admin-confirm-password">
                Confirm New Password
              </label>
              <PasswordInput
                id="admin-confirm-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
              />
            </div>

            <button
              type="submit"
              className="btn sfc-btn-navy px-4 py-2 d-inline-flex align-items-center gap-2"
              disabled={savingPassword}
            >
              {savingPassword && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
              {savingPassword ? "Updating Password..." : "Update Password"}
            </button>
          </form>
        </div>

        {/* C. Change Email Address with OTP Verification */}
        <div className="col-12">
          <div className="sfc-card p-4">
            <h5 className="fw-bold mb-1 d-inline-flex align-items-center gap-2">
              <IconCheckCircle size={18} /> Change Email Address (OTP Verified)
            </h5>
            <p className="text-muted small mb-3">
              Enter your new email address and verify ownership using a 6-digit OTP sent via SMTP. Duplicate emails are blocked automatically.
            </p>

            <ToastBanner alert={emailAlert} onClose={() => setEmailAlert(null)} />

            {emailStep === "input" ? (
              <form className="row g-3 align-items-end" onSubmit={handleRequestEmailOtp}>
                <div className="col-md-7 col-lg-6">
                  <label className="form-label small fw-semibold" htmlFor="admin-new-email">
                    New Email Address
                  </label>
                  <input
                    id="admin-new-email"
                    type="email"
                    className="form-control sfc-auth-input"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="new-admin@smartfoodcourt.com"
                  />
                </div>
                <div className="col-md-5 col-lg-4">
                  <button
                    type="submit"
                    className="btn sfc-btn-accent px-4 py-2 d-inline-flex align-items-center gap-2"
                    style={{ height: 46 }}
                    disabled={sendingEmailOtp}
                  >
                    {sendingEmailOtp && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
                    {sendingEmailOtp ? "Sending OTP..." : "Send Verification OTP"}
                  </button>
                </div>
              </form>
            ) : (
              <form className="row g-3 align-items-end" onSubmit={handleVerifyEmailOtp}>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold" htmlFor="admin-new-email-readonly">
                    New Email Address
                  </label>
                  <div className="input-group">
                    <input
                      id="admin-new-email-readonly"
                      type="email"
                      className="form-control sfc-auth-input bg-light"
                      value={newEmail}
                      readOnly
                    />
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => {
                        setEmailStep("input");
                        setEmailOtp("");
                        setEmailAlert(null);
                      }}
                    >
                      Change
                    </button>
                  </div>
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold" htmlFor="admin-email-otp-code">
                    6-Digit OTP
                  </label>
                  <input
                    id="admin-email-otp-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    className="form-control sfc-auth-input text-center fw-bold"
                    style={{ letterSpacing: "0.35em" }}
                    placeholder="••••••"
                    value={emailOtp}
                    onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </div>
                <div className="col-md-4 d-flex gap-2">
                  <button
                    type="submit"
                    className="btn sfc-btn-accent px-3 py-2 flex-grow-1"
                    style={{ height: 46 }}
                    disabled={verifyingEmailOtp || emailOtp.length !== 6}
                  >
                    {verifyingEmailOtp ? "Verifying..." : "Verify & Update"}
                  </button>
                  <button
                    type="button"
                    className="btn sfc-btn-outline-clean px-3"
                    style={{ height: 46 }}
                    disabled={emailCooldown > 0 || sendingEmailOtp}
                    onClick={() => handleRequestEmailOtp(null)}
                  >
                    {emailCooldown > 0 ? `${emailCooldown}s` : "Resend"}
                  </button>
                </div>
                <div className="col-12 small text-muted">
                  {emailExpiry > 0
                    ? `Code expires in ${formatCountdown(emailExpiry)}`
                    : "Code expired — click Resend to request a new OTP."}
                  {emailCooldown > 0 ? ` • Resend available in ${emailCooldown}s` : ""}
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
