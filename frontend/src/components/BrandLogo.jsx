import React from "react";

export default function BrandLogo({ subtitle = "", light = true }) {
  return (
    <div className="d-inline-flex align-items-center gap-2">
      <span
        className="d-inline-flex align-items-center justify-content-center rounded-3 shadow-sm"
        style={{
          width: 36,
          height: 36,
          backgroundColor: "#f97316",
          color: "#ffffff",
          flexShrink: 0,
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 11h18" />
          <path d="M5 11a7 7 0 0 0 14 0" />
          <path d="M8 21h8" />
          <path d="M12 18v3" />
          <path d="M8 6c0-1.5 1-2.5 1-3.5" />
          <path d="M12 6c0-1.5 1-2.5 1-3.5" />
          <path d="M16 6c0-1.5 1-2.5 1-3.5" />
        </svg>
      </span>
      <div className="lh-1">
        <div
          className={`fw-bold ${light ? "text-white" : "text-dark"}`}
          style={{ fontSize: "0.95rem", letterSpacing: "0.02em" }}
        >
          SMART FOOD COURT
        </div>
        {subtitle && (
          <div
            style={{
              fontSize: "0.7rem",
              marginTop: "3px",
              color: light ? "#94a3b8" : "#64748b",
              fontWeight: 500,
            }}
          >
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
