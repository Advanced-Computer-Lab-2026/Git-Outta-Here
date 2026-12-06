import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { chefNotificationService } from '../services/chefApi';
import '../styles/notificationsView.css';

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
  return null;
};

const TYPE_LABELS = {
  FOOD_ORDER: 'Food order',
};

const humanizeType = (type) =>
  TYPE_LABELS[type]
  || String(type || 'Update')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

export default function ChefNotificationsPage({ onNavigate }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await chefNotificationService.list({ limit: 100 });
      const body = res?.data?.data ?? res?.data ?? {};
      const list = Array.isArray(body)
        ? body
        : Array.isArray(body?.notifications)
        ? body.notifications
        : [];
      setNotifications(list);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const presentTypes = useMemo(
    () => [...new Set(notifications.map((n) => n.type).filter(Boolean))].sort(),
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'unread') return notifications.filter((n) => !n.isRead);
    return notifications.filter((n) => n.type === filter);
  }, [filter, notifications]);

  const markOne = async (notification) => {
    if (notification.isRead) return;
    try {
      await chefNotificationService.markRead(notification._id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n))
      );
    } catch {
      // ignore
    }
  };

  const openNotification = async (notification) => {
    await markOne(notification);
    const route = getNotificationRoute(notification);
    if (route && typeof onNavigate === 'function') onNavigate(route);
  };

  const markAllAsRead = async () => {
    try {
      await chefNotificationService.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  return (
    <section className="notifications-page">
      {error && (
        <div className="app-message app-message--error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="app-message__close"
            aria-label="Dismiss"
            onClick={() => setError('')}
          >
            ×
          </button>
        </div>
      )}

      {(notifications.length > 0 || unreadCount > 0) && (
        <div className="notifications-page__toolbar">
          {notifications.length > 0 && (
            <div className="notifications-page__filters" role="group" aria-label="Filter notifications">
              {['all', 'unread', ...presentTypes].map((value) => {
                const label =
                  value === 'all'
                    ? 'All'
                    : value === 'unread'
                    ? 'Unread'
                    : humanizeType(value);
                return (
                  <button
                    key={value}
                    type="button"
                    className={`chip${filter === value ? ' is-active' : ''}`}
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          {unreadCount > 0 && (
            <button
              type="button"
              className="btn btn--primary notifications-page__mark-all"
              onClick={markAllAsRead}
            >
              Mark all as read
            </button>
          )}
        </div>
      )}

      {loading && notifications.length === 0 ? (
        <div className="notifications-page__empty">
          <p>Loading notifications…</p>
        </div>
      ) : visibleNotifications.length === 0 ? (
        <div className="notifications-page__empty">
          <span className="notifications-page__empty-icon" aria-hidden="true">✓</span>
          <h3>You’re all caught up</h3>
          <p>New notifications will appear here.</p>
        </div>
      ) : (
        <ul className="notifications-page__list">
          {visibleNotifications.map((notification) => (
            <li key={notification._id}>
              <div
                className={`notifications-page__item${notification.isRead ? '' : ' is-unread'}`}
                onClick={() => openNotification(notification)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openNotification(notification);
                  }
                }}
              >
                <span className="notifications-page__status" aria-hidden="true" />
                <span className="notifications-page__copy">
                  <span className="notifications-page__title-row">
                    <span className="notifications-page__title">{notification.title}</span>
                    <time
                      className="notifications-page__time"
                      dateTime={notification.createdAt || undefined}
                    >
                      {formatRelativeTime(notification.createdAt)}
                    </time>
                    {!notification.isRead && (
                      <button
                        type="button"
                        className="notifications-page__mark-read"
                        aria-label="Mark as read"
                        title="Mark as read"
                        onClick={(event) => {
                          event.stopPropagation();
                          markOne(notification);
                        }}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </button>
                    )}
                  </span>
                  <span className="notifications-page__message">{notification.message}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}