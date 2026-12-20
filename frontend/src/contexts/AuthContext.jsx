import React, { createContext, useCallback, useContext, useState } from "react";
import {
  PORTALS,
  ROLE_FOR_PORTAL,
  clearPortalSession,
  getPortalSession,
  setPortalSession,
} from "../services/apiClient";
import { authService } from "../services/authService";

const AuthContext = createContext(null);

function readAllSessions() {
  return {
    [PORTALS.CUSTOMER]: getPortalSession(PORTALS.CUSTOMER),
    [PORTALS.VENDOR]: getPortalSession(PORTALS.VENDOR),
    [PORTALS.ADMIN]: getPortalSession(PORTALS.ADMIN),
  };
}

export function AuthProvider({ children }) {
  const [sessions, setSessions] = useState(() => readAllSessions());

  const persistPortalAuth = useCallback((portal, authPayload) => {
    const { user, tokens, context } = authPayload;
    if (!tokens || tokens.portal !== portal || user?.role !== ROLE_FOR_PORTAL[portal]) {
      throw new Error("Role and portal validation failed.");
    }
    const session = {
      portal,
      user,
      context: context || {},
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
    };
    setPortalSession(portal, session);
    setSessions((prev) => ({ ...prev, [portal]: session }));
    return session;
  }, []);

  const loginPortal = useCallback(
    async (portal, email, password) => {
      const data = await authService.loginPortal(portal, email, password);
      return persistPortalAuth(portal, data);
    },
    [persistPortalAuth]
  );

  const verifyPortalOtp = useCallback(
    async (portal, email, otp) => {
      const data = await authService.verifyPortalOtp(portal, email, otp);
      return persistPortalAuth(portal, data);
    },
    [persistPortalAuth]
  );

  const verifyCustomerOtp = useCallback(
    async (email, otp) => {
      const data = await authService.verifyCustomerOtp(email, otp);
      return persistPortalAuth(PORTALS.CUSTOMER, data);
    },
    [persistPortalAuth]
  );

  const updatePortalUser = useCallback((portal, updatedUser, newTokens = null) => {
    const current = getPortalSession(portal);
    if (!current) return null;
    const next = {
      ...current,
      user: updatedUser || current.user,
      accessToken: newTokens?.access_token || current.accessToken,
      refreshToken: newTokens?.refresh_token || current.refreshToken,
    };
    setPortalSession(portal, next);
    setSessions((prev) => ({ ...prev, [portal]: next }));
    return next;
  }, []);

  const registerCustomer = useCallback(
    async (payload) => {
      const data = await authService.registerCustomer(payload);
      return persistPortalAuth(PORTALS.CUSTOMER, data);
    },
    [persistPortalAuth]
  );

  const logoutPortal = useCallback(async (portal) => {
    const current = getPortalSession(portal);
    try {
      if (current?.accessToken) {
        await authService.logoutPortal(portal, current.refreshToken);
      }
    } catch {
      // Clear local session even if server token already expired
    } finally {
      clearPortalSession(portal);
      setSessions((prev) => ({ ...prev, [portal]: null }));
    }
  }, []);

  const verifyPortalSession = useCallback(async (portal) => {
    const current = getPortalSession(portal);
    if (!current) {
      setSessions((prev) => ({ ...prev, [portal]: null }));
      return null;
    }
    try {
      const data = await authService.getSession(portal);
      if (data.portal !== portal || data.user?.role !== ROLE_FOR_PORTAL[portal]) {
        clearPortalSession(portal);
        setSessions((prev) => ({ ...prev, [portal]: null }));
        return null;
      }
      const updated = {
        ...getPortalSession(portal),
        user: data.user,
        context: data.context || {},
      };
      setPortalSession(portal, updated);
      setSessions((prev) => ({ ...prev, [portal]: updated }));
      return updated;
    } catch {
      clearPortalSession(portal);
      setSessions((prev) => ({ ...prev, [portal]: null }));
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        sessions,
        loginPortal,
        verifyPortalOtp,
        verifyCustomerOtp,
        registerCustomer,
        logoutPortal,
        verifyPortalSession,
        updatePortalUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAllPortalSessions() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAllPortalSessions must be used inside AuthProvider");
  }
  return ctx.sessions;
}

export function usePortalAuth(portal) {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("usePortalAuth must be used inside AuthProvider");
  }
  const session = ctx.sessions[portal] || null;
  const isAuthenticated = Boolean(
    session &&
      session.accessToken &&
      session.portal === portal &&
      session.user?.role === ROLE_FOR_PORTAL[portal]
  );

  const { loginPortal, verifyPortalOtp, verifyCustomerOtp, registerCustomer, logoutPortal, verifyPortalSession, updatePortalUser } = ctx;
  const login = useCallback((email, password) => loginPortal(portal, email, password), [loginPortal, portal]);
  const verifyOtp = useCallback((email, otp) => verifyPortalOtp(portal, email, otp), [verifyPortalOtp, portal]);
  const updateSessionUser = useCallback((userData, tokens) => updatePortalUser(portal, userData, tokens), [updatePortalUser, portal]);
  const logout = useCallback(() => logoutPortal(portal), [logoutPortal, portal]);
  const verifySession = useCallback(() => verifyPortalSession(portal), [verifyPortalSession, portal]);

  return {
    session,
    user: isAuthenticated ? session.user : null,
    context: isAuthenticated ? session.context : {},
    isAuthenticated,
    login,
    verifyOtp,
    verifyCustomerOtp,
    registerCustomer,
    updateSessionUser,
    logout,
    verifySession,
  };
}
