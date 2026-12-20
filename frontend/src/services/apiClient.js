import axios from "axios";

export const PORTALS = {
  CUSTOMER: "customer",
  VENDOR: "vendor",
  ADMIN: "admin",
};

export const ROLES = {
  CUSTOMER: "CUSTOMER",
  VENDOR: "VENDOR",
  ADMIN: "ADMIN",
};

export const ROLE_FOR_PORTAL = {
  [PORTALS.CUSTOMER]: ROLES.CUSTOMER,
  [PORTALS.VENDOR]: ROLES.VENDOR,
  [PORTALS.ADMIN]: ROLES.ADMIN,
};

const STORAGE_PREFIX = "sfc_portal_session_";

export function getPortalSession(portal) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${portal}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.accessToken || !parsed.user) return null;
    if (parsed.portal !== portal || parsed.user.role !== ROLE_FOR_PORTAL[portal]) {
      localStorage.removeItem(`${STORAGE_PREFIX}${portal}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setPortalSession(portal, sessionData) {
  localStorage.setItem(`${STORAGE_PREFIX}${portal}`, JSON.stringify(sessionData));
}

export function clearPortalSession(portal) {
  localStorage.removeItem(`${STORAGE_PREFIX}${portal}`);
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";

export const publicApi = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

export function createPortalApiClient(portal) {
  const instance = axios.create({
    baseURL: API_BASE_URL,
    timeout: 20000,
  });

  instance.interceptors.request.use((config) => {
    const session = getPortalSession(portal);
    if (session?.accessToken) {
      config.headers.Authorization = `Bearer ${session.accessToken}`;
    }
    return config;
  });

  let refreshPromise = null;

  instance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config;
      const status = error?.response?.status;
      const code = error?.response?.data?.error?.code;

      if (status === 401 && code === "TOKEN_EXPIRED" && !original._retry) {
        original._retry = true;
        const session = getPortalSession(portal);
        if (session?.refreshToken) {
          try {
            if (!refreshPromise) {
              refreshPromise = publicApi.post("/auth/refresh", {
                refresh_token: session.refreshToken,
              });
            }
            const refreshRes = await refreshPromise;
            refreshPromise = null;
            const { tokens, user } = refreshRes.data.data;
            if (tokens.portal !== portal || user.role !== ROLE_FOR_PORTAL[portal]) {
              clearPortalSession(portal);
              return Promise.reject(error);
            }
            const updated = {
              ...session,
              accessToken: tokens.access_token,
              refreshToken: tokens.refresh_token,
              user,
              portal: tokens.portal,
            };
            setPortalSession(portal, updated);
            original.headers.Authorization = `Bearer ${tokens.access_token}`;
            return instance(original);
          } catch (refreshErr) {
            refreshPromise = null;
            clearPortalSession(portal);
            return Promise.reject(refreshErr);
          }
        }
      }

      if (status === 401 && ["TOKEN_REVOKED", "TOKEN_INVALID", "AUTH_REQUIRED"].includes(code)) {
        clearPortalSession(portal);
      }

      return Promise.reject(error);
    }
  );

  return instance;
}

export const customerApi = createPortalApiClient(PORTALS.CUSTOMER);
export const vendorApi = createPortalApiClient(PORTALS.VENDOR);
export const adminApi = createPortalApiClient(PORTALS.ADMIN);

export function getApiForPortal(portal) {
  switch (portal) {
    case PORTALS.CUSTOMER:
      return customerApi;
    case PORTALS.VENDOR:
      return vendorApi;
    case PORTALS.ADMIN:
      return adminApi;
    default:
      return publicApi;
  }
}
