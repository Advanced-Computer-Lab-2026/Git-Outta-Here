import React from 'react';
import { useNotifications } from '../../../hooks/useNotifications';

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

  return (
    <div style={{ padding: '2rem', maxWidth: '800px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h2 style={{ color: '#1e3a8a', margin: 0 }}>Notifications</h2>
        {unreadCount > 0 && (
          <button
            onClick={markAllAsRead}
            style={{ padding: '0.5rem 1rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
          >
            Mark all as read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div style={{ padding: '2rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', textAlign: 'center', color: '#64748b' }}>
          No notifications yet.
        </div>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {notifications.map((n) => (
            <li
              key={n._id}
              onClick={() => !n.isRead && markAsRead(n._id)}
              style={{
                padding: '1rem',
                background: n.isRead ? '#fff' : '#eff6ff',
                border: `1px solid ${n.isRead ? '#e2e8f0' : '#bfdbfe'}`,
                borderRadius: '8px',
                cursor: n.isRead ? 'default' : 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                gap: '1rem',
              }}
            >
              <div>
                <div style={{ fontWeight: n.isRead ? 500 : 700, color: '#0f172a' }}>{n.title}</div>
                <div style={{ color: '#475569', marginTop: '0.25rem', fontSize: '0.9rem' }}>{n.message}</div>
              </div>
              <div style={{ color: '#94a3b8', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                {formatRelativeTime(n.createdAt)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}