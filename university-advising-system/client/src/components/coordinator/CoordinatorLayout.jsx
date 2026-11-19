import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { formatSidebarName } from '../../utils/formatUtils';
import NotificationBell from '../common/NotificationBell/NotificationBell';
import gucLogo from '../../assets/images/guc.png';
import '../administrator/ui/adminUI.css';
import './coordinatorLayout.css';

const navigationGroups = [
  {
    key: 'overview',
    label: 'Overview',
    items: [
      { to: '/coordinator/dashboard', label: 'Dashboard' },
      { to: '/coordinator/pending-work', label: 'Pending Work' },
      { to: '/coordinator/activity', label: 'Activity History' },
    ],
  },
  {
    key: 'people',
    label: 'People',
    items: [
      { to: '/coordinator/advisors', label: 'Advisors' },
      { to: '/coordinator/students', label: 'Students' },
    ],
  },
  {
    key: 'academic',
    label: 'Academic',
    items: [
      { to: '/coordinator/schedule-builder', label: 'Schedule Builder' },
      { to: '/coordinator/schedule-templates', label: 'Schedule Templates' },
      { to: '/coordinator/assign-groups', label: 'Group Assignments' },
      { to: '/coordinator/graduation-plans', label: 'Graduation Plans' },
    ],
  },
  {
    key: 'requests',
    label: 'Manage Requests',
    items: [
      { to: '/coordinator/requests/slot-changes', label: 'Slot Change Requests' },
      { to: '/coordinator/requests/mandatory-removal', label: 'Mandatory Course Removal Requests' },
      { to: '/coordinator/requests/extra-hours', label: 'Extra Hours Requests' },
      { to: '/coordinator/requests/exit-exams', label: 'Exit Exam Requests' },
    ],
  },
  {
    key: 'financials',
    label: 'Financials & Fees',
    items: [
      { to: '/coordinator/extra-hours-financials', label: 'Extra Hours Financials' },
    ],
  },
];

