import { vendorApi } from "./apiClient";

export const vendorService = {
  async getDashboard() {
    const res = await vendorApi.get("/vendor/dashboard");
    return res.data.data;
  },
  async getProfile() {
    const res = await vendorApi.get("/vendor/profile");
    return res.data.data;
  },
  async updateProfile(payload) {
    const res = await vendorApi.put("/vendor/profile", payload);
    return res.data.data;
  },
  async uploadLogo(file) {
    const fd = new FormData();
    fd.append("image", file);
    const res = await vendorApi.post("/vendor/profile/logo", fd);
    return res.data.data;
  },
  async getMenu(params = {}) {
    const res = await vendorApi.get("/vendor/menu", { params });
    return res.data;
  },
  async createMenuItem(payload) {
    const res = await vendorApi.post("/vendor/menu", payload);
    return res.data.data;
  },
  async updateMenuItem(itemId, payload) {
    const res = await vendorApi.put(`/vendor/menu/${itemId}`, payload);
    return res.data.data;
  },
  async toggleAvailability(itemId, isAvailable) {
    const res = await vendorApi.patch(`/vendor/menu/${itemId}/availability`, {
      is_available: isAvailable,
    });
    return res.data.data;
  },
  async deleteMenuItem(itemId) {
    const res = await vendorApi.delete(`/vendor/menu/${itemId}`);
    return res.data;
  },
  async uploadMenuImage(itemId, file) {
    const fd = new FormData();
    fd.append("image", file);
    const res = await vendorApi.post(`/vendor/menu/${itemId}/image`, fd);
    return res.data.data;
  },
  async deleteMenuImage(itemId) {
    const res = await vendorApi.delete(`/vendor/menu/${itemId}/image`);
    return res.data.data;
  },
  async getOrders(params = {}) {
    const res = await vendorApi.get("/vendor/orders", { params });
    return res.data;
  },
  async getOrderDetail(voId) {
    const res = await vendorApi.get(`/vendor/orders/${voId}`);
    return res.data.data;
  },
  async updateOrderStatus(voId, payload) {
    const res = await vendorApi.patch(`/vendor/orders/${voId}/status`, payload);
    return res.data.data;
  },
  async collectCash(voId) {
    const res = await vendorApi.post(`/vendor/orders/${voId}/collect-cash`);
    return res.data.data;
  },
  async getSalesReport() {
    const res = await vendorApi.get("/vendor/reports/sales");
    return res.data.data;
  },
};
