import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PopupProvider, usePopup } from "../contexts/PopupContext";

function TriggerHarness({ config, toast }) {
  const { showPopup, showToast } = usePopup();
  return (
    <div>
      <button type="button" onClick={() => showPopup(config)}>
        Open Popup
      </button>
      {toast && (
        <button type="button" onClick={() => showToast(toast)}>
          Open Toast
        </button>
      )}
    </div>
  );
}

describe("StatusPopupModal & Floating Toast Notifications", () => {
  it("renders Order Placed modal with summary details and closes on dismiss", () => {
    render(
      <PopupProvider>
        <TriggerHarness
          config={{
            variant: "placed",
            badge: "ORDER PLACED",
            title: "Order Placed Successfully!",
            subtitle: "Sent to vendor stall for confirmation.",
            details: [
              { label: "Order Number", value: "ORD-TEST-001", bold: true },
              { label: "Total Amount", value: "₹250.00", bold: true, accent: true },
            ],
            notice: "No payment is deducted yet.",
          }}
        />
      </PopupProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Open Popup" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Order Placed Successfully!")).toBeInTheDocument();
    expect(screen.getByText("ORD-TEST-001")).toBeInTheDocument();
    expect(screen.getByText("₹250.00")).toBeInTheDocument();
    expect(screen.getByText("No payment is deducted yet.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders Order Confirmed modal and triggers Pay Now primary action", () => {
    const onPayNow = vi.fn();
    render(
      <PopupProvider>
        <TriggerHarness
          config={{
            variant: "confirmed",
            badge: "ORDER CONFIRMED",
            title: "Order Confirmed by Vendor!",
            details: [{ label: "Sub-Order ID", value: "ORD-TEST-001-V1", bold: true }],
            primaryAction: { label: "Pay Now (₹250.00)", onClick: onPayNow },
            secondaryAction: { label: "Later" },
          }}
        />
      </PopupProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Open Popup" }));
    expect(screen.getByText("Order Confirmed by Vendor!")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pay Now (₹250.00)" }));
    expect(onPayNow).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders Payment Success modal and floating toast notification", () => {
    render(
      <PopupProvider>
        <TriggerHarness
          config={{
            variant: "payment_success",
            badge: "DEMO TRANSACTION",
            title: "Demo Payment Successful!",
            details: [{ label: "Demo Transaction ID", value: "DEMO-UPI-12345", bold: true }],
            notice: "DEMO PAYMENT – NO REAL MONEY WAS DEDUCTED.",
          }}
          toast={{
            type: "success",
            title: "Payment Successful",
            message: "DEMO-UPI-12345 recorded.",
          }}
        />
      </PopupProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Open Toast" }));
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("DEMO-UPI-12345 recorded.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open Popup" }));
    expect(screen.getByText("Demo Payment Successful!")).toBeInTheDocument();
    expect(screen.getByText("DEMO-UPI-12345")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders Order Completed modal", () => {
    render(
      <PopupProvider>
        <TriggerHarness
          config={{
            variant: "completed",
            badge: "ORDER COMPLETED",
            title: "Order Completed!",
            subtitle: "Thank you for ordering. Enjoy your meal!",
            primaryAction: { label: "Done" },
          }}
        />
      </PopupProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Open Popup" }));
    expect(screen.getByText("Order Completed!")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });
});
