import React from "react";
import { MemoryRouter } from "react-router-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AppRoutes } from "../App";
import { AuthProvider } from "../contexts/AuthContext";
import { PORTALS, ROLES, setPortalSession } from "../services/apiClient";
import { authService } from "../services/authService";

vi.mock("../services/authService", () => ({
  authService: {
    loginPortal: vi.fn(),
    requestCustomerOtp: vi.fn(),
    verifyCustomerOtp: vi.fn(),
    registerCustomer: vi.fn(),
    applyVendor: vi.fn(),
    getSession: vi.fn(),
    logoutPortal: vi.fn(),
  },
}));

vi.mock("../services/catalogService", () => ({
  catalogService: {
    getCategories: vi.fn().mockResolvedValue([]),
    getVendors: vi.fn().mockResolvedValue({ data: [] }),
    getMenuItems: vi.fn().mockResolvedValue({ data: [] }),
    getVendorDetail: vi.fn(),
  },
}));

import { customerService } from "../services/customerService";

vi.mock("../services/customerService", () => ({
  customerService: {
    getDashboard: vi.fn().mockResolvedValue({
      stats: { total_orders: 0, active_orders: 0, completed_orders: 0, total_spent: 0 },
      recent_orders: [],
    }),
    getOrders: vi.fn().mockResolvedValue({ data: [] }),
    getOrderDetail: vi.fn(),
    submitDemoPayment: vi.fn(),
  },
}));

vi.mock("../services/vendorService", () => ({
  vendorService: {
    getDashboard: vi.fn().mockResolvedValue({
      vendor: { stall_name: "Test Stall", stall_number: "A-1" },
      stats: {
        pending_orders: 0,
        accepted_orders: 0,
        preparing_orders: 0,
        ready_orders: 0,
        completed_orders: 0,
        menu_items_available: 0,
        menu_items_total: 0,
        total_revenue: 0,
      },
      recent_orders: [],
    }),
  },
}));

vi.mock("../services/adminService", () => ({
  adminService: {
    getDashboard: vi.fn().mockResolvedValue({
      stats: {
        total_customers: 0,
        approved_vendors: 0,
        pending_vendors: 0,
        total_menu_items: 0,
        total_categories: 0,
        total_orders: 0,
        paid_revenue: 0,
      },
      recent_orders: [],
      recent_audit_logs: [],
    }),
  },
}));

vi.mock("../services/notificationService", () => ({
  notificationService: {
    list: vi.fn().mockResolvedValue({ items: [], unread_count: 0 }),
    markAllRead: vi.fn(),
    markRead: vi.fn(),
  },
}));

