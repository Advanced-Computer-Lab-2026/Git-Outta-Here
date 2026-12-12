import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../../hooks/useNotifications';
import { useAuth } from '../../../hooks/useAuth';
import { formatRelativeTime, notificationPath } from '../NotificationsView/NotificationsView';
import { playBellSound } from '../../../utils/sounds';
import notificationBellIcon from '../../../assets/icons/Notification Bell.png';

import './NotificationBell.css';
const PATHS = {
  student: '/student/notifications',
  advisor: '/advisor/notifications',
  coordinator: '/coordinator/notifications',
  administrator: '/admin/notifications',
};

const LATEST_COUNT = 1;
const TRANSIENT_DURATION_MS = 6000;
const OVERLAY_Z_INDEX = 60;





// Borderless × that sits on the same line as the overlay title.





export default function NotificationBell() {
  const { notifications, unreadCount, markAsRead, lastArrival, clearLastArrival } = useNotifications();
  const { user } = useAuth();
  const navigate = useNavigate();
  const path = PATHS[user?.role] || '/student/notifications';
  const role = String(user?.role || '').toLowerCase();

  const [open, setOpen] = useState(false);
  const [transient, setTransient] = useState(null);
  const containerRef = useRef(null);

  const closeOverlay = useCallback(() => setOpen(false), []);

  const openNotification = useCallback(
    async (notification) => {
      if (!notification?.isRead) {
        markAsRead(notification._id);
      }
      setOpen(false);
      setTransient(null);
      const route = await notificationPath(notification, role);
      if (route) navigate(route);
    },
    [markAsRead, navigate, role]
  );

  // Req. 117 — react to live socket arrivals. `lastArrival` is set ONLY by
  // NotificationContext.handleNew, so historical notifications restored by the
  // initial REST load never chime, and the first live arrival on a fresh page is
  // never swallowed. `open` is watched so an arrival that lands while the panel
  // is open surfaces through the list instead of a competing transient.
  useEffect(() => {
    if (!lastArrival) return undefined;
    playBellSound();
    if (!open) {
      setTransient(lastArrival);
    }
    clearLastArrival();
    return undefined;
  }, [lastArrival, clearLastArrival, open]);

  // Auto-dismiss the transient arrival overlay.
  useEffect(() => {
    if (!transient) return undefined;
    const timer = window.setTimeout(() => setTransient(null), TRANSIENT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [transient]);

  // Close the bell overlay on outside click or Escape.
  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const latestNotifications = notifications.slice(0, LATEST_COUNT);

  return (
    <div ref={containerRef} className="notification-bell__div-1">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="notification-bell__button-1"
      >
        <img src={notificationBellIcon} alt="" className="notification-bell__img-1"/>
        {unreadCount > 0 && (
          <span
            className="notification-bell__span-1"
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="notification-bell__div-2"
            onClick={closeOverlay}
            aria-hidden="true"
          />
          <section className="notification-bell__overlay" aria-label="Latest notifications">
            <div className="notification-bell__overlay-header">
              <h3 className="notification-bell__overlay-title">Latest notification</h3>
              <button
                type="button"
                className="notification-bell__overlay-close"
                onClick={closeOverlay}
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
                        className="notification-bell__span-2" style={{ '--background': notification.isRead ? '#ffffff' : '#f8e287' }}
                      />
                      <span className="notification-bell__span-3">
                        <span
                          className="notification-bell__span-4" style={{ '--font-weight': notification.isRead ? 500 : 650 }}
                        >
                          {notification.title}
                        </span>
                        <span className="notification-bell__span-5">{notification.message}</span>
                      </span>
                      <time className="notification-bell__overlay-time">{formatRelativeTime(notification.createdAt)}</time>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="notification-bell__p-1">
                No notifications yet.
              </p>
            )}

            <button
              type="button"
              className="notification-bell__overlay-footer"
              onMouseEnter={(event) => {
                event.currentTarget.style.background = '#faf3e5';
              }}
              onMouseLeave={(event) => {
                event.currentTarget.style.background = '#ffffff';
              }}
              onClick={() => {
                closeOverlay();
                navigate(path);
              }}
            >
              View all notifications
            </button>
          </section>
        </>
      )}

      {transient && !open && (
        <section className="notification-bell__overlay" aria-label="New notification">
          <div className="notification-bell__overlay-header">
            <h3 className="notification-bell__overlay-title">New notification</h3>
            <button
              type="button"
              className="notification-bell__overlay-close"
              onClick={() => setTransient(null)}
              aria-label="Close notification"
              title="Close"
            >
              &times;
            </button>
          </div>

          <ul className="notification-bell__overlay-list">
            <li>
              <button type="button" className="notification-bell__overlay-item" onClick={() => openNotification(transient)}>
                <span
                  aria-hidden="true"
                  className="notification-bell__span-2" style={{ '--background': transient.isRead ? '#ffffff' : '#f8e287' }}
                />
                <span className="notification-bell__span-3">
                  <span className="notification-bell__span-6">
                    {transient.title}
                  </span>
                  <span className="notification-bell__span-5">{transient.message}</span>
                </span>
                <time className="notification-bell__overlay-time">{formatRelativeTime(transient.createdAt)}</time>
              </button>
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}
