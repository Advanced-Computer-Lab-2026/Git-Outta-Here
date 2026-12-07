import React, { useEffect, useRef, useState } from 'react';

export default function ChefAccountMenu({
  displayName,
  initials,
  outletLogo,
  outletName,
  roleLabel,
  onNavigate,
  onLogoutClick,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setIsOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="account-menu" ref={menuRef}>
      <button
        type="button"
        className="account-menu__trigger"
        aria-label={`Open account menu for ${displayName}`}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {outletLogo ? (
          <img src={outletLogo} alt={`${outletName || 'Outlet'} logo`} />
        ) : (
          initials
        )}
      </button>
      {isOpen && (
        <div className="account-menu__card">
          <div className="account-menu__identity">
            <strong>{displayName}</strong>
            <span>{roleLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onNavigate('/profile');
            }}
          >
            Outlet Details
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onLogoutClick();
            }}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}