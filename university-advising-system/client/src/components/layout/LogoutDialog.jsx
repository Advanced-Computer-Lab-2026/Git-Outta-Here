import React, { useEffect } from 'react';

/** Logout confirmation. Mounted only while open; Escape, backdrop click and Cancel close it. */
export default function LogoutDialog({ idPrefix, roleLabel, onCancel, onConfirm }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="confirm-dialog__backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${idPrefix}-logout-title`}
        aria-describedby={`${idPrefix}-logout-description`}
      >
        <div className="confirm-dialog__icon" aria-hidden="true">!</div>
        <p className="confirm-dialog__eyebrow">{roleLabel} Account</p>
        <h2 id={`${idPrefix}-logout-title`}>Log out?</h2>
        <p id={`${idPrefix}-logout-description`}>Are you sure you want to log out of your account?</p>
        <div className="confirm-dialog__actions">
          <button type="button" className="confirm-dialog__cancel" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="confirm-dialog__submit" onClick={onConfirm}>
            Log out
          </button>
        </div>
      </section>
    </div>
  );
}
