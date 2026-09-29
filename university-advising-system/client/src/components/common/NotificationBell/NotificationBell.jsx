import React from 'react';
import { useNotifications } from '../../../hooks/useNotifications';

export default function NotificationBell() {
  const { unreadCount } = useNotifications();
  return (
    <div style={{ position: 'relative', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
      <span style={{ fontSize: '1.25rem' }}>🔔</span>
      {unreadCount > 0 && (
        <span style={{
          position: 'absolute',
          top: '-4px',
          right: '-8px',
          background: '#dc2626',
          color: '#fff',
          borderRadius: '50%',
          fontSize: '0.7rem',
          padding: '2px 5px',
          fontWeight: 'bold'
        }}>
          {unreadCount}
        </span>
      )}
    </div>
  );
}
