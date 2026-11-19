import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { formatSidebarName } from '../../utils/formatUtils';
import NotificationBell from '../common/NotificationBell/NotificationBell';
import gucLogo from '../../assets/images/guc.png';
import '../administrator/ui/adminUI.css';
import './studentLayout.css';

const normalNavigationGroups = [
  {
    key: 'overview',
    label: 'Overview',
    items: [
      { to: '/student/dashboard', label: 'Dashboard' },
      { to: '/student/calendar', label: 'Calendar Sync' },
    ],
  },
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/student/schedule', label: 'Weekly Schedule' },
      { to: '/student/registered-courses', label: 'Registered Courses' },
    ],
  },
  {
    key: 'requests',
    label: 'Manage Requests',
    items: [
      { to: '/student/swaps', label: 'Schedule Swap Requests' },
    ],
  },
];

const advisingNavigationGroups = [
  {
    key: 'overview',
    label: 'Overview',
    items: [
      { to: '/student/dashboard', label: 'Dashboard' },
      { to: '/student/calendar', label: 'Calendar Sync' },
    ],
  },
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/student/schedule', label: 'Weekly Schedule' },
      { to: '/student/registered-courses', label: 'Registered Courses' },
      { to: '/student/preferences', label: 'Scheduling Preferences' },
      { to: '/student/graduation', label: 'Graduation Plan' },
      { to: '/student/academic-records', label: 'Academic Records' },
    ],
  },
  {
    key: 'financials',
    label: 'Financials & Fees',
    items: [
      { to: '/student/extra-hours', label: 'Extra Hours Financials' },
      { to: '/student/wallet', label: 'Wallet & Receipts' },
    ],
  },
];

function isItemActive(pathname, item) {
  if (item.to === '/student/dashboard') {
    return pathname === '/student/dashboard';
  }
  if (item.to === '/student/wallet') {
    return pathname === '/student/wallet' || pathname === '/student/finances';
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

function NavigationGroup({ group, pathname, openGroupKey, setOpenGroupKey }) {
  const isOpen = openGroupKey === group.key;

  return (
    <section className="student-nav-group">
      <button
        type="button"
        className="student-nav-group__toggle"
        aria-expanded={isOpen}
        onClick={() => setOpenGroupKey(isOpen ? null : group.key)}
      >
        <span>{group.label}</span>
        <span aria-hidden="true" className={`student-nav-group__chevron${isOpen ? ' is-open' : ''}`}>
          ›
        </span>
      </button>
      {isOpen && (
        <div className="student-nav-group__items">
          {group.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/student/dashboard'}
              className={() => `student-nav-link${isItemActive(pathname, item) ? ' is-active' : ''}`}
            >
              <span className="student-nav-link__marker" aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </section>
  );
}

export default function StudentLayout({ children }) {
  const navigate = useNavigate();
  const { pathname, key: locationKey } = useLocation();
  const { logout, user } = useAuth();
  
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);

  const isDashboard = pathname === '/student/dashboard';
  const displayName = user?.name || user?.fullName || user?.email || 'Student';
  const sidebarName = formatSidebarName(displayName);

  // Determine navigation sidebar based on advising status (Advising Student vs Normal Student)
  const isAdvising = user?.studentType === 'ADVISING';
  const navigationGroups = isAdvising ? advisingNavigationGroups : normalNavigationGroups;

  const initialActiveGroup = navigationGroups.find((group) =>
    group.items.some((item) => isItemActive(pathname, item))
  )?.key || 'overview';

  const [openGroupKey, setOpenGroupKey] = useState(initialActiveGroup);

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
    <div className="student-app">
      <aside className="student-sidebar">
        <NavLink to="/student/dashboard" className="student-sidebar__brand" aria-label="GUC scheduling portal dashboard">
          <img src={gucLogo} alt="GUC" />
          <span>Scheduling Portal</span>
        </NavLink>

        <nav className="student-sidebar__navigation" aria-label="Student navigation">
          {navigationGroups.map((group) => (
            <NavigationGroup
              key={group.key}
              group={group}
              pathname={pathname}
              openGroupKey={openGroupKey}
              setOpenGroupKey={setOpenGroupKey}
            />
          ))}
        </nav>

        <NavLink
          to="/student/profile"
          className="student-sidebar__identity"
          aria-label={`Student details for ${displayName}`}
        >
          <div className="student-sidebar__avatar" aria-hidden="true">
            {displayName.trim().split(/\s+/).filter(Boolean).map((part, index, all) => (index === 0 || index === all.length - 1 ? part.charAt(0) : '')).join('').toUpperCase()}
          </div>
          <div className="student-sidebar__identity-copy">
            <strong title={displayName}>{sidebarName}</strong>
            <span>Student</span>
          </div>
        </NavLink>
      </aside>

      <div className="student-app__workspace">
        <header className="student-topbar">
          <div className={`student-topbar__page${isDashboard ? ' is-dashboard' : ''}`}>
            {!isDashboard && (
              <>
                <button
                  type="button"
                  className="student-back-button"
                  onClick={() => (locationKey !== 'default' ? navigate(-1) : navigate('/student/dashboard'))}
                  aria-label="Go back"
                >
                  <span aria-hidden="true">←</span>
                  <span>Back</span>
                </button>
                <span className="student-topbar__divider" aria-hidden="true" />
              </>
            )}
            <h1>{isDashboard ? 'Dashboard' : pathname === '/student/profile' ? 'My Profile' : pathname === '/student/notifications' ? 'Notifications' : pathname === '/student/schedule' ? 'My Weekly Schedule' : pathname.startsWith('/student/registered-courses') ? 'Registered Courses' : pathname === '/student/swaps' ? 'Schedule Swap Requests' : pathname === '/student/swaps/request' ? 'Request Swap' : 'Student Portal'}</h1>
          </div>
          <div className="student-topbar__actions">
            <NotificationBell />
            <div className="student-profile-menu" ref={profileMenuRef}>
              <button
                type="button"
                className="student-profile-menu__trigger"
                aria-label={`Open account menu for ${displayName}`}
                aria-expanded={isProfileMenuOpen}
                onClick={() => setIsProfileMenuOpen((open) => !open)}
              >
                {displayName.trim().split(/\s+/).filter(Boolean).map((part, index, all) => (index === 0 || index === all.length - 1 ? part.charAt(0) : '')).join('').toUpperCase()}
              </button>
              {isProfileMenuOpen && (
                <div className="student-profile-menu__card">
                  <div className="student-profile-menu__identity">
                    <strong>{displayName}</strong>
                    <span>{isAdvising ? 'Advising Student' : 'Normal Student'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      navigate('/student/profile');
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
        <main className="student-page-content">{children}</main>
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
            aria-labelledby="student-logout-title"
            aria-describedby="student-logout-description"
          >
            <div className="admin-logout-confirm-icon" aria-hidden="true">!</div>
            <p className="admin-logout-confirm-eyebrow">Student Account</p>
            <h2 id="student-logout-title">Log out?</h2>
            <p id="student-logout-description">Are you sure you want to log out of your account?</p>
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
