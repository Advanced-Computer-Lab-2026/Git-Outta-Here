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

const LATEST_COUNT = 5;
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
  border: '1px solid #e8e6e0',
  borderRadius: 20,
  boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
  padding: 20,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
};

const overlayHeaderStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
};

const overlayTitleStyle = {
  margin: 0,
  color: '#171717',
  fontSize: 18,
  fontWeight: 650,
};

const overlayCloseStyle = {
  minHeight: 32,
  padding: '0 10px',
  border: '1px solid #e1dfd8',
  borderRadius: 10,
  background: '#ffffff',
  color: '#393939',
  font: 'inherit',
  fontSize: 12,
  fontWeight: 600,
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
  borderRadius: 12,
  background: 'transparent',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
};

const overlayFooterStyle = {
  minHeight: 40,
  padding: '10px 14px',
  border: '1px solid #e1dfd8',
  borderRadius: 10,
  background: '#ffffff',
  color: '#393939',
  font: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
};

const transientStyle = {
  position: 'absolute',
  top: 'calc(100% + 10px)',
  right: 0,
  zIndex: OVERLAY_Z_INDEX,
  width: 320,
  maxWidth: 'calc(100vw - 40px)',
  background: '#ffffff',
  border: '1px solid #e8e6e0',
  borderRadius: 16,
  boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
  padding: 16,
  display: 'flex',
  alignItems: 'flex-start',
  gap: 12,
};

const transientCopyStyle = {
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
};

const transientTitleStyle = {
  color: '#171717',
  fontSize: 14,
  fontWeight: 650,
  lineHeight: 1.35,
};

const transientMessageStyle = {
  color: '#737373',
  fontSize: 13,
  lineHeight: 1.5,
};

const transientTimeStyle = {
  color: '#8a8983',
  fontSize: 11,
  whiteSpace: 'nowrap',
};

const overlayTimeStyle = {
  color: '#8a8983',
  fontSize: 11,
  whiteSpace: 'nowrap',
};

const transientDismissStyle = {
  alignSelf: 'flex-end',
  minHeight: 28,
  padding: '0 10px',
  border: '1px solid #e1dfd8',
  borderRadius: 10,
  background: '#ffffff',
  color: '#393939',
  font: 'inherit',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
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
  const transientTimerRef = useRef(null);

  // `open` is captured here so the arrival effect reads its current value at
  // the instant a notification lands, without `open` being in the effect's
  // dependency array. Otherwise closing the panel re-runs the effect with a
  // stale "already handled" state and the toast is lost.
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; }, [open]);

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
  // NotificationContext.handleNew, so historical notifications restored by
  // the initial REST load never chime, and the first live arrival on a fresh
  // page is never swallowed.
  useEffect(() => {
    if (!lastArrival) return;
    playBellSound();
    if (!openRef.current) {
      setTransient(lastArrival);
    }
    clearLastArrival();
  }, [lastArrival, clearLastArrival]);

  // Auto-dismiss the transient arrival overlay.
  useEffect(() => {
    if (!transient) return undefined;
    transientTimerRef.current = window.setTimeout(() => setTransient(null), TRANSIENT_DURATION_MS);
    return () => window.clearTimeout(transientTimerRef.current);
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

  // Clicking the transient toast opens the underlying notification (marks read
  // and deep-links), matching the bell overlay's behaviour.
  const handleTransientOpen = () => {
    if (!transient) return;
    const target = transient;
    setTransient(null);
    openNotification(target);
  };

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
          borderRadius: 10,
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
              top: '-4px',
              right: '-8px',
              background: '#dc2626',
              color: '#fff',
              borderRadius: '50%',
              fontSize: '0.7rem',
              padding: '2px 5px',
              fontWeight: 'bold',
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
              <h3 style={overlayTitleStyle}>Latest notifications</h3>
              <button type="button" style={overlayCloseStyle} onClick={closeOverlay}>
                Close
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
                          border: '1px solid #c9c7c0',
                          borderRadius: '50%',
                          background: notification.isRead ? '#ffffff' : '#f4e7a1',
                        }}
                      />
                      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span
                          style={{
                            color: '#292929',
                            fontSize: 14,
                            fontWeight: notification.isRead ? 500 : 650,
                            lineHeight: 1.35,
                          }}
                        >
                          {notification.title}
                        </span>
                        <span style={{ color: '#737373', fontSize: 13, lineHeight: 1.5 }}>{notification.message}</span>
                      </span>
                      <time style={overlayTimeStyle}>{formatRelativeTime(notification.createdAt)}</time>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: 0, color: '#737373', fontSize: 14, lineHeight: 1.55 }}>
                No notifications yet.
              </p>
            )}

            <button
              type="button"
              style={overlayFooterStyle}
              onMouseEnter={(event) => {
                event.currentTarget.style.background = '#f7f6f1';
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
        <div style={transientStyle} role="status" onClick={handleTransientOpen}>
          <span
            aria-hidden="true"
            style={{
              width: 10,
              height: 10,
              flex: '0 0 10px',
              marginTop: 5,
              border: '1px solid #c9c7c0',
              borderRadius: '50%',
              background: transient.isRead ? '#ffffff' : '#f4e7a1',
            }}
          />
          <div style={transientCopyStyle}>
            <span style={transientTitleStyle}>{transient.title}</span>
            <span style={transientMessageStyle}>{transient.message}</span>
          </div>
          <time style={transientTimeStyle}>{formatRelativeTime(transient.createdAt)}</time>
          <button
            type="button"
            style={transientDismissStyle}
            onClick={(event) => {
              event.stopPropagation();
              handleTransientOpen();
            }}
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}