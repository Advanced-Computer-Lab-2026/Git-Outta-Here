import React, { createContext, useCallback, useState, useEffect } from 'react';
import { notificationService } from '../services/notificationService';
import { connectRealtime, disconnectRealtime } from '../services/realtime';
import { useAuth } from '../hooks/useAuth';

export const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);
  // Only set by the live socket handler. Historical notifications restored by
  // the initial REST load never touch it, so the bell can chime on live
  // arrivals without having to diff the list.
  const [lastArrival, setLastArrival] = useState(null);
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setLastArrival(null);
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
          // Merge, do not clobber: a live socket notification that arrived
          // while this request was in flight must not be dropped.
          setNotifications((prev) => {
            const byId = new Map(prev.map((item) => [item._id, item]));
            for (const item of list) {
              if (!byId.has(item._id)) byId.set(item._id, item);
            }
            return [...byId.values()].sort(
              (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
            );
          });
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
      // Fires the bell chime + transient toast. Must be set ONLY here so the
      // first live notification on a fresh page is never swallowed.
      setLastArrival(notification);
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

  const reset = useCallback(() => {
    setNotifications([]);
    setLastArrival(null);
  }, []);

  const clearLastArrival = useCallback(() => setLastArrival(null), []);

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
        lastArrival,
        clearLastArrival,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}