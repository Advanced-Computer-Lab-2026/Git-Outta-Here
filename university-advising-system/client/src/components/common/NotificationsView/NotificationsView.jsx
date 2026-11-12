import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../../hooks/useNotifications';
import { useAuth } from '../../../hooks/useAuth';
import './notificationsView.css';

function formatRelativeTime(dateStr) {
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
}

// Req. 117 — notification types map to the page where the student can act on them.
const STUDENT_ROUTES = {
  SWAP_REQUEST: '/student/requests',
  SLOT_CHANGE: '/student/requests',
  SCHEDULE: '/student/schedule',
  EXTRA_HOURS: '/student/extra-hours',
  PAYMENT: '/student/finances',
  DEFERRED_CHARGE: '/student/finances',
  REFUND: '/student/finances',
  GRADUATION_PLAN: '/student/graduation',
  EXIT_EXAM: '/student/graduation',
  PROBATION_WARNING: '/student/profile',
};

const TYPE_LABELS = {
  SWAP_REQUEST: 'Schedule swap',
  SLOT_CHANGE: 'Slot change',
  SCHEDULE: 'Schedule',
  EXTRA_HOURS: 'Extra hours',
  PAYMENT: 'Payment',
  DEFERRED_CHARGE: 'Deferred charge',
  REFUND: 'Refund',
  GRADUATION_PLAN: 'Graduation plan',
  EXIT_EXAM: 'Exit exam',
  PROBATION_WARNING: 'Academic probation',
};

const humanizeType = (type) =>
  TYPE_LABELS[type]
  || String(type || 'Update')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

export default function NotificationsPage() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');

  const role = String(user?.role || '').toLowerCase();
  const isAdministrator = role === 'administrator';

  // Only offer filters for types that actually occur, so no chip is ever empty.
  const presentTypes = useMemo(
    () => [...new Set(notifications.map((notification) => notification.type).filter(Boolean))].sort(),
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'unread') return notifications.filter((notification) => !notification.isRead);
    return notifications.filter((notification) => notification.type === filter);
  }, [filter, notifications]);

  const openNotification = (notification) => {
    if (!notification.isRead) markAsRead(notification._id);

    if (role !== 'student') return;
    const path = STUDENT_ROUTES[notification.type];
    if (path) navigate(path);
  };

  return (
    <section className="notifications-page">
      <header className="notifications-page__heading">
        <div>
          <p className="notifications-page__eyebrow">Updates</p>
          <h2>Notifications</h2>
          {!isAdministrator && (
            <p className="notifications-page__description">
              Stay up to date with the latest activity and announcements.
            </p>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            className="notifications-page__mark-all"
            onClick={markAllAsRead}
          >
            Mark all as read
          </button>
        )}
      </header>

      <div className="notifications-page__summary" aria-live="polite">
        {!isAdministrator && (
          <span>{notifications.length} {notifications.length === 1 ? 'notification' : 'notifications'}</span>
        )}
        <span className="notifications-page__unread-count">
          {unreadCount} unread
        </span>
      </div>

      {notifications.length > 0 && (
        <div className="notifications-page__filters" role="group" aria-label="Filter notifications">
          {['all', 'unread', ...presentTypes].map((value) => {
            const label = value === 'all'
              ? 'All'
              : value === 'unread'
                ? 'Unread'
                : humanizeType(value);
            return (
              <button
                key={value}
                type="button"
                className={`notifications-page__filter${filter === value ? ' is-active' : ''}`}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {visibleNotifications.length === 0 ? (
        <div className="notifications-page__empty">
          <span className="notifications-page__empty-icon" aria-hidden="true">✓</span>
          <h3>You’re all caught up</h3>
          <p>New notifications will appear here.</p>
        </div>
      ) : (
        <ul className="notifications-page__list">
          {visibleNotifications.map((notification) => (
            <li key={notification._id}>
              <button
                type="button"
                className={`notifications-page__item${notification.isRead ? '' : ' is-unread'}`}
                onClick={() => openNotification(notification)}
                aria-label={`${notification.isRead ? 'Read' : 'Unread'} notification: ${notification.title}`}
              >
                <span className="notifications-page__status" aria-hidden="true" />
                <span className="notifications-page__copy">
                  <span className="notifications-page__title">{notification.title}</span>
                  <span className="notifications-page__message">{notification.message}</span>
                </span>
                <span className="notifications-page__meta">
                  <span className="notifications-page__type">{humanizeType(notification.type)}</span>
                  <time dateTime={notification.createdAt || undefined}>
                    {formatRelativeTime(notification.createdAt)}
                  </time>
                  {!notification.isRead && (
                    <span className="notifications-page__new">New</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
