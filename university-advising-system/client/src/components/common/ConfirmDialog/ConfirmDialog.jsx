import React, { useEffect } from 'react';

/**
 * The one confirmation dialog: title, text, optional extra content, an outlined cancel and one confirm.
 * Same look as the logout dialog (confirm-dialog.css) without the eyebrow and icon tile.
 *
 *  tone  'danger' (red outline, destructive) | 'primary' (olive fill, like Apply Filters)
 */
export default function ConfirmDialog({
  idPrefix = 'confirm',
  title,
  description,
  children,
  error = '',
  cancelLabel = 'Cancel',
  confirmLabel = 'Confirm',
  tone = 'primary',
  busy = false,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [busy, onCancel]);

  return (
    <div
      className="confirm-dialog__backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${idPrefix}-title`}
        aria-describedby={`${idPrefix}-description`}
      >
        <h2 id={`${idPrefix}-title`}>{title}</h2>
        <p id={`${idPrefix}-description`}>{description}</p>
        {children}
        {error && <p className="confirm-dialog__error" role="alert">{error}</p>}
        <div className="confirm-dialog__actions">
          <button type="button" className="confirm-dialog__cancel" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`confirm-dialog__submit${tone === 'primary' ? ' confirm-dialog__submit--primary' : ''}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
