import React, { useEffect } from "react";
import {
  IconCheckCircle,
  IconClock,
  IconReceipt,
  IconShield,
  IconWallet,
} from "./Icons";

const VARIANT_META = {
  placed: {
    ringClass: "is-accent",
    defaultBadge: "ORDER PLACED",
    defaultTitle: "Order Placed Successfully",
    Icon: IconReceipt,
  },
  confirmed: {
    ringClass: "is-info",
    defaultBadge: "ORDER CONFIRMED",
    defaultTitle: "Order Confirmed by Vendor",
    Icon: IconCheckCircle,
  },
  payment_success: {
    ringClass: "is-success",
    defaultBadge: "DEMO TRANSACTION",
    defaultTitle: "Payment Successful",
    Icon: IconWallet,
  },
  payment_pending: {
    ringClass: "is-warning",
    defaultBadge: "DEMO CASH SELECTED",
    defaultTitle: "Cash on Pickup Selected",
    Icon: IconClock,
  },
  completed: {
    ringClass: "is-success",
    defaultBadge: "ORDER COMPLETED",
    defaultTitle: "Order Completed!",
    Icon: IconCheckCircle,
  },
  error: {
    ringClass: "is-danger",
    defaultBadge: "ACTION REQUIRED",
    defaultTitle: "Something Went Wrong",
    Icon: IconShield,
  },
};

export default function StatusPopupModal({ popup, onClose }) {
  useEffect(() => {
    if (!popup) return undefined;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [popup, onClose]);

  if (!popup) return null;

  const meta = VARIANT_META[popup.variant] || VARIANT_META.confirmed;
  const Icon = meta.Icon;
  const details = Array.isArray(popup.details) ? popup.details : [];

  const handlePrimary = () => {
    if (popup.primaryAction?.onClick) {
      popup.primaryAction.onClick();
    }
    onClose?.();
  };

  const handleSecondary = () => {
    if (popup.secondaryAction?.onClick) {
      popup.secondaryAction.onClick();
    }
    onClose?.();
  };

  return (
    <div
      className="sfc-popup-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sfc-popup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="sfc-popup-card">
        <button
          type="button"
          className="sfc-popup-close"
          aria-label="Close popup"
          onClick={onClose}
        >
          &times;
        </button>

        <div className={`sfc-popup-icon-ring ${meta.ringClass}`}>
          <Icon size={28} />
        </div>

        {(popup.badge || meta.defaultBadge) && (
          <div className="mb-2">
            <span className={`sfc-popup-badge ${meta.ringClass}`}>
              {popup.badge || meta.defaultBadge}
            </span>
          </div>
        )}

        <h4 id="sfc-popup-title" className="fw-bold mb-1" style={{ color: "var(--sfc-navy)" }}>
          {popup.title || meta.defaultTitle}
        </h4>

        {popup.subtitle && (
          <p className="text-muted small mb-3 mx-auto" style={{ maxWidth: 380 }}>
            {popup.subtitle}
          </p>
        )}

        {details.length > 0 && (
          <div className="sfc-popup-details text-start mb-3">
            {details.map((row, idx) => (
              <div
                key={`${row.label}-${idx}`}
                className={`d-flex justify-content-between align-items-center gap-2 py-2 ${
                  idx < details.length - 1 ? "border-bottom" : ""
                }`}
              >
                <span className="text-muted small">{row.label}</span>
                <span
                  className={`small text-end ${row.bold ? "fw-bold" : "fw-semibold"}`}
                  style={{ color: row.accent ? "var(--sfc-accent-hover)" : "var(--sfc-navy)" }}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        )}

        {popup.notice && (
          <div className="sfc-popup-notice small mb-3">{popup.notice}</div>
        )}

        <div className="d-flex flex-wrap justify-content-center gap-2 mt-2">
          {popup.primaryAction ? (
            <button
              type="button"
              className="btn sfc-btn-accent px-4 py-2 flex-grow-1"
              onClick={handlePrimary}
            >
              {popup.primaryAction.label}
            </button>
          ) : (
            <button
              type="button"
              className="btn sfc-btn-accent px-4 py-2 flex-grow-1"
              onClick={onClose}
            >
              Got it
            </button>
          )}
          {popup.secondaryAction && (
            <button
              type="button"
              className="btn sfc-btn-outline-clean px-4 py-2"
              onClick={handleSecondary}
            >
              {popup.secondaryAction.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
