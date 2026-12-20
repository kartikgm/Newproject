import { getApiForPortal, publicApi } from "./apiClient";

export const authService = {
  async loginPortal(portal, email, password) {
    const res = await publicApi.post(`/auth/${portal}/login`, { email, password });
    return res.data.data;
  },

  async requestCustomerOtp(email) {
    const res = await publicApi.post("/auth/customer/otp/request", { email });
    return res.data.data;
  },

  async verifyCustomerOtp(email, otp) {
    const res = await publicApi.post("/auth/customer/otp/verify", { email, otp });
    return res.data.data;
  },

  async requestPortalOtp(portal, email) {
    const res = await publicApi.post(`/auth/${portal}/otp/request`, { email });
    return res.data.data;
  },

  async verifyPortalOtp(portal, email, otp) {
    const res = await publicApi.post(`/auth/${portal}/otp/verify`, { email, otp });
    return res.data.data;
  },

  async registerCustomer(payload) {
    const res = await publicApi.post("/auth/customer/register", payload);
    return res.data.data;
  },

  async applyVendor(payload) {
    const res = await publicApi.post("/auth/vendor/apply", payload);
    return res.data;
  },

  async getSession(portal) {
    const api = getApiForPortal(portal);
    const res = await api.get("/auth/me");
    return res.data.data;
  },

  async logoutPortal(portal, refreshToken) {
    const api = getApiForPortal(portal);
    await api.post("/auth/logout", { refresh_token: refreshToken });
  },
};
