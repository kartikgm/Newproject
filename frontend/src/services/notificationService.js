import { getApiForPortal } from "./apiClient";

export const notificationService = {
  async list(portal, params = {}) {
    const api = getApiForPortal(portal);
    const res = await api.get("/notifications", { params });
    return res.data.data;
  },
  async markRead(portal, notifId) {
    const api = getApiForPortal(portal);
    const res = await api.patch(`/notifications/${notifId}/read`);
    return res.data.data;
  },
  async markAllRead(portal) {
    const api = getApiForPortal(portal);
    await api.post("/notifications/read-all");
  },
};
