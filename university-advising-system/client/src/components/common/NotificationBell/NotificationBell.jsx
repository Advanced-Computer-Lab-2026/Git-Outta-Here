import React from 'react';
import { Link } from 'react-router-dom';
import { useNotifications } from '../../../hooks/useNotifications';
import { useAuth } from '../../../hooks/useAuth';
import notificationBellIcon from '../../../assets/icons/Notification Bell.png';

const PATHS = {
  student:       '/student/notifications',
  advisor:       '/advisor/notifications',
  coordinator:   '/coordinator/notifications',
  administrator: '/admin/notifications',
};

export default function NotificationBell() {
  const { unreadCount } = useNotifications();
  const { user } = useAuth();

  // Default to the student route only as a fallback — realistically
  // the bell is only rendered when a user is authenticated.
  const path = PATHS[user?.role] || '/student/notifications';

  return (
    <Link
      to={path}
      aria-label={`Notifications (${unreadCount} unread)`}
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 40,
        height: 40,
        borderRadius: 10,
        textDecoration: 'none',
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
    </Link>
  );
}