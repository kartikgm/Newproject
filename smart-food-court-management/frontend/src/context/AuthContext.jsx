import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi, getAuthToken, setAuthToken } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await authApi.getProfile();
      setUser(res.data);
    } catch {
      setAuthToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProfile();
  }, []);

  const login = async (email, password) => {
    const res = await authApi.login({ email, password });
    setAuthToken(res.data.access_token);
    setUser(res.data);
    return res.data;
  };

  const register = async (formData) => {
    const res = await authApi.register(formData);
    setAuthToken(res.data.access_token);
    setUser(res.data);
    return res.data;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore if token already expired
    } finally {
      setAuthToken(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
