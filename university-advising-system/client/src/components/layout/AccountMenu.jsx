import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

/** Top-right avatar button with the account dropdown (account details + log out). */
export default function AccountMenu({ displayName, initials, roleLabel, profilePath, onLogoutClick }) {
  const navigate = useNavigate();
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
        {initials}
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
              navigate(profilePath);
            }}
          >
            Account Details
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
