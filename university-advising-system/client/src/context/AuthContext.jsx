import React, { createContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import {
  clearAuthSession,
  getAuthToken,
  getCachedAuthUser,
  setAuthSession,
} from '../services/authStorage';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore the cached profile while validating the persisted token.
  useEffect(() => {
    const token = getAuthToken();
    const cachedUser = getCachedAuthUser();
    if (cachedUser) {
      try {
        setUser(JSON.parse(cachedUser));
      } catch (error) {
        console.error('Could not restore the cached user profile:', error);
        sessionStorage.removeItem('authUser');
      }
    }

    if (!token) {
      clearAuthSession();
      setUser(null);
      setLoading(false);
      return;
    }
    authService.getCurrentUser()
      .then((envelope) => {
        const currentUser = envelope.data.user;
        sessionStorage.setItem('authUser', JSON.stringify(currentUser));
        setUser(currentUser);
      })
      .catch((error) => {
        if ([401, 403, 404].includes(error.response?.status)) {
          clearAuthSession();
          setUser(null);
          return;
        }
        console.error('Could not validate the current session:', error);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const envelope = await authService.login(email, password);
    const { token, user: loggedInUser } = envelope.data;
    setAuthSession(token, loggedInUser);
    setUser(loggedInUser);
    return loggedInUser;
  };

  // ─── Req 3: Logout ─────────────────────────────────────────────────────
  // Fire-and-forget the server call so logout is instant even if the
  // network is down. Then clear local state and the stored token.
  const logout = () => {
    authService.logout().catch(() => { /* swallow — client is source of truth */ });
    clearAuthSession();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}