import React, { createContext, useState, useEffect } from 'react';
import { notificationService } from '../services/notificationService';
import { useAuth } from '../hooks/useAuth';

export const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    notificationService
      .getAll()
      .then((res) => {
        // The API response format is: { success: true, data: { notifications: [...] }, message: "..." }
        // The service wrapper already returns 'res.data' from axios, so 'res' here is the server's body.
        const list = res.data?.notifications || res.notifications || [];
        setNotifications(list);
      })
      .catch((err) => {
        console.error('Failed to fetch notifications:', err);
      });
  }, [user]);

  const reset = () => setNotifications([]);

  // ─── Req 5: mutators with optimistic updates ──────────────────────────
  const markAsRead = async (id) => {
    const previous = notifications;
    setNotifications(prev =>
      prev.map(n => (n._id === id ? { ...n, isRead: true } : n))
    );
    try {
      await notificationService.markAsRead(id);
    } catch {
      setNotifications(previous);   // roll back on failure
    }
  };

  const markAllAsRead = async () => {
    const previous = notifications;
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    try {
      await notificationService.markAllAsRead();
    } catch {
      setNotifications(previous);
    }
  };

  const unreadCount = notifications.filter(n => !n.isRead).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        setNotifications,
        reset,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
