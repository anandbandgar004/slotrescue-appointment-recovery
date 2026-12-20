import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi, notificationApi } from '../services/clinicApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('slotrescue_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('slotrescue_token')));
  const [unreadCount, setUnreadCount] = useState(0);

  const logout = useCallback(() => {
    localStorage.removeItem('slotrescue_token');
    setToken(null);
    setUser(null);
    setUnreadCount(0);
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    if (!localStorage.getItem('slotrescue_token')) return;
    try {
      const res = await notificationApi.myList({ page: 1, limit: 1 });
      setUnreadCount(res.data?.data?.unreadCount || 0);
    } catch {
      // Ignore transient notification fetch failures
    }
  }, []);

  const hydrateUser = useCallback(async () => {
    const stored = localStorage.getItem('slotrescue_token');
    if (!stored) {
      setLoading(false);
      return;
    }

    try {
      const res = await authApi.me();
      setUser(res.data?.data?.user || null);
      await refreshUnreadCount();
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout, refreshUnreadCount]);

  useEffect(() => {
    hydrateUser();
  }, [hydrateUser]);

  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener('slotrescue:unauthorized', onUnauthorized);
    return () => window.removeEventListener('slotrescue:unauthorized', onUnauthorized);
  }, [logout]);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    const { user: loggedUser, token: newToken } = res.data.data;
    localStorage.setItem('slotrescue_token', newToken);
    setToken(newToken);
    setUser(loggedUser);
    await refreshUnreadCount();
    return loggedUser;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const { user: newUser, token: newToken } = res.data.data;
    localStorage.setItem('slotrescue_token', newToken);
    setToken(newToken);
    setUser(newUser);
    setUnreadCount(0);
    return newUser;
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        unreadCount,
        login,
        register,
        logout,
        updateUser,
        refreshUnreadCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
};
