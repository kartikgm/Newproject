import React from "react";

export default function ToastBanner({ alert, onClose }) {
  if (!alert?.message) return null;
  const type = alert.type === "error" ? "danger" : alert.type || "success";
  return (
    <div className={`alert alert-${type} alert-dismissible fade show d-flex align-items-center mb-3`} role="alert">
      <div className="flex-grow-1 small fw-medium">{alert.message}</div>
      {onClose && (
        <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
      )}
    </div>
  );
}
