import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import gucLogo from '../../assets/images/guc.png';

function NavigationGroup({ group, isOpen, onToggle, pathname, locationState, config }) {
  return (
    <section className="nav-group">
      <button type="button" className="nav-group__toggle" aria-expanded={isOpen} onClick={onToggle}>
        <span>{group.label}</span>
        <span aria-hidden="true" className={`nav-group__chevron${isOpen ? ' is-open' : ''}`}>
          ›
        </span>
      </button>
      {isOpen && (
        <div className="nav-group__items">
          {group.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={config.endPaths.includes(item.to)}
              className={() => `nav-link${config.isItemActive(pathname, item, locationState) ?' is-active' : ''}`}
            >
              <span className="nav-link__marker" aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </div>
      )}
    </section>
  );
}

export default function AppSidebar({ config, user, pathname, locationState, displayName, sidebarName, initials }) {
  const groups = config.getNavigationGroups(user);
  const activeGroupKey = groups.find((group) =>
    group.items.some((item) => config.isItemActive(pathname, item, locationState))
  )?.key;
  const [openGroupKey, setOpenGroupKey] = useState(activeGroupKey || groups[0].key);

  // Some roles re-open the group of the current route on every navigation.
  useEffect(() => {
    if (config.syncOpenGroup && activeGroupKey) setOpenGroupKey(activeGroupKey);
  }, [config.syncOpenGroup, activeGroupKey, pathname]);

  return (
    <aside className="app-sidebar">
      <NavLink to={config.homePath} className="app-sidebar__brand" aria-label="GUC scheduling portal dashboard">
        <img src={gucLogo} alt="GUC" />
        <span>Scheduling Portal</span>
      </NavLink>

      <nav className="app-sidebar__navigation" aria-label={`${config.roleLabel} navigation`}>
        {groups.map((group) => {
          const isOpen = openGroupKey === group.key;
          return (
            <NavigationGroup
              key={group.key}
              group={group}
              isOpen={isOpen}
              onToggle={() => setOpenGroupKey(isOpen ? null : group.key)}
              pathname={pathname}
              locationState={locationState}
              config={config}
            />
          );
        })}
      </nav>

      <NavLink
        to={config.profilePath}
        className="app-sidebar__identity"
        aria-label={`${config.roleLabel} details for ${displayName}`}
      >
        <div className="app-sidebar__avatar" aria-hidden="true">
          {initials}
        </div>
        <div className="app-sidebar__identity-copy">
          <strong title={displayName}>{sidebarName}</strong>
          <span>{config.roleLabel}</span>
        </div>
      </NavLink>
    </aside>
  );
}
