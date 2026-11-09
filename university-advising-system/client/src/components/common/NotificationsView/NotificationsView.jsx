import React from 'react';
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

export default function NotificationsPage() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const { user } = useAuth();
  const isAdministrator = user?.role === 'administrator';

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

      {notifications.length === 0 ? (
        <div className="notifications-page__empty">
          <span className="notifications-page__empty-icon" aria-hidden="true">✓</span>
          <h3>You’re all caught up</h3>
          <p>New notifications will appear here.</p>
        </div>
      ) : (
        <ul className="notifications-page__list">
          {notifications.map((notification) => (
            <li key={notification._id}>
              <button
                type="button"
                className={`notifications-page__item${notification.isRead ? '' : ' is-unread'}`}
                onClick={() => {
                  if (!notification.isRead) markAsRead(notification._id);
                }}
                aria-label={`${notification.isRead ? 'Read' : 'Unread'} notification: ${notification.title}`}
              >
                <span className="notifications-page__status" aria-hidden="true" />
                <span className="notifications-page__copy">
                  <span className="notifications-page__title">{notification.title}</span>
                  <span className="notifications-page__message">{notification.message}</span>
                </span>
                <span className="notifications-page__meta">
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
