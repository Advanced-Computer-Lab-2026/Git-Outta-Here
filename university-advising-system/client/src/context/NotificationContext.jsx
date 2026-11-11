import React, { createContext, useState, useEffect } from 'react';
import { notificationService } from '../services/notificationService';
import { connectRealtime, disconnectRealtime } from '../services/realtime';
import { useAuth } from '../hooks/useAuth';

export const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      disconnectRealtime();
      return undefined;
    }

    let cancelled = false;

    const load = () => {
      notificationService
        .getAll()
        .then((res) => {
          if (cancelled) return;
          // API shape: { success, data: { notifications, unreadCount }, message }
          const list = res.data?.notifications || res.notifications || [];
          setNotifications(list);
        })
        .catch((err) => {
          console.error('Failed to fetch notifications:', err);
        });
    };

    // Initial load covers anything created while the socket was down.
    load();

    // Req. 117 — live delivery. The socket is a mirror; REST stays authoritative.
    const socket = connectRealtime();

    const handleNew = (notification) => {
      if (!notification?._id) return;
      setNotifications((prev) => (
        prev.some((item) => item._id === notification._id)
          ? prev
          : [notification, ...prev]
      ));
    };

    // Re-sync after a reconnect so no notification is missed while offline.
    const handleConnect = () => load();

    if (socket) {
      socket.on('notification:new', handleNew);
      socket.on('connect', handleConnect);
    }

    return () => {
      cancelled = true;
      if (socket) {
        socket.off('notification:new', handleNew);
        socket.off('connect', handleConnect);
      }
    };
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
