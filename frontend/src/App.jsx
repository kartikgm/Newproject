import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { PopupProvider } from "./contexts/PopupContext";
import AdminLayout from "./layouts/AdminLayout";
import CustomerLayout from "./layouts/CustomerLayout";
import VendorLayout from "./layouts/VendorLayout";
import AdminAuditLogsPage from "./pages/admin/AdminAuditLogsPage";
import AdminCategoriesPage from "./pages/admin/AdminCategoriesPage";
import AdminCustomersPage from "./pages/admin/AdminCustomersPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminLoginPage from "./pages/admin/AdminLoginPage";
import AdminMenusPage from "./pages/admin/AdminMenusPage";
import AdminOrdersPage from "./pages/admin/AdminOrdersPage";
import AdminPaymentsPage from "./pages/admin/AdminPaymentsPage";
import AdminProfileSettingsPage from "./pages/admin/AdminProfileSettingsPage";
import AdminReportsPage from "./pages/admin/AdminReportsPage";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminVendorsPage from "./pages/admin/AdminVendorsPage";
import CustomerBrowsePage from "./pages/customer/CustomerBrowsePage";
import CustomerCartPage from "./pages/customer/CustomerCartPage";
import CustomerDashboardPage from "./pages/customer/CustomerDashboardPage";
import CustomerDemoPaymentPage from "./pages/customer/CustomerDemoPaymentPage";
import CustomerLoginPage from "./pages/customer/CustomerLoginPage";
import CustomerOrdersPage from "./pages/customer/CustomerOrdersPage";
import CustomerProfilePage from "./pages/customer/CustomerProfilePage";
import CustomerRegisterPage from "./pages/customer/CustomerRegisterPage";
import VendorMenuDetailPage from "./pages/customer/VendorMenuDetailPage";
import CategoryMenuPage from "./pages/CategoryMenuPage";
import FoodDetailPage from "./pages/FoodDetailPage";
import HomePage from "./pages/HomePage";
import StallsPage from "./pages/StallsPage";
import VendorApplyPage from "./pages/vendor/VendorApplyPage";
import VendorDashboardPage from "./pages/vendor/VendorDashboardPage";
import VendorLoginPage from "./pages/vendor/VendorLoginPage";
import VendorMenuPage from "./pages/vendor/VendorMenuPage";
import VendorOrdersPage from "./pages/vendor/VendorOrdersPage";
import VendorProfilePage from "./pages/vendor/VendorProfilePage";
import VendorReportsPage from "./pages/vendor/VendorReportsPage";
import PortalProtectedRoute from "./routes/PortalProtectedRoute";
import { PORTALS } from "./services/apiClient";

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Homepage & Public Dish/Stall Catalog Exploration */}
      <Route path="/" element={<HomePage />} />
      <Route path="/menu" element={<CategoryMenuPage />} />
      <Route path="/stalls" element={<StallsPage />} />
      <Route path="/foods/:itemId" element={<FoodDetailPage insidePortal={false} />} />
      <Route path="/stalls/:vendorId" element={<VendorMenuDetailPage insidePortal={false} />} />

      {/* 1. Customer Portal (Isolated Auth + Layout + Protected Routes) */}
      <Route path="/customer/login" element={<CustomerLoginPage />} />
      <Route path="/customer/register" element={<CustomerRegisterPage />} />
      <Route
        path="/customer"
        element={<PortalProtectedRoute portal={PORTALS.CUSTOMER} loginPath="/customer/login" />}
      >
        <Route element={<CustomerLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<CustomerDashboardPage />} />
          <Route path="browse" element={<CustomerBrowsePage />} />
          <Route path="foods/:itemId" element={<FoodDetailPage insidePortal={true} />} />
          <Route path="vendors/:vendorId" element={<VendorMenuDetailPage insidePortal={true} />} />
          <Route path="cart" element={<CustomerCartPage />} />
          <Route path="orders" element={<CustomerOrdersPage />} />
          <Route path="orders/:orderId/pay/:voId" element={<CustomerDemoPaymentPage />} />
          <Route path="profile" element={<CustomerProfilePage />} />
        </Route>
      </Route>

      {/* 2. Vendor Portal (Isolated Auth + Layout + Protected Routes) */}
      <Route path="/vendor/login" element={<VendorLoginPage />} />
      <Route path="/vendor/apply" element={<VendorApplyPage />} />
      <Route
        path="/vendor"
        element={<PortalProtectedRoute portal={PORTALS.VENDOR} loginPath="/vendor/login" />}
      >
        <Route element={<VendorLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<VendorDashboardPage />} />
          <Route path="menu" element={<VendorMenuPage />} />
          <Route path="orders" element={<VendorOrdersPage />} />
          <Route path="reports" element={<VendorReportsPage />} />
          <Route path="profile" element={<VendorProfilePage />} />
        </Route>
      </Route>

      {/* 3. Admin Portal (Dedicated Auth + Layout + Protected Routes) */}
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route
        path="/admin"
        element={<PortalProtectedRoute portal={PORTALS.ADMIN} loginPath="/admin/login" />}
      >
        <Route element={<AdminLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="customers" element={<AdminCustomersPage />} />
          <Route path="vendors" element={<AdminVendorsPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="menus" element={<AdminMenusPage />} />
          <Route path="payments" element={<AdminPaymentsPage />} />
          <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          <Route path="profile" element={<AdminProfileSettingsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
        </Route>
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PopupProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </PopupProvider>
    </AuthProvider>
  );
}
