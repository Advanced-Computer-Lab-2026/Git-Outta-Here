import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { formatSidebarName } from '../../utils/formatUtils';
import gucLogo from '../../assets/images/guc.png';

const navigationGroups = [
  {
    label: 'Overview',
    items: [
      { to: '/admin/dashboard', label: 'Dashboard' },
      { to: '/admin/activity', label: 'Activity History' },
    ],
  },
  {
    label: 'Staff & Students',
    items: [
      { to: '/admin/users', label: 'Users', match: ['/admin/users', '/admin/user-accounts'] },
      { to: '/admin/students', label: 'Students', match: ['/admin/students'] },
    ],
  },
  {
    label: 'Academic',
    items: [
      { to: '/admin/terms', label: 'Academic Terms', match: ['/admin/terms', '/admin/academic-terms'] },
      { to: '/admin/courses', label: 'Course Catalog' },
      { to: '/admin/offerings', label: 'Course Offerings', match: ['/admin/offerings', '/offerings'] },
    ],
  },
  {
    label: 'Financials & Fees',
    items: [
      { to: '/admin/extra-hours-financials', label: 'Extra Hours Financial', match: ['/admin/extra-hours-financials'] },
    ],
  },
];

function isItemActive(pathname, item) {
  return (item.match || [item.to]).some((prefix) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function NavigationGroup({ group, pathname, isOpen, onToggle }) {
  return (
    <section className="admin-nav-group">
      <button
        type="button"
        className="admin-nav-group__toggle"
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <span>{group.label}</span>
        <span aria-hidden="true" className={`admin-nav-group__chevron${isOpen ? ' is-open' : ''}`}>
          ›
        </span>
      </button>
      {isOpen && (
        <div className="admin-nav-group__items">
          {group.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin/dashboard'}
              className={() => `admin-nav-link${isItemActive(pathname, item) ? ' is-active' : ''}`}
            >
              <span className="admin-nav-link__marker" aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </section>
  );
}

export default function AdminSidebar() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const displayName = user?.name || user?.fullName || user?.email || 'Administrator';
  const sidebarName = formatSidebarName(displayName);
  const activeGroupLabel = navigationGroups.find((group) =>
    group.items.some((item) => isItemActive(pathname, item))
  )?.label;
  // Only one group is expanded at a time, like the coordinator / student sidebars.
  const [openGroup, setOpenGroup] = useState(activeGroupLabel || 'Overview');

  useEffect(() => {
    if (activeGroupLabel) setOpenGroup(activeGroupLabel);
  }, [activeGroupLabel, pathname]);

  return (
    <aside className="admin-sidebar">
      <NavLink to="/admin/dashboard" className="admin-sidebar__brand" aria-label="GUC scheduling portal dashboard">
        <img src={gucLogo} alt="GUC" />
        <span>Scheduling Portal</span>
      </NavLink>

      <nav className="admin-sidebar__navigation" aria-label="Administrator navigation">
        {navigationGroups.map((group) => {
          const isOpen = openGroup === group.label;
          return (
            <NavigationGroup
              key={group.label}
              group={group}
              pathname={pathname}
              isOpen={isOpen}
              onToggle={() => setOpenGroup(isOpen ? null : group.label)}
            />
          );
        })}
      </nav>

      <NavLink
        to="/admin/profile"
        className="admin-sidebar__identity"
        aria-label={`Administrator details for ${displayName}`}
      >
        <div className="admin-sidebar__avatar" aria-hidden="true">
          {displayName.trim().split(/\s+/).filter(Boolean).map((part, index, all) => (index === 0 || index === all.length - 1 ? part.charAt(0) : '')).join('').toUpperCase()}
        </div>
        <div className="admin-sidebar__identity-copy">
          <strong title={displayName}>{sidebarName}</strong>
          <span>Administrator</span>
        </div>
      </NavLink>
    </aside>
  );
}
