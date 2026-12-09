import React, { useState } from 'react';
import { getChefPageTitle, getInitials } from '../../config/chefShellConfig';
import { getOutletLogo } from '../../config/chefOutletLogo';
import ChefSidebar from './ChefSidebar';
import ChefAccountMenu from './ChefAccountMenu';
import ChefNotificationBell from '../common/ChefNotificationBell';
import ConfirmDialog from '../common/ConfirmDialog';

export default function ChefAppShell({
  pathname,
  onNavigate,
  outlet,
  socketStatus,
  liveOrderCount,
  onLogout,
  children,
}) {
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);

  const chefUser = outlet?.chefUser || {};
  const displayName = chefUser.fullName || chefUser.email || 'Chef Account';
  const initials = getInitials(displayName);
  const outletLogo = getOutletLogo(outlet);
  const isHome = pathname === '/menu';

  // Actually go back one entry in the browser history when there is one;
  // otherwise land on the Menu page (fresh tab, bookmark, external link).
  const handleBack = () => {
    const idx = window.history.state?.idx; // react-router v6 sets this
    const canGoBack = typeof idx === 'number' ? idx > 0 : window.history.length > 1;
    if (canGoBack) window.history.back();
    else onNavigate('/menu');
  };

  return (
    <div className="app-shell" data-role="chef">
      <ChefSidebar
        pathname={pathname}
        onNavigate={onNavigate}
        displayName={displayName}
        outletName={outlet?.name}
        outletLogo={outletLogo}
        initials={initials}
        liveOrderCount={liveOrderCount}
      />

      <div className="app-shell__workspace">
        <header className="app-topbar">
          <div className={`app-topbar__page${isHome ? ' is-dashboard' : ''}`}>
            {!isHome && (
              <>
                <button
                  type="button"
                  className="back-button"
                  onClick={handleBack}
                  aria-label="Go back"
                >
                  <span>Back</span>
                </button>
                <span className="app-topbar__divider" aria-hidden="true" />
              </>
            )}
            <h1>{getChefPageTitle(pathname)}</h1>
          </div>

          <div className="app-topbar__actions">
            <ChefNotificationBell onNavigate={onNavigate} />
            {/* <span
              className={`chef-socket-pill chef-socket-pill--${socketStatus}`}
              title="Real-time order stream status"
            >
              <span className="chef-socket-pill__dot" aria-hidden="true" />
              {socketStatus === 'connected' ? 'Live Kitchen Feed' : 'Offline'}
            </span> */}

            <ChefAccountMenu
              displayName={displayName}
              initials={initials}
              outletLogo={outletLogo}
              outletName={outlet?.name}
              roleLabel={outlet?.name ? `Chef · ${outlet.name}` : 'Chef / Cafe'}
              onNavigate={onNavigate}
              onLogoutClick={() => setShowLogoutConfirmation(true)}
            />
          </div>
        </header>

        <main className="app-shell__content">{children}</main>
      </div>

      {showLogoutConfirmation && (
        <ConfirmDialog
          idPrefix="chef-logout"
          eyebrow="Chef / Cafe Account"
          title="Log out?"
          description="Are you sure you want to log out of your Chef / Cafe portal account?"
          confirmLabel="Log out"
          tone="danger"
          onCancel={() => setShowLogoutConfirmation(false)}
          onConfirm={() => {
            setShowLogoutConfirmation(false);
            onLogout();
          }}
        />
      )}
    </div>
  );
}