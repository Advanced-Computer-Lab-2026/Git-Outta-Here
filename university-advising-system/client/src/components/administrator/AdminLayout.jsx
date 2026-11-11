import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import NotificationBell from '../common/NotificationBell/NotificationBell';
import AdminSidebar from './AdminSidebar';
import './ui/adminUI.css';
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
  ['/admin/courses/', 'Course Catalog'],
  ['/admin/courses', 'Course Catalog'],
  ['/admin/offerings/new', 'Create Course Offering'],
  ['/admin/offerings/', 'Offering Details'],
  ['/admin/offerings', 'Course Offerings'],
  ['/offerings/', 'Offering Details'],
  ['/admin/import', 'Bulk Course Import'],
  ['/admin/profile', 'Account Details'],
  ['/admin/notifications', 'Administrator Portal'],
  ['/admin/schedule/', 'Student Schedule'],
];

const parentRoutes = [
  ['/admin/courses/new', '/admin/courses'],
  ['/admin/courses/', '/admin/courses'],
  ['/admin/offerings/new', '/admin/offerings'],
  ['/admin/students/', '/admin/students'],
  ['/admin/offerings/', '/admin/offerings'],
  ['/offerings/', '/admin/offerings'],
  ['/admin/schedule/', '/admin/students'],
];

function getPageTitle(pathname) {
  if (/\/admin\/courses\/[^/]+\/edit$/.test(pathname)) return 'Edit Course';
  if (/\/admin\/offerings\/[^/]+\/edit$/.test(pathname)) return 'Edit Course Offering';
  return pageTitles.find(([prefix]) => pathname.startsWith(prefix))?.[1] || 'Administrator';
}

function getBackRoute(pathname) {
  const offeringEditMatch = pathname.match(/^\/admin\/offerings\/([^/]+)\/edit$/);
  if (offeringEditMatch) return `/admin/offerings/${offeringEditMatch[1]}`;
  return parentRoutes.find(([prefix]) => pathname.startsWith(prefix))?.[1] || '/admin/dashboard';
}

export default function AdminLayout({ children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { logout, user } = useAuth();
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const isDashboard = pathname === '/admin/dashboard';
  const displayName = user?.name || user?.fullName || user?.email || 'Administrator';

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    if (!showLogoutConfirmation) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowLogoutConfirmation(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showLogoutConfirmation]);

  useEffect(() => {
    if (!isProfileMenuOpen) return undefined;
    const handleClickOutside = (event) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setIsProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProfileMenuOpen]);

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
            <div className="admin-profile-menu" ref={profileMenuRef}>
              <button
                type="button"
                className="admin-profile-menu__trigger"
                aria-label={`Open account menu for ${displayName}`}
                aria-expanded={isProfileMenuOpen}
                onClick={() => setIsProfileMenuOpen((open) => !open)}
              >
                {displayName.trim().charAt(0).toUpperCase()}
              </button>
              {isProfileMenuOpen && (
                <div className="admin-profile-menu__card">
                  <div className="admin-profile-menu__identity">
                    <strong>{displayName}</strong>
                    <span>Administrator</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      navigate('/admin/profile');
                    }}
                  >
                    Account Details
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      setShowLogoutConfirmation(true);
                    }}
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="admin-page-content">{children}</main>
      </div>
      {showLogoutConfirmation && (
        <div
          className="admin-logout-confirm-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowLogoutConfirmation(false);
          }}
        >
          <section
            className="admin-logout-confirm-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="admin-logout-title"
            aria-describedby="admin-logout-description"
          >
            <div className="admin-logout-confirm-icon" aria-hidden="true">!</div>
            <p className="admin-logout-confirm-eyebrow">Administrator Account</p>
            <h2 id="admin-logout-title">Log out?</h2>
            <p id="admin-logout-description">Are you sure you want to log out of your account?</p>
            <div className="admin-logout-confirm-actions">
              <button
                type="button"
                className="admin-logout-confirm-cancel"
                onClick={() => setShowLogoutConfirmation(false)}
              >
                Cancel
              </button>
              <button type="button" className="admin-logout-confirm-submit" onClick={handleLogout}>
                Log out
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
