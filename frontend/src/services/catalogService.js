import { publicApi } from "./apiClient";

export const catalogService = {
  async getCategories() {
    const res = await publicApi.get("/categories");
    return res.data.data;
  },
  async getVendors(params = {}) {
    const res = await publicApi.get("/vendors", { params });
    return res.data;
  },
  async getVendorDetail(vendorId) {
    const res = await publicApi.get(`/vendors/${vendorId}`);
    return res.data.data;
  },
  async getMenuItems(params = {}) {
    const res = await publicApi.get("/menu-items", { params });
    return res.data;
  },
  async getMenuItemDetail(itemId) {
    const res = await publicApi.get(`/menu-items/${itemId}`);
    return res.data.data;
  },
};
