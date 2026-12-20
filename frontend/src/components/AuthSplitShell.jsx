import React from "react";
import { Link } from "react-router-dom";
import BrandLogo from "./BrandLogo";

export default function AuthSplitShell({
  portalSubtitle,
  heroEyebrow,
  heroTitle,
  heroDescription,
  heroImage,
  heroImageAlt,
  heroCaptionTitle,
  heroCaptionText,
  highlights = [],
  footerNote,
  wide = false,
  children,
}) {
  return (
    <div className="sfc-auth-shell">
      <aside className="sfc-auth-brand">
        <div>
          <Link to="/" className="text-decoration-none d-inline-block">
            <BrandLogo subtitle={portalSubtitle} light={true} />
          </Link>

          <div className="mt-4 mt-lg-5">
            <div className="sfc-auth-accent-bar mb-3" />
            {heroEyebrow && (
              <div
                className="text-uppercase fw-bold mb-2"
                style={{ fontSize: "0.72rem", letterSpacing: "0.1em", color: "#fb923c" }}
              >
                {heroEyebrow}
              </div>
            )}
            <h1
              className="fw-bold text-white mb-3"
              style={{ fontSize: "clamp(1.55rem, 2.5vw, 2.15rem)", lineHeight: 1.2 }}
            >
              {heroTitle}
            </h1>
            <p className="mb-4" style={{ color: "#94a3b8", fontSize: "0.95rem", maxWidth: 460 }}>
              {heroDescription}
            </p>
          </div>

          {heroImage && (
            <div className="sfc-auth-visual mb-4">
              <img src={heroImage} alt={heroImageAlt || "Smart Food Court"} />
              {(heroCaptionTitle || heroCaptionText) && (
                <div className="sfc-auth-visual-caption">
                  {heroCaptionTitle && <div className="fw-bold small text-white">{heroCaptionTitle}</div>}
                  {heroCaptionText && (
                    <div style={{ fontSize: "0.76rem", color: "#cbd5e1" }}>{heroCaptionText}</div>
                  )}
                </div>
              )}
            </div>
          )}

          {highlights.length > 0 && (
            <div className="sfc-auth-features d-flex flex-column gap-3">
              {highlights.map((item) => (
                <div key={item.title} className="d-flex align-items-start gap-3">
                  <span className="sfc-auth-feature-icon">{item.icon}</span>
                  <div>
                    <div className="fw-semibold small text-white">{item.title}</div>
                    <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>{item.description}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-4 mt-4 border-top border-secondary border-opacity-25 d-none d-lg-flex justify-content-between align-items-center small" style={{ color: "#64748b" }}>
          <span>{footerNote || "Smart Food Court Platform"}</span>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </aside>

      <main className="sfc-auth-panel">
        <div className={`sfc-auth-card ${wide ? "sfc-auth-card-wide" : ""}`}>
          {children}
        </div>
        <div className="text-center mt-4 small text-muted">
          <Link to="/" className="text-decoration-none text-muted fw-medium">
            &larr; Return to Food Court Home
          </Link>
        </div>
      </main>
    </div>
  );
}
