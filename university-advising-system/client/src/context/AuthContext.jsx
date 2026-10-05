import React, { createContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }
    authService.getCurrentUser()
      .then((envelope) => setUser(envelope.data.user))
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const envelope = await authService.login(email, password);
    const { token, user: loggedInUser } = envelope.data;
    localStorage.setItem('token', token);
    setUser(loggedInUser);
    return loggedInUser;
  };

  const logout = () => {
    authService.logout().catch(() => {});
    localStorage.removeItem('token');
    setUser(null);
  };

  // ─── Req 2: Password reset ─────────────────────────────────────────────
  const forgotPassword = async (email) => {
    return authService.forgotPassword(email);   // returns envelope
  };

  const resetPassword = async (email, token, newPassword) => {
    return authService.resetPassword(email, token, newPassword); // returns envelope
  };

  return (
    <AuthContext.Provider
      value={{ user, login, logout, forgotPassword, resetPassword, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
}