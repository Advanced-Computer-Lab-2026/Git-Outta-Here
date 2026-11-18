import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { formatSidebarName } from '../../utils/formatUtils';
import NotificationBell from '../common/NotificationBell/NotificationBell';
import gucLogo from '../../assets/images/guc.png';
import '../administrator/ui/adminUI.css';
import './advisorLayout.css';

const navigationGroups = [
  {
    key: 'overview',
    label: 'Overview',
    items: [
      { to: '/advisor/dashboard', label: 'Dashboard' },
    ],
  },
  {
    key: 'people',
    label: 'People',
    items: [
      { to: '/advisor/students', label: 'Students' },
    ],
  },
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/advisor/schedule-builder', label: 'Schedule Builder' },
      { to: '/advisor/graduation-plans', label: 'Graduation Plans' },
    ],
  },
  {
    key: 'requests',
    label: 'Manage Requests',
    items: [
      { to: '/advisor/requests/slot-changes', label: 'Slot Change Requests' },
      { to: '/advisor/requests/extra-hours', label: 'Extra Hours Requests' },
      { to: '/advisor/requests/exit-exams', label: 'Exit Exam Requests' },
    ],
  },
];

function isItemActive(pathname, item) {
  if (item.to === '/advisor/requests') {
    return pathname === '/advisor/requests';
  }
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

function NavigationGroup({ group, pathname, openGroupKey, setOpenGroupKey }) {
  const hasActiveItem = group.items.some((item) => isItemActive(pathname, item));
  const isOpen = openGroupKey === group.key;

  return (
    <section className="advisor-nav-group">
      <button
        type="button"
        className="advisor-nav-group__toggle"
        aria-expanded={isOpen}
        onClick={() => setOpenGroupKey(isOpen ? null : group.key)}
      >
        <span>{group.label}</span>
        <span aria-hidden="true" className={`advisor-nav-group__chevron${isOpen ? ' is-open' : ''}`}>
          ›
        </span>
      </button>
      {isOpen && (
        <div className="advisor-nav-group__items">
          {group.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/advisor/dashboard' || item.to === '/advisor/requests'}
              className={() => `advisor-nav-link${isItemActive(pathname, item) ? ' is-active' : ''}`}
            >
              <span className="advisor-nav-link__marker" aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </section>
  );
}

export default function AdvisorLayout({ children }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const handleBack = () => {
    // Extra hours request workspace / request details -> back to the extra hours requests list.
    if (pathname === '/advisor/requests/extra-hours' && search && (search.includes('view=create') || search.includes('request='))) {
      navigate('/advisor/requests/extra-hours');
      return;
    }
    if (pathname.includes('/schedule-builder')) {
      if (search && search.includes('studentId')) {
        navigate('/advisor/schedule-builder');
        return;
      }
      navigate('/advisor/dashboard');
      return;
    }
    const academicMatch = pathname.match(/^\/advisor\/students\/([^/]+)\/academic-records$/);
    if (academicMatch) {
      navigate(`/advisor/students/${academicMatch[1]}?tab=overview`);
      return;
    }
    if (pathname.includes('/students/')) {
      navigate('/advisor/students');
      return;
    }
    navigate('/advisor/dashboard');
  };
  const { logout, user } = useAuth();
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const isDashboard = pathname === '/advisor/dashboard';
  const displayName = user?.name || user?.fullName || user?.email || 'Advisor';
  const sidebarName = formatSidebarName(displayName);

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
    <div className="advisor-app">
      <aside className="advisor-sidebar">
        <NavLink to="/advisor/dashboard" className="advisor-sidebar__brand" aria-label="GUC scheduling portal dashboard">
          <img src={gucLogo} alt="GUC" />
          <span>Scheduling Portal</span>
        </NavLink>

        <nav className="advisor-sidebar__navigation" aria-label="Advisor navigation">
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
          to="/advisor/profile"
          className="advisor-sidebar__identity"
          aria-label={`Advisor details for ${displayName}`}
        >
          <div className="advisor-sidebar__avatar" aria-hidden="true">
            {displayName.trim().split(/\s+/).filter(Boolean).map((part, index, all) => (index === 0 || index === all.length - 1 ? part.charAt(0) : '')).join('').toUpperCase()}
          </div>
          <div className="advisor-sidebar__identity-copy">
            <strong title={displayName}>{sidebarName}</strong>
            <span>Advisor</span>
          </div>
        </NavLink>
      </aside>

      <div className="advisor-app__workspace">
        {/* Only the slot-changes DETAILS route renders its own topbar (back to
            the list + "Slot Change Request Details"); the list page keeps the
            shell topbar like every other advisor page. */}
        {!/^\/advisor\/requests\/slot-changes\/[^/]+$/.test(pathname) && (
        <header className="advisor-topbar">
          <div className={`advisor-topbar__page${isDashboard ? ' is-dashboard' : ''}`}>
            {!isDashboard && (
              <>
                <button
                  type="button"
                  className="advisor-back-button"
                  onClick={handleBack}
                  aria-label="Back to advisor dashboard"
                >
                  <span aria-hidden="true">←</span>
                  <span>Back</span>
                </button>
                <span className="advisor-topbar__divider" aria-hidden="true" />
              </>
            )}
            <h1>{isDashboard ? 'Dashboard' : pathname === '/advisor/profile' ? 'My Profile' : pathname === '/advisor/students' ? 'Students' : pathname === '/advisor/notifications' ? 'Notifications' : 'Advisor Portal'}</h1>
          </div>
          <div className="advisor-topbar__actions">
            <NotificationBell />
            <div className="advisor-profile-menu" ref={profileMenuRef}>
              <button
                type="button"
                className="advisor-profile-menu__trigger"
                aria-label={`Open account menu for ${displayName}`}
                aria-expanded={isProfileMenuOpen}
                onClick={() => setIsProfileMenuOpen((open) => !open)}
              >
                {displayName.trim().split(/\s+/).filter(Boolean).map((part, index, all) => (index === 0 || index === all.length - 1 ? part.charAt(0) : '')).join('').toUpperCase()}
              </button>
              {isProfileMenuOpen && (
                <div className="advisor-profile-menu__card">
                  <div className="advisor-profile-menu__identity">
                    <strong>{displayName}</strong>
                    <span>Advisor</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      navigate('/advisor/profile');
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
        )}
        <main className="advisor-page-content">{children}</main>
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
            aria-labelledby="advisor-logout-title"
            aria-describedby="advisor-logout-description"
          >
            <div className="admin-logout-confirm-icon" aria-hidden="true">!</div>
            <p className="admin-logout-confirm-eyebrow">Advisor Account</p>
            <h2 id="advisor-logout-title">Log out?</h2>
            <p id="advisor-logout-description">Are you sure you want to log out of your account?</p>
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