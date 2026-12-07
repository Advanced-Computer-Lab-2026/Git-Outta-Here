import React, { useCallback, useEffect, useRef, useState } from 'react';
import { chefNotificationService } from '../../services/chefApi';
import notificationBellIcon from '../../assets/icons/Notification Bell.png';
import '../../styles/NotificationBell.css';

const POLL_MS = 30000;
const LATEST_COUNT = 1;

const formatRelativeTime = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
};

const getNotificationRoute = (notification) => {
  if (!notification) return null;
  if (notification.type === 'FOOD_ORDER') {
    const event = notification.metadata?.event;
    if (event === 'CANCELLED' && notification.relatedEntity?.id) {
      return `/orders/history/${notification.relatedEntity.id}`;
    }
    return '/orders';
  }
  return '/notifications';
};

export default function ChefNotificationBell({ onNavigate }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const fetchAll = useCallback(async () => {
    try {
      const res = await chefNotificationService.list({ limit: 50 });
      const body = res?.data?.data ?? res?.data ?? {};
      const list = Array.isArray(body)
        ? body
        : Array.isArray(body?.notifications)
        ? body.notifications
        : [];
      const count =
        typeof body?.unreadCount === 'number'
          ? body.unreadCount
          : list.filter((n) => !n.isRead).length;
      setNotifications(list);
      setUnreadCount(count);
    } catch {
      // silent — bell is a convenience
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const timer = setInterval(fetchAll, POLL_MS);
    return () => clearInterval(timer);
  }, [fetchAll]);

  useEffect(() => {
    if (!open) return undefined;
    const handleDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const openNotification = async (notification) => {
    if (!notification.isRead) {
      try {
        await chefNotificationService.markRead(notification._id);
        setNotifications((prev) =>
          prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    const route = getNotificationRoute(notification);
    if (route && typeof onNavigate === 'function') {
      onNavigate(route);
      setOpen(false);
    }
  };

  const latestNotifications = notifications.slice(0, LATEST_COUNT);

  return (
    <div ref={containerRef} className="notification-bell__div-1">
      <button
        type="button"
        onClick={() => { setOpen((v) => !v); if (!open) fetchAll(); }}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="notification-bell__button-1"
      >
        <img src={notificationBellIcon} alt="" className="notification-bell__img-1" />
        {unreadCount > 0 && (
          <span className="notification-bell__span-1">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="notification-bell__div-2"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <section className="notification-bell__overlay" aria-label="Latest notifications">
            <div className="notification-bell__overlay-header">
              <h3 className="notification-bell__overlay-title">Latest notification</h3>
              <button
                type="button"
                className="notification-bell__overlay-close"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                title="Close"
              >
                &times;
              </button>
            </div>

            {latestNotifications.length > 0 ? (
              <ul className="notification-bell__overlay-list">
                {latestNotifications.map((notification) => (
                  <li key={notification._id}>
                    <button
                      type="button"
                      className="notification-bell__overlay-item"
                      onClick={() => openNotification(notification)}
                    >
                      <span
                        aria-hidden="true"
                        className="notification-bell__span-2"
                        style={{ '--background': notification.isRead ? '#ffffff' : '#f8e287' }}
                      />
                      <span className="notification-bell__span-3">
                        <span
                          className="notification-bell__span-4"
                          style={{ '--font-weight': notification.isRead ? 500 : 650 }}
                        >
                          {notification.title}
                        </span>
                        <span className="notification-bell__span-5">
                          {notification.message}
                        </span>
                      </span>
                      <time className="notification-bell__overlay-time">
                        {formatRelativeTime(notification.createdAt)}
                      </time>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="notification-bell__p-1">No notifications yet.</p>
            )}

            <button
              type="button"
              className="notification-bell__overlay-footer"
              onClick={() => {
                setOpen(false);
                if (typeof onNavigate === 'function') onNavigate('/notifications');
              }}
            >
              View all notifications
            </button>
          </section>
        </>
      )}
    </div>
  );
}