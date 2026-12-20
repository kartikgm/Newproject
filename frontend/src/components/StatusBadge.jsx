import React from "react";

const STATUS_STYLE_MAP = {
  ACTIVE: "bg-success-subtle text-success-emphasis border border-success-subtle",
  BLOCKED: "bg-danger-subtle text-danger-emphasis border border-danger-subtle",
  PENDING: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
  ACCEPTED: "bg-info-subtle text-info-emphasis border border-info-subtle",
  CONFIRMED: "bg-info-subtle text-info-emphasis border border-info-subtle",
  PREPARING: "bg-primary-subtle text-primary-emphasis border border-primary-subtle",
  PARTIALLY_READY: "bg-primary-subtle text-primary-emphasis border border-primary-subtle",
  READY: "bg-success-subtle text-success-emphasis border border-success-subtle",
  READY_FOR_PICKUP: "bg-success-subtle text-success-emphasis border border-success-subtle",
  COMPLETED: "bg-success text-white",
  SUCCESS: "bg-success-subtle text-success-emphasis border border-success-subtle",
  NOT_PAID: "bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle",
  PARTIALLY_PAID: "bg-warning-subtle text-warning-emphasis border border-warning-subtle",
  APPROVED: "bg-success-subtle text-success-emphasis border border-success-subtle",
  REJECTED: "bg-danger-subtle text-danger-emphasis border border-danger-subtle",
  CANCELLED: "bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle",
  SUSPENDED: "bg-danger-subtle text-danger-emphasis border border-danger-subtle",
  FAILED: "bg-danger-subtle text-danger-emphasis border border-danger-subtle",
};

export default function StatusBadge({ status }) {
  const key = String(status || "UNKNOWN").toUpperCase();
  const cls = STATUS_STYLE_MAP[key] || "bg-light text-dark border";
  return (
    <span className={`badge rounded-pill px-2 py-1 fw-semibold ${cls}`}>
      {key.replaceAll("_", " ")}
    </span>
  );
}
