import { customerApi } from "./apiClient";

export const customerService = {
  async getDashboard() {
    const res = await customerApi.get("/customer/dashboard");
    return res.data.data;
  },
  async getProfile() {
    const res = await customerApi.get("/customer/profile");
    return res.data.data;
  },
  async updateProfile(payload) {
    const res = await customerApi.put("/customer/profile", payload);
    return res.data.data;
  },
  async getCart() {
    const res = await customerApi.get("/customer/cart");
    return res.data.data;
  },
  async addToCart(payload) {
    const res = await customerApi.post("/customer/cart/items", payload);
    return res.data.data;
  },
  async updateCartItem(cartItemId, payload) {
    const res = await customerApi.patch(`/customer/cart/items/${cartItemId}`, payload);
    return res.data.data;
  },
  async removeCartItem(cartItemId) {
    const res = await customerApi.delete(`/customer/cart/items/${cartItemId}`);
    return res.data.data;
  },
  async clearCart() {
    const res = await customerApi.delete("/customer/cart");
    return res.data.data;
  },
  async placeOrder(payload) {
    const res = await customerApi.post("/customer/orders", payload);
    return res.data.data;
  },
  async getOrders(params = {}) {
    const res = await customerApi.get("/customer/orders", { params });
    return res.data;
  },
  async getOrderDetail(orderId) {
    const res = await customerApi.get(`/customer/orders/${orderId}`);
    return res.data.data;
  },
  async cancelVendorOrder(orderId, voId) {
    const res = await customerApi.post(`/customer/orders/${orderId}/vendor-orders/${voId}/cancel`);
    return res.data.data;
  },
  async completePickup(orderId, voId) {
    const res = await customerApi.post(`/customer/orders/${orderId}/vendor-orders/${voId}/complete-pickup`);
    return res.data.data;
  },
  async submitDemoPayment(orderId, voId, payload) {
    const res = await customerApi.post(`/customer/orders/${orderId}/vendor-orders/${voId}/demo-payment`, payload);
    return res.data;
  },
  async getPayments(params = {}) {
    const res = await customerApi.get("/customer/payments", { params });
    return res.data;
  },
};
