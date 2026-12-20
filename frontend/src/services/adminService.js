import { adminApi } from "./apiClient";

export const adminService = {
  async getDashboard() {
    const res = await adminApi.get("/admin/dashboard");
    return res.data.data;
  },
  async getUsersSummary() {
    const res = await adminApi.get("/admin/users/summary");
    return res.data.data;
  },
  async getUsers(params = {}) {
    const res = await adminApi.get("/admin/users", { params });
    return res.data;
  },
  async updateUserStatus(userId, status) {
    const res = await adminApi.patch(`/admin/users/${userId}/status`, { status });
    return res.data.data;
  },
  async getCustomers(params = {}) {
    const res = await adminApi.get("/admin/customers", { params });
    return res.data;
  },
  async setCustomerStatus(userId, isActive) {
    const res = await adminApi.patch(`/admin/customers/${userId}/status`, { is_active: isActive });
    return res.data.data;
  },
  async getVendors(params = {}) {
    const res = await adminApi.get("/admin/vendors", { params });
    return res.data;
  },
  async createVendor(payload) {
    const res = await adminApi.post("/admin/vendors", payload);
    return res.data.data;
  },
  async approveVendor(vendorId) {
    const res = await adminApi.post(`/admin/vendors/${vendorId}/approve`);
    return res.data.data;
  },
  async rejectVendor(vendorId, rejectionReason) {
    const res = await adminApi.post(`/admin/vendors/${vendorId}/reject`, {
      rejection_reason: rejectionReason,
    });
    return res.data.data;
  },
  async updateVendorStatus(vendorId, approvalStatus) {
    const res = await adminApi.patch(`/admin/vendors/${vendorId}/status`, {
      approval_status: approvalStatus,
    });
    return res.data.data;
  },
  async getCategories() {
    const res = await adminApi.get("/admin/categories");
    return res.data.data;
  },
  async createCategory(payload) {
    const res = await adminApi.post("/admin/categories", payload);
    return res.data.data;
  },
  async updateCategory(catId, payload) {
    const res = await adminApi.put(`/admin/categories/${catId}`, payload);
    return res.data.data;
  },
  async deleteCategory(catId) {
    const res = await adminApi.delete(`/admin/categories/${catId}`);
    return res.data;
  },
  async getMenuItems(params = {}) {
    const res = await adminApi.get("/admin/menu-items", { params });
    return res.data;
  },
  async toggleMenuItemAvailability(itemId, isAvailable) {
    const res = await adminApi.patch(`/admin/menu-items/${itemId}/availability`, {
      is_available: isAvailable,
    });
    return res.data.data;
  },
  async getOrders(params = {}) {
    const res = await adminApi.get("/admin/orders", { params });
    return res.data;
  },
  async getOrderDetail(orderId) {
    const res = await adminApi.get(`/admin/orders/${orderId}`);
    return res.data.data;
  },
  async getPayments(params = {}) {
    const res = await adminApi.get("/admin/payments", { params });
    return res.data;
  },
  async collectCashPayment(paymentId) {
    const res = await adminApi.post(`/admin/payments/${paymentId}/collect`);
    return res.data.data;
  },
  async getSalesReport() {
    const res = await adminApi.get("/admin/reports/sales");
    return res.data.data;
  },
  async getAuditLogs(params = {}) {
    const res = await adminApi.get("/admin/audit-logs", { params });
    return res.data;
  },
  async getSettings() {
    const res = await adminApi.get("/admin/settings");
    return res.data.data;
  },
  async saveSetting(payload) {
    const res = await adminApi.put("/admin/settings", payload);
    return res.data.data;
  },
  async getProfile() {
    const res = await adminApi.get("/admin/profile");
    return res.data.data;
  },
  async updateProfile(payload) {
    const res = await adminApi.put("/admin/profile", payload);
    return res.data.data;
  },
  async requestEmailChangeOtp(newEmail) {
    const res = await adminApi.post("/admin/profile/email/otp/request", { new_email: newEmail });
    return res.data.data;
  },
  async verifyEmailChangeOtp(newEmail, otp) {
    const res = await adminApi.post("/admin/profile/email/otp/verify", { new_email: newEmail, otp });
    return res.data.data;
  },
  async changePassword(payload) {
    const res = await adminApi.put("/admin/profile/password", payload);
    return res.data;
  },
};
