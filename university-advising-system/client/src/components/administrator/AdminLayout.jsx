import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import NotificationBell from '../common/NotificationBell/NotificationBell';
import AdminSidebar from './AdminSidebar';
import './ui/adminUI.css';
import './adminLayout.css';

const parentRoutes = [
  ['/admin/courses/new', '/admin/courses'],
  ['/admin/courses/', '/admin/courses'],
  ['/admin/offerings/new', '/admin/offerings'],
  ['/admin/terms/', '/admin/terms'],
  ['/admin/students/', '/admin/students'],
  ['/admin/offerings/', '/admin/offerings'],
  ['/offerings/', '/admin/offerings'],
  ['/admin/schedule/', '/admin/students'],
];

function getBackRoute(pathname, search = '') {
  // Extra hours financial record details -> back to the financial records list.
  if (pathname === '/admin/extra-hours-financials' && search.includes('record=')) return '/admin/extra-hours-financials';
  if (/^\/admin\/activity\/[^/]+$/.test(pathname)) return '/admin/activity';
  const offeringEditMatch = pathname.match(/^\/admin\/offerings\/([^/]+)\/edit$/);
  if (offeringEditMatch) return `/admin/offerings/${offeringEditMatch[1]}`;
  return parentRoutes.find(([prefix]) => pathname.startsWith(prefix))?.[1] || '/admin/dashboard';
}

export default function AdminLayout({ children }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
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
                  onClick={() => navigate(getBackRoute(pathname, search))}
                  aria-label="Back to previous section"
                >
                  <span aria-hidden="true">←</span>
                  <span>Back</span>
                </button>
                <span className="admin-topbar__divider" aria-hidden="true" />
              </>
            )}
            <h1>{isDashboard ? 'Dashboard' : pathname === '/admin/profile' ? 'My Profile' : pathname === '/admin/students' ? 'Students' : pathname === '/admin/users' ? 'Users' : pathname === '/admin/notifications' ? 'Notifications' : pathname === '/admin/terms' ? 'Academic Terms' : pathname === '/admin/terms/new' ? 'Create Term' : /^\/admin\/terms\/[^/]+\/edit$/.test(pathname) ? 'Edit Term' : pathname === '/admin/courses' ? 'Course Catalog' : pathname === '/admin/courses/new' ? 'Create Course' : /^\/admin\/courses\/[^/]+\/edit$/.test(pathname) ? 'Edit Course' : pathname.startsWith('/admin/students/') && pathname.endsWith('/history') ? 'Scheduling History' : pathname.startsWith('/admin/students/') ? 'Student Details' : 'Administrator Portal'}</h1>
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
                {displayName.trim().split(/\s+/).filter(Boolean).map((part, index, all) => (index === 0 || index === all.length - 1 ? part.charAt(0) : '')).join('').toUpperCase()}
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
