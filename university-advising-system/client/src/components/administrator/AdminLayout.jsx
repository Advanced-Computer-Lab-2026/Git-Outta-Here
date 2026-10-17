import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import NotificationBell from '../common/NotificationBell/NotificationBell';
import AdminSidebar from './AdminSidebar';
import './adminLayout.css';

const pageTitles = [
  ['/admin/dashboard', 'Dashboard'],
  ['/admin/students/', 'Student Details'],
  ['/admin/students', 'Students'],
  ['/admin/users', 'User Accounts'],
  ['/admin/user-accounts', 'User Accounts'],
  ['/admin/terms', 'Academic Terms'],
  ['/admin/academic-terms', 'Academic Terms'],
  ['/admin/courses/new', 'Add Course'],
  ['/admin/courses', 'Course Catalog'],
  ['/admin/offerings/new', 'Create Course Offering'],
  ['/admin/offerings/', 'Offering Details'],
  ['/admin/offerings', 'Course Offerings'],
  ['/offerings/', 'Offering Details'],
  ['/admin/import', 'Bulk Course Import'],
  ['/admin/profile', 'Account Details'],
  ['/admin/notifications', 'Notifications'],
  ['/admin/schedule/', 'Student Schedule'],
];

const parentRoutes = [
  ['/admin/courses/new', '/admin/courses'],
  ['/admin/offerings/new', '/admin/offerings'],
  ['/admin/students/', '/admin/students'],
  ['/admin/offerings/', '/admin/offerings'],
  ['/offerings/', '/admin/offerings'],
  ['/admin/schedule/', '/admin/students'],
];

function getPageTitle(pathname) {
  return pageTitles.find(([prefix]) => pathname.startsWith(prefix))?.[1] || 'Administrator';
}

function getBackRoute(pathname) {
  return parentRoutes.find(([prefix]) => pathname.startsWith(prefix))?.[1] || '/admin/dashboard';
}

export default function AdminLayout({ children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { logout } = useAuth();
  const isDashboard = pathname === '/admin/dashboard';

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="admin-app">
      <AdminSidebar />
      <div className="admin-app__workspace">
        <header className="admin-topbar">
          <div className={`admin-topbar__page${isDashboard ? ' is-dashboard' : ''}`}>
            {!isDashboard && (
              <>
                <button
                  type="button"
                  className="admin-back-button"
                  onClick={() => navigate(getBackRoute(pathname))}
                  aria-label="Back to previous section"
                >
                  <span aria-hidden="true">←</span>
                  <span>Back</span>
                </button>
                <span className="admin-topbar__divider" aria-hidden="true" />
              </>
            )}
            <h1>{getPageTitle(pathname)}</h1>
          </div>
          <div className="admin-topbar__actions">
            <NotificationBell />
            <button type="button" className="admin-logout-button" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </header>
        <main className="admin-page-content">{children}</main>
      </div>
    </div>
  );
}
