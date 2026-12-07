import React, { useEffect, useState } from 'react';
import { chefNavigationGroups, isChefItemActive } from '../../config/chefShellConfig';
import gucLogo from '../../assets/guc.png';

export default function ChefSidebar({
  pathname,
  onNavigate,
  displayName,
  outletName,
  outletLogo,
  initials,
  liveOrderCount,
}) {
  const activeGroupKey = chefNavigationGroups.find((group) =>
    group.items.some((item) => isChefItemActive(pathname, item))
  )?.key;

  const [openGroupKey, setOpenGroupKey] = useState(activeGroupKey || chefNavigationGroups[0].key);

  useEffect(() => {
    if (activeGroupKey) setOpenGroupKey(activeGroupKey);
  }, [activeGroupKey, pathname]);

  return (
    <aside className="app-sidebar">
      <button
        type="button"
        className="app-sidebar__brand"
        onClick={() => onNavigate('/menu')}
        aria-label="Mini Talabat Chef Portal"
        style={{ border: 0 }}
      >
        <div className="app-sidebar__logo-badge" aria-hidden="true" style={{ border: 0 }}>
          <img src={gucLogo} alt="GUC" />
        </div>
        <div className="app-sidebar__brand-copy">
          <strong>Mini Talabat</strong>
          <span>Chef & Cafe Portal</span>
        </div>
      </button>

      <nav className="app-sidebar__navigation" aria-label="Chef navigation">
        {chefNavigationGroups.map((group) => {
          const isOpen = openGroupKey === group.key;
          return (
            <section key={group.key} className="nav-group">
              <button
                type="button"
                className="nav-group__toggle"
                aria-expanded={isOpen}
                onClick={() => setOpenGroupKey(isOpen ? null : group.key)}
              >
                <span>{group.label}</span>
                <span aria-hidden="true" className={`nav-group__chevron${isOpen ? ' is-open' : ''}`}>
                  ›
                </span>
              </button>
              {isOpen && (
                <div className="nav-group__items">
                  {group.items.map((item) => {
                    const active = isChefItemActive(pathname, item);
                    return (
                      <button
                        key={item.to}
                        type="button"
                        className={`nav-link${active ? ' is-active' : ''}`}
                        onClick={() => onNavigate(item.to)}
                      >
                        <span className="nav-link__marker" aria-hidden="true" />
                        <span className="nav-link__label">{item.label}</span>
                        {item.to === '/orders' && liveOrderCount > 0 && (
                          <span className="nav-link__badge">{liveOrderCount}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </nav>

      <button
        type="button"
        className="app-sidebar__identity"
        onClick={() => onNavigate('/profile')}
        aria-label={`Outlet details for ${displayName}`}
      >
        <div className="app-sidebar__avatar" aria-hidden={!outletLogo}>
          {outletLogo ? (
            <img src={outletLogo} alt={`${outletName || 'Outlet'} logo`} />
          ) : (
            initials
          )}
        </div>
        <div className="app-sidebar__identity-copy">
          <strong title={displayName}>{displayName}</strong>
          <span>{outletName || 'Chef / Cafe'}</span>
        </div>
      </button>
    </aside>
  );
}