function isItemActive(pathname, item) {
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

function NavigationGroup({ group, pathname, openGroupKey, setOpenGroupKey }) {
  const hasActiveItem = group.items.some((item) => isItemActive(pathname, item));
  const isOpen = openGroupKey === group.key;

  return (
    <section className="coordinator-nav-group">
      <button
        type="button"
        className="coordinator-nav-group__toggle"
        aria-expanded={isOpen}
        onClick={() => setOpenGroupKey(isOpen ? null : group.key)}
      >
        <span>{group.label}</span>
        <span aria-hidden="true" className={`coordinator-nav-group__chevron${isOpen ? ' is-open' : ''}`}>
          ›
        </span>
      </button>
      {isOpen && (
        <div className="coordinator-nav-group__items">
          {group.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/coordinator/dashboard'}
              className={() => `coordinator-nav-link${isItemActive(pathname, item) ? ' is-active' : ''}`}
            >
              <span className="coordinator-nav-link__marker" aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </section>
  );
}

function getPageTitle(pathname) {
  if (pathname === '/coordinator/dashboard') return 'Dashboard';
  if (pathname === '/coordinator/profile') return 'My Profile';
  if (pathname === '/coordinator/students') return 'Students';
  if (pathname === '/coordinator/advisors') return 'Advisors';
  if (pathname === '/coordinator/notifications') return 'Notifications';
  return 'Coordinator Portal';
}

export default function CoordinatorLayout({ children }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const handleBack = () => {
    // Extra hours request details -> back to the extra hours requests list.
    if (pathname === '/coordinator/requests/extra-hours' && search && search.includes('request=')) {
      navigate('/coordinator/requests/extra-hours');
      return;
    }
    // Extra hours financial record details -> back to the financial records list.
    if (pathname === '/coordinator/extra-hours-financials' && search && search.includes('record=')) {
      navigate('/coordinator/extra-hours-financials');
      return;
    }
    const academicMatch = pathname.match(/^\/coordinator\/students\/([^/]+)\/academic-records$/);
    if (academicMatch) {
      navigate(`/coordinator/students/${academicMatch[1]}`);
      return;
    }
    navigate(
      /^\/coordinator\/requests\/slot-changes\/[^/]+$/.test(pathname)
        ? '/coordinator/requests/slot-changes'
        : /^\/coordinator\/requests\/mandatory-removal\/[^/]+$/.test(pathname)
          ? '/coordinator/requests/mandatory-removal'
          : /^\/coordinator\/activity\/[^/]+$/.test(pathname)
            ? '/coordinator/activity'
            : /^\/coordinator\/students\/[^/]+$/.test(pathname)
              ? '/coordinator/students'
              : '/coordinator/dashboard'
    );
  };
  const { logout, user } = useAuth();
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const isDashboard = pathname === '/coordinator/dashboard';
  const displayName = user?.name || user?.fullName || user?.email || 'Coordinator';
  const sidebarName = formatSidebarName(displayName);

  // Find initial open group based on current pathname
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
    <div className="coordinator-app">
      <aside className="coordinator-sidebar">
        <NavLink to="/coordinator/dashboard" className="coordinator-sidebar__brand" aria-label="GUC scheduling portal dashboard">
          <img src={gucLogo} alt="GUC" />
          <span>Scheduling Portal</span>
        </NavLink>

        <nav className="coordinator-sidebar__navigation" aria-label="Coordinator navigation">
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
          to="/coordinator/profile"
          className="coordinator-sidebar__identity"
          aria-label={`Coordinator details for ${displayName}`}
        >
          <div className="coordinator-sidebar__avatar" aria-hidden="true">
            {displayName.trim().split(/\s+/).filter(Boolean).map((part, index, all) => (index === 0 || index === all.length - 1 ? part.charAt(0) : '')).join('').toUpperCase()}
          </div>
          <div className="coordinator-sidebar__identity-copy">
            <strong title={displayName}>{sidebarName}</strong>
            <span>Coordinator</span>
          </div>
        </NavLink>
      </aside>

      <div className="coordinator-app__workspace">
        <header className="coordinator-topbar">
          <div className={`coordinator-topbar__page${isDashboard ? ' is-dashboard' : ''}`}>
            {!isDashboard && (
              <>
                <button
                  type="button"
                  className="coordinator-back-button"
                  onClick={handleBack}
                  aria-label="Back to previous section"
                >
                  <span aria-hidden="true">←</span>
                  <span>Back</span>
                </button>
                <span className="coordinator-topbar__divider" aria-hidden="true" />
              </>
            )}
            <h1>{getPageTitle(pathname)}</h1>
          </div>
          <div className="coordinator-topbar__actions">
            <NotificationBell />
            <div className="coordinator-profile-menu" ref={profileMenuRef}>
              <button
                type="button"
                className="coordinator-profile-menu__trigger"
                aria-label={`Open account menu for ${displayName}`}
                aria-expanded={isProfileMenuOpen}
                onClick={() => setIsProfileMenuOpen((open) => !open)}
              >
                {displayName.trim().split(/\s+/).filter(Boolean).map((part, index, all) => (index === 0 || index === all.length - 1 ? part.charAt(0) : '')).join('').toUpperCase()}
              </button>
              {isProfileMenuOpen && (
                <div className="coordinator-profile-menu__card">
                  <div className="coordinator-profile-menu__identity">
                    <strong>{displayName}</strong>
                    <span>Coordinator</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      navigate('/coordinator/profile');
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
        <main className="coordinator-page-content">{children}</main>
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
            aria-labelledby="coordinator-logout-title"
            aria-describedby="coordinator-logout-description"
          >
            <div className="admin-logout-confirm-icon" aria-hidden="true">!</div>
            <p className="admin-logout-confirm-eyebrow">Coordinator Account</p>
            <h2 id="coordinator-logout-title">Log out?</h2>
            <p id="coordinator-logout-description">Are you sure you want to log out of your account?</p>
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