function renderAt(initialRoute) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe("3-Portal Isolation (Customer, Vendor, Admin) & Kitchen Removal", () => {
  it("renders Customer Email OTP flow and logs in to Customer Dashboard", async () => {
    authService.requestCustomerOtp.mockResolvedValueOnce({
      message: "If a registered customer account exists for this email, a 6-digit verification code has been sent.",
      cooldown_seconds: 60,
      expires_in_minutes: 5,
    });
    authService.verifyCustomerOtp.mockResolvedValueOnce({
      user: { id: 1, email: "cust@example.com", full_name: "Alice", role: ROLES.CUSTOMER },
      tokens: { access_token: "c-tok", refresh_token: "c-ref", portal: PORTALS.CUSTOMER, role: ROLES.CUSTOMER },
      context: {},
    });
    authService.getSession.mockResolvedValueOnce({
      portal: PORTALS.CUSTOMER,
      user: { id: 1, email: "cust@example.com", full_name: "Alice", role: ROLES.CUSTOMER },
      context: {},
    });

    renderAt("/customer/login");
    expect(screen.getByText("Customer Sign In")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Registered Email Address/i), {
      target: { value: "cust@example.com" },
    });
    fireEvent.submit(screen.getByRole("button", { name: /Send OTP/i }).closest("form"));

    await waitFor(() => {
      expect(screen.getByLabelText(/6-Digit Verification Code/i)).toBeInTheDocument();
      expect(screen.getByText(/Resend OTP in 60s/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/6-Digit Verification Code/i), {
      target: { value: "123456" },
    });
    fireEvent.submit(screen.getByRole("button", { name: /Verify OTP & Sign In/i }).closest("form"));

    await waitFor(() => {
      expect(screen.getByText("Customer Dashboard")).toBeInTheDocument();
    });
  });

  it("allows Customer to switch to Password login mode and sign in", async () => {
    authService.loginPortal.mockResolvedValueOnce({
      user: { id: 1, email: "cust@example.com", full_name: "Alice", role: ROLES.CUSTOMER },
      tokens: { access_token: "cp-tok", refresh_token: "cp-ref", portal: PORTALS.CUSTOMER, role: ROLES.CUSTOMER },
      context: {},
    });
    authService.getSession.mockResolvedValueOnce({
      portal: PORTALS.CUSTOMER,
      user: { id: 1, email: "cust@example.com", full_name: "Alice", role: ROLES.CUSTOMER },
      context: {},
    });

    renderAt("/customer/login");
    fireEvent.click(screen.getByRole("button", { name: /Sign in with Password instead/i }));
    expect(screen.getByText("PASSWORD")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Email Address$/i), {
      target: { value: "cust@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "Customer@123" },
    });
    fireEvent.submit(screen.getByRole("button", { name: /^Sign In$/i }).closest("form"));

    await waitFor(() => {
      expect(authService.loginPortal).toHaveBeenCalledWith(PORTALS.CUSTOMER, "cust@example.com", "Customer@123");
      expect(screen.getByText("Customer Dashboard")).toBeInTheDocument();
    });
  });

  it("renders all 3 active login pages cleanly with no Admin public signup", () => {
    const c = renderAt("/customer/login");
    expect(screen.getByText("EMAIL OTP")).toBeInTheDocument();
    c.unmount();

    const v = renderAt("/vendor/login");
    expect(screen.getByText(/Vendor Portal Sign In/i)).toBeInTheDocument();
    v.unmount();

    const a = renderAt("/admin/login");
    expect(screen.getByRole("heading", { name: "Administration Portal" })).toBeInTheDocument();
    expect(screen.queryByText(/Register/i)).not.toBeInTheDocument();
    a.unmount();
  });

  it("redirects removed /kitchen/* routes back to home", async () => {
    const k1 = renderAt("/kitchen/login");
    await waitFor(() => {
      expect(screen.getByText(/Your Favourite Food/i)).toBeInTheDocument();
    });
    k1.unmount();

    const k2 = renderAt("/kitchen/dashboard");
    await waitFor(() => {
      expect(screen.getByText(/Your Favourite Food/i)).toBeInTheDocument();
    });
    k2.unmount();
  });

  it("shows 403 Unauthorized Access when Customer visits Vendor or Admin dashboard", async () => {
    setPortalSession(PORTALS.CUSTOMER, {
      portal: PORTALS.CUSTOMER,
      accessToken: "cust-token",
      refreshToken: "cust-refresh",
      user: { id: 1, email: "cust@example.com", full_name: "Cust", role: ROLES.CUSTOMER },
      context: {},
    });

    for (const path of ["/vendor/dashboard", "/admin/dashboard"]) {
      const view = renderAt(path);
      await waitFor(() => {
        expect(screen.getByText("Portal Access Denied")).toBeInTheDocument();
        expect(screen.getByText(/Return to Customer Dashboard/i)).toBeInTheDocument();
      });
      view.unmount();
    }
  });

  it("enforces reverse cross-role blocking for Vendor", async () => {
    setPortalSession(PORTALS.VENDOR, {
      portal: PORTALS.VENDOR,
      accessToken: "v-token",
      refreshToken: "v-ref",
      user: { id: 2, email: "v@example.com", full_name: "Vendor", role: ROLES.VENDOR },
      context: { vendor: { stall_name: "Test Stall" } },
    });

    for (const path of ["/customer/dashboard", "/admin/dashboard"]) {
      const view = renderAt(path);
      await waitFor(() => {
        expect(screen.getByText("Portal Access Denied")).toBeInTheDocument();
        expect(screen.getByText(/Return to Vendor Dashboard/i)).toBeInTheDocument();
      });
      view.unmount();
    }
  });

  it("navigates from My Orders Pay Now button to Demo Payment page without redirecting home", async () => {
    const sampleOrder = {
      id: 6,
      order_number: "ORD-25BF9D1267",
      overall_status: "CONFIRMED",
      payment_status: "NOT_PAID",
      total_amount: 100,
      created_at: "2026-12-20T13:46:15Z",
      vendor_orders: [
        {
          id: 8,
          vendor_order_number: "ORD-25BF9D1267-V1",
          vendor_name: "Napoli Hearth",
          stall_number: "A-1",
          status: "ACCEPTED",
          payment_status: "NOT_PAID",
          subtotal: 100,
          items: [
            { id: 17, item_name: "pizza", quantity: 1, line_total: 100, prep_status: "PENDING" },
          ],
        },
      ],
    };

    setPortalSession(PORTALS.CUSTOMER, {
      portal: PORTALS.CUSTOMER,
      accessToken: "cust-pay-token",
      refreshToken: "cust-pay-refresh",
      user: { id: 3, email: "cust@example.com", full_name: "Anil", role: ROLES.CUSTOMER },
      context: {},
    });
    authService.getSession.mockResolvedValue({
      portal: PORTALS.CUSTOMER,
      user: { id: 3, email: "cust@example.com", full_name: "Anil", role: ROLES.CUSTOMER },
      context: {},
    });
    customerService.getOrders.mockResolvedValueOnce({ data: [sampleOrder] });
    customerService.getOrderDetail.mockResolvedValueOnce(sampleOrder);

    renderAt("/customer/orders");

    const payBtn = await screen.findByRole("link", { name: /Pay Now/i });
    expect(payBtn).toHaveAttribute("href", "/customer/orders/6/pay/8");

    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(screen.queryByText(/DEMO PAYMENT – NO REAL MONEY WILL BE DEDUCTED/i)).not.toBeInTheDocument();
      expect(screen.getByText("DEMO MODE")).toBeInTheDocument();
      expect(screen.getByText(/Select Demo Payment Method/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Confirm Demo Payment/i })).toBeInTheDocument();
    });
  });

  it("renders Email OTP & Password tabs on Vendor and Admin login pages", async () => {
    authService.requestPortalOtp = vi.fn().mockResolvedValue({
      message: "If a registered account exists for this email, a 6-digit verification code has been sent.",
      cooldown_seconds: 60,
      expires_in_minutes: 5,
    });

    const v = renderAt("/vendor/login");
    expect(screen.getByRole("tab", { name: /Password Login/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Email OTP Login/i }));
    fireEvent.change(screen.getByLabelText(/Registered Vendor Email/i), {
      target: { value: "vendor@smartfoodcourt.com" },
    });
    fireEvent.submit(screen.getByRole("button", { name: /Send OTP/i }).closest("form"));
    await waitFor(() => {
      expect(screen.getByLabelText(/6-Digit Verification Code/i)).toBeInTheDocument();
      expect(screen.getByText(/Code expires in/i)).toBeInTheDocument();
      expect(screen.getByText(/Resend OTP in 60s/i)).toBeInTheDocument();
    });
    v.unmount();

    const a = renderAt("/admin/login");
    expect(screen.getByRole("tab", { name: /Password Login/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Email OTP Login/i }));
    fireEvent.change(screen.getByLabelText(/Registered Administrator Email/i), {
      target: { value: "admin@smartfoodcourt.com" },
    });
    fireEvent.submit(screen.getByRole("button", { name: /Send OTP/i }).closest("form"));
    await waitFor(() => {
      expect(screen.getByLabelText(/6-Digit Verification Code/i)).toBeInTheDocument();
      expect(screen.getByText(/Code expires in/i)).toBeInTheDocument();
      expect(screen.getByText(/Resend OTP in 60s/i)).toBeInTheDocument();
    });
    a.unmount();
  });

  it("blocks Customer and Vendor from accessing Admin Profile Settings", async () => {
    setPortalSession(PORTALS.CUSTOMER, {
      portal: PORTALS.CUSTOMER,
      accessToken: "cust-token",
      refreshToken: "cust-refresh",
      user: { id: 1, email: "cust@example.com", full_name: "Cust", role: ROLES.CUSTOMER },
      context: {},
    });
    const cView = renderAt("/admin/profile");
    await waitFor(() => {
      expect(screen.getByText("Portal Access Denied")).toBeInTheDocument();
    });
    cView.unmount();

    setPortalSession(PORTALS.VENDOR, {
      portal: PORTALS.VENDOR,
      accessToken: "v-token",
      refreshToken: "v-ref",
      user: { id: 2, email: "v@example.com", full_name: "Vendor", role: ROLES.VENDOR },
      context: {},
    });
    const vView = renderAt("/admin/profile");
    await waitFor(() => {
      expect(screen.getByText("Portal Access Denied")).toBeInTheDocument();
    });
    vView.unmount();
  });
});
