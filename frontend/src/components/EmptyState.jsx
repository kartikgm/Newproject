import React from "react";
import { IconStore } from "./Icons";

export default function EmptyState({ title, description, action = null, icon = null }) {
  return (
    <div className="sfc-card p-5 text-center my-2">
      <div
        className="mx-auto mb-3 d-inline-flex align-items-center justify-content-center rounded-4"
        style={{
          width: 56,
          height: 56,
          backgroundColor: "#fff7ed",
          color: "#ea580c",
          border: "1px solid #fed7aa",
        }}
      >
        {icon || <IconStore size={24} />}
      </div>
      <h5 className="fw-bold mb-1">{title}</h5>
      <p className="text-muted small mb-3 mx-auto" style={{ maxWidth: 440 }}>
        {description}
      </p>
      {action}
    </div>
  );
}
