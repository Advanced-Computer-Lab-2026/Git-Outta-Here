import React, { createContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On mount: if a token exists, validate it by fetching /auth/me.
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }
    authService.getCurrentUser()
      .then((envelope) => setUser(envelope.data.user))   // FIX: unwrap envelope
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const envelope = await authService.login(email, password);
    const { token, user: loggedInUser } = envelope.data;  // FIX: unwrap envelope
    localStorage.setItem('token', token);
    setUser(loggedInUser);
    return loggedInUser;
  };

  // ─── Req 3: Logout ─────────────────────────────────────────────────────
  // Fire-and-forget the server call so logout is instant even if the
  // network is down. Then clear local state and the stored token.
  const logout = () => {
    authService.logout().catch(() => { /* swallow — client is source of truth */ });
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}