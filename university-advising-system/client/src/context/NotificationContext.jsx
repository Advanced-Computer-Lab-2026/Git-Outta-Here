import React, { createContext, useState, useEffect } from 'react';
import { notificationService } from '../services/notificationService';
import { useAuth } from '../hooks/useAuth';

export const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);
  const { user } = useAuth();   // ← observe auth state so we can reset on logout

  useEffect(() => {
    // Re-fetch when the user changes (login) — but only if authenticated.
    if (!user) {
      setNotifications([]);     // ← reset on logout
      return;
    }
    notificationService.getAll()
      .then(res => setNotifications(res.notifications || []))
      .catch(() => {});
  }, [user]);

  const reset = () => setNotifications([]);
  const unreadCount = notifications.filter(n => !n.isRead).length;

  return (
    <NotificationContext.Provider
      value={{ notifications, unreadCount, setNotifications, reset }}
    >
      {children}
    </NotificationContext.Provider>
  );
}