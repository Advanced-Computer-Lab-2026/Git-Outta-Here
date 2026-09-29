import React, { createContext, useState, useEffect } from 'react';
import { notificationService } from '../services/notificationService';

export const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    notificationService.getAll()
      .then(res => setNotifications(res.notifications || []))
      .catch(() => {});
  }, []);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, setNotifications }}>
      {children}
    </NotificationContext.Provider>
  );
}
