import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { formatSidebarName } from '../../utils/formatUtils';
import NotificationBell from '../common/NotificationBell/NotificationBell';
import AppSidebar from './AppSidebar';
import AccountMenu from './AccountMenu';
import LogoutDialog from './LogoutDialog';
import MessageSlot from '../common/Toast/MessageSlot';
import { getInitials } from './layoutUtils';
import { BackGuardContext, PageTitleContext } from './PageTitleContext';
import '../administrator/ui/adminUI.css';
import '../../styles/legacy-aliases.css';
import '../../styles/layout/app-shell.css';
import '../../styles/components/account-menu.css';
import '../../styles/components/confirm-dialog.css';
import gameicon from '../../assets/icons/gameicon.png';


/**
 * Shared layout for every role: sidebar, top bar (back button, title, notifications, account menu),
 * page content and the logout confirmation. Role differences live in a config object
 * (see ./roles/*.js):
 *
 *   role              'admin' | 'advisor' | 'coordinator' | 'student' (sets data-role on the root)
 *   roleLabel         display name of the role, e.g. 'Administrator'
 *   homePath          dashboard route; also the brand link and the "is dashboard" check
 *   profilePath       account details route
 *   getNavigationGroups(user)  -> [{ key, label, items: [{ to, label, match? }] }]
 *   isItemActive(pathname, item, locationState)   locationState: router state, for pages reached from more than one place
 *   endPaths          nav links that must match exactly (NavLink `end`)
 *   syncOpenGroup     re-open the active group whenever the route changes
 *   getPageTitle(pathname, search)
 *   onBack({ navigate, pathname, search, locationKey, locationState })
 *   backLabel         aria-label of the back button
 *   showTopbar(pathname)            optional, defaults to true
 *   getMenuRoleLabel(user)          optional, defaults to roleLabel
 */

export default function AppShell({ config, children }) {
  const navigate = useNavigate();
  const { pathname, search, key: locationKey, state: locationState } = useLocation();
  const { logout, user } = useAuth();
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  // A string is added after the title; { full } replaces it (see PageTitleContext.js).
  const [titleSuffix, setTitleSuffix] = useState('');
  // A page can hold Back (useBackGuard), for example to remind the user to save first.
  const [backGuard, setBackGuard] = useState(null);
  const goBack = () => config.onBack({ navigate, pathname, search, locationKey, locationState });
  const handleBack = () => {
    if (backGuard && backGuard(goBack)) return;
    goBack();
  };

  const routeRole = config.role === 'administrator' ? 'admin' : config.role;
  const miniGamePath = `/${routeRole}/mini-game`;
  const isMiniGame = pathname === miniGamePath;
  const isDashboard = pathname === config.homePath;
  const displayName = user?.name || user?.fullName || user?.email || config.roleLabel;
  const initials = getInitials(displayName);
  const showTopbar = config.showTopbar ? config.showTopbar(pathname) : true;
  const menuRoleLabel = config.getMenuRoleLabel ? config.getMenuRoleLabel(user) : config.roleLabel;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell" data-role={config.role}>
      <AppSidebar
        config={config}
        user={user}
        pathname={pathname}
        locationState={locationState}
        displayName={displayName}
        sidebarName={formatSidebarName(displayName)}
        initials={initials}
      />

      <div className="app-shell__workspace">
        {showTopbar && (
          <header className="app-topbar">
            <div className={`app-topbar__page${isDashboard ? ' is-dashboard' : ''}`}>
              {!isDashboard && (
                <>
                  <button
                    type="button"
                    className="back-button"
                    onClick={handleBack}
                    aria-label={config.backLabel}
                  >
                    <span>Back</span>
                  </button>
                  <span className="app-topbar__divider" aria-hidden="true" />
                </>
              )}
              <h1>
                {isMiniGame
                  ? 'Mini-Game'
                  : titleSuffix && typeof titleSuffix === 'object'
                    ? titleSuffix.full
                    : titleSuffix ? `${config.getPageTitle(pathname, search)} · ${titleSuffix}` : config.getPageTitle(pathname, search)}
              </h1>
            </div>
            <div className="app-topbar__actions">
              <button
                type="button"
                className="app-topbar__game-btn"
                onClick={() => (isMiniGame ? handleBack() : navigate(miniGamePath))}
                aria-label={isMiniGame ? 'Exit mini-game' : 'Play mini-game'}
                aria-pressed={isMiniGame}
                title={isMiniGame ? 'Exit mini-game' : 'Play mini-game'}
              >
                <img
                  src={gameicon}
                  alt=""
                  width="25"
                  height="25"
                  aria-hidden="true"
                  style={{ display: 'block', objectFit: 'contain' }}
                />
                {/* Previous inline SVG controller kept commented out for reference:
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6.5 7.5h11a4 4 0 0 1 3.92 4.78l-.9 4.5A2.75 2.75 0 0 1 17.82 19a2.7 2.75 0 0 1-2.18-1.08L14.2 16H9.8l-1.44 1.92A2.75 2.75 0 0 1 6.18 19a2.75 2.75 0 0 1-2.7-2.22l-.9-4.5A4 4 0 0 1 6.5 7.5Z" />
                  <path d="M6.5 11.5h3" />
                  <path d="M8 10v3" />
                  <circle cx="15.5" cy="10.75" r="0.75" fill="currentColor" stroke="none" />
                  <circle cx="17.5" cy="12.5" r="0.75" fill="currentColor" stroke="none" />
                </svg>
                */}
              </button>
              <NotificationBell />
              <AccountMenu
                displayName={displayName}
                initials={initials}
                roleLabel={menuRoleLabel}
                profilePath={config.profilePath}
                onLogoutClick={() => setShowLogoutConfirmation(true)}
              />
            </div>
          </header>
        )}
        <PageTitleContext.Provider value={setTitleSuffix}>
          <BackGuardContext.Provider value={setBackGuard}>
            <main className="app-shell__content">
              <MessageSlot />
              {children}
            </main>
          </BackGuardContext.Provider>
        </PageTitleContext.Provider>
      </div>

      {showLogoutConfirmation && (
        <LogoutDialog
          idPrefix={config.role}
          roleLabel={config.roleLabel}
          onCancel={() => setShowLogoutConfirmation(false)}
          onConfirm={handleLogout}
        />
      )}
    </div>
  );
}