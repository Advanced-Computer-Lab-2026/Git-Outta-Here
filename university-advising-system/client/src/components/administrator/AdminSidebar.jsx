import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import gucLogo from '../../assets/images/guc.png';

const navigationGroups = [
  {
    label: 'Overview',
    items: [{ to: '/admin/dashboard', label: 'Dashboard' }],
  },
  {
    label: 'People',
    items: [
      { to: '/admin/students', label: 'Students', match: ['/admin/students'] },
      { to: '/admin/users', label: 'User Accounts', match: ['/admin/users', '/admin/user-accounts'] },
    ],
  },
  {
    label: 'Academic',
    items: [
      { to: '/admin/terms', label: 'Academic Terms', match: ['/admin/terms', '/admin/academic-terms'] },
      { to: '/admin/courses', label: 'Course Catalog' },
      { to: '/admin/offerings', label: 'Course Offerings', match: ['/admin/offerings', '/offerings'] },
      { to: '/admin/import', label: 'Bulk Course Import' },
    ],
  },
];

function isItemActive(pathname, item) {
  return (item.match || [item.to]).some((prefix) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function NavigationGroup({ group, pathname }) {
  const hasActiveItem = group.items.some((item) => isItemActive(pathname, item));
  const [isOpen, setIsOpen] = useState(hasActiveItem || group.label === 'Overview');

  return (
    <section className="admin-nav-group">
      <button
        type="button"
        className="admin-nav-group__toggle"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span>{group.label}</span>
        {group.items.length > 1 && (
          <span aria-hidden="true" className={`admin-nav-group__chevron${isOpen ? ' is-open' : ''}`}>
            ›
          </span>
        )}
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

  return (
    <aside className="admin-sidebar">
      <NavLink to="/admin/dashboard" className="admin-sidebar__brand" aria-label="GUC scheduling portal dashboard">
        <img src={gucLogo} alt="GUC" />
        <span>Scheduling Portal</span>
      </NavLink>

      <nav className="admin-sidebar__navigation" aria-label="Administrator navigation">
        {navigationGroups.map((group) => (
          <NavigationGroup key={group.label} group={group} pathname={pathname} />
        ))}
      </nav>

      <NavLink
        to="/admin/profile"
        className="admin-sidebar__identity"
        aria-label={`Administrator details for ${displayName}`}
      >
        <div className="admin-sidebar__avatar" aria-hidden="true">
          {displayName.trim().charAt(0).toUpperCase()}
        </div>
        <div className="admin-sidebar__identity-copy">
          <strong title={displayName}>{displayName}</strong>
          <span>Administrator</span>
        </div>
      </NavLink>
    </aside>
  );
}
