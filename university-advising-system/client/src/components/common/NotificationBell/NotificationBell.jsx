import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../../hooks/useNotifications';
import { useAuth } from '../../../hooks/useAuth';
import { formatRelativeTime, ROUTES_BY_ROLE } from '../NotificationsView/NotificationsView';
import notificationBellIcon from '../../../assets/icons/Notification Bell.png';

const PATHS = {
  student: '/student/notifications',
  advisor: '/advisor/notifications',
  coordinator: '/coordinator/notifications',
  administrator: '/admin/notifications',
};

const LATEST_COUNT = 1;
const TRANSIENT_DURATION_MS = 6000;
const OVERLAY_Z_INDEX = 60;

let audioContext = null;

function getAudioContext() {
  if (!audioContext) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioContext = new Ctx();
  }
  return audioContext;
}

// Prime the AudioContext on the first real user gesture. Chrome/Safari start
// the context in 'suspended' on a fresh page with no prior gesture, which
// means every scheduled oscillator never actually plays. Awaiting `resume()`
// after the user has touched the page guarantees the chime is audible.
if (typeof document !== 'undefined') {
  const unlock = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (ctx.state === 'running') {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    }
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
}

/**
 * Best-effort two-tone bell chime played when a live notification arrives.
 * The Web Audio context is created lazily and reused; audio failures never
 * break the notification flow.
 */
async function playBellSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') await ctx.resume();
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime;
    [880, 660, 880].forEach((frequency, index) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const startAt = now + index * 0.12;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.22, startAt + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.9);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.95);
    });
  } catch {
    // Audio is a progressive enhancement; failures are intentionally silent.
  }
}

const overlayStyle = {
  position: 'absolute',
  top: 'calc(100% + 10px)',
  right: 0,
  zIndex: OVERLAY_Z_INDEX,
  width: 360,
  maxWidth: 'calc(100vw - 40px)',
  background: '#ffffff',
  border: '1px solid #cdc6b4',
  borderRadius: 8,
  boxShadow: 'none',
  padding: 20,
  fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
};

const overlayHeaderStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  // Keep the × optically on the title's center line.
  lineHeight: 1.2,
};

const overlayTitleStyle = {
  margin: 0,
  color: '#1e1b13',
  fontSize: 18,
  fontWeight: 650,
};

// Borderless × that sits on the same line as the overlay title.
const overlayCloseStyle = {
  width: 24,
  height: 24,
  flex: '0 0 24px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  border: 'none',
  background: 'transparent',
  color: '#7c7767',
  font: 'inherit',
  fontSize: 22,
  fontWeight: 400,
  lineHeight: 1,
  cursor: 'pointer',
};

const overlayListStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  margin: 0,
  padding: 0,
  listStyle: 'none',
};

const overlayItemStyle = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 12,
  width: '100%',
  padding: '12px',
  border: '1px solid transparent',
  borderRadius: 8,
  background: 'transparent',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
};

const overlayFooterStyle = {
  minHeight: 40,
  padding: '10px 14px',
  border: '1px solid #cdc6b4',
  borderRadius: 6,
  background: '#ffffff',
  color: '#1e1b13',
  font: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
};

const overlayTimeStyle = {
  color: '#7c7767',
  fontSize: 11,
  whiteSpace: 'nowrap',
};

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
    (notification) => {
      if (!notification?.isRead) {
        markAsRead(notification._id);
      }
      const route = ROUTES_BY_ROLE[role]?.[notification.type];
      if (route) navigate(route);
      setOpen(false);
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
    <div ref={containerRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 40,
          height: 40,
          borderRadius: 6,
          border: 'none',
          background: 'transparent',
          padding: 0,
          cursor: 'pointer',
          color: 'inherit',
        }}
      >
        <img src={notificationBellIcon} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '4px',
              right: '3px',
              minWidth: 16,
              height: 16,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'border-box',
              background: '#ba1a1a',
              color: '#fff',
              borderRadius: '50%',
              fontSize: 11,
              padding: '2px 5px',
              fontWeight: 650,
              fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            }}
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'transparent' }}
            onClick={closeOverlay}
            aria-hidden="true"
          />
          <section style={overlayStyle} aria-label="Latest notifications">
            <div style={overlayHeaderStyle}>
              <h3 style={overlayTitleStyle}>Latest notification</h3>
              <button
                type="button"
                style={overlayCloseStyle}
                onClick={closeOverlay}
                aria-label="Close notifications"
                title="Close"
              >
                &times;
              </button>
            </div>

            {latestNotifications.length > 0 ? (
              <ul style={overlayListStyle}>
                {latestNotifications.map((notification) => (
                  <li key={notification._id}>
                    <button
                      type="button"
                      style={overlayItemStyle}
                      onClick={() => openNotification(notification)}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 10,
                          height: 10,
                          flex: '0 0 10px',
                          marginTop: 5,
                          border: '1px solid #cdc6b4',
                          borderRadius: '50%',
                          background: notification.isRead ? '#ffffff' : '#f8e287',
                        }}
                      />
                      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span
                          style={{
                            color: '#1e1b13',
                            fontSize: 14,
                            fontWeight: notification.isRead ? 500 : 650,
                            lineHeight: 1.35,
                          }}
                        >
                          {notification.title}
                        </span>
                        <span style={{ color: '#7c7767', fontSize: 13, lineHeight: 1.5 }}>{notification.message}</span>
                      </span>
                      <time style={overlayTimeStyle}>{formatRelativeTime(notification.createdAt)}</time>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: 0, color: '#7c7767', fontSize: 14, lineHeight: 1.55 }}>
                No notifications yet.
              </p>
            )}

            <button
              type="button"
              style={overlayFooterStyle}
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
        <section style={overlayStyle} aria-label="New notification">
          <div style={overlayHeaderStyle}>
            <h3 style={overlayTitleStyle}>New notification</h3>
            <button
              type="button"
              style={overlayCloseStyle}
              onClick={() => setTransient(null)}
              aria-label="Close notification"
              title="Close"
            >
              &times;
            </button>
          </div>

          <ul style={overlayListStyle}>
            <li>
              <button type="button" style={overlayItemStyle} onClick={() => setTransient(null)}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 10,
                    height: 10,
                    flex: '0 0 10px',
                    marginTop: 5,
                    border: '1px solid #cdc6b4',
                    borderRadius: '50%',
                    background: transient.isRead ? '#ffffff' : '#f8e287',
                  }}
                />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ color: '#1e1b13', fontSize: 14, fontWeight: 650, lineHeight: 1.35 }}>
                    {transient.title}
                  </span>
                  <span style={{ color: '#7c7767', fontSize: 13, lineHeight: 1.5 }}>{transient.message}</span>
                </span>
                <time style={overlayTimeStyle}>{formatRelativeTime(transient.createdAt)}</time>
              </button>
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}
