import React, { useEffect } from 'react';

export default function ConfirmDialog({
  idPrefix = 'chef-dialog',
  icon = '!',
  eyebrow,
  title,
  description,
  children,
  cancelLabel = 'Cancel',
  confirmLabel = 'Confirm',
  tone = 'dark',
  busy = false,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  const submitClass =
    tone === 'primary'
      ? 'confirm-dialog__submit--primary'
      : tone === 'dark'
      ? 'confirm-dialog__submit--dark'
      : 'confirm-dialog__submit';

  return (
    <div
      className="confirm-dialog__backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={`${idPrefix}-title`}
      aria-describedby={`${idPrefix}-desc`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="confirm-dialog">
        <div className="confirm-dialog__header">
          <div className="confirm-dialog__icon" aria-hidden="true">
            {icon}
          </div>
          <div className="confirm-dialog__heading">
            {eyebrow && <p className="confirm-dialog__eyebrow">{eyebrow}</p>}
            <h2 id={`${idPrefix}-title`}>{title}</h2>
          </div>
        </div>

        <p id={`${idPrefix}-desc`} className="confirm-dialog__description">
          {description}
        </p>

        {children && <div style={{ marginBottom: 16 }}>{children}</div>}

        <div className="confirm-dialog__actions">
          <button
            type="button"
            className="confirm-dialog__cancel"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={submitClass}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}