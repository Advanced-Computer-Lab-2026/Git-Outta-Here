import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

/**
 * The one confirmation dialog for the whole app (styles: styles/components/confirm-dialog.css).
 * Rendered in a portal on document.body so it is always centred on the screen.
 * An icon tile sits beside the eyebrow and the title, the description is under them, then any extra
 * content, an outlined black-stroke Cancel and one confirm.
 *
 *  eyebrow        small label above the title: the topic or account ("Administrator Account")
 *  tone           'danger' (red outline, destructive) | 'primary' (olive fill) | 'dark' (black fill)
 *  cancelLabel    pass null to show only the confirm button (for example "Done" or "OK")
 *  secondaryLabel optional third action, rendered as a danger outline between Cancel and the confirm
 *  showClose      optional: an x at the top right of the dialog (same look as the Filters panel x) that calls onDismiss.
 *                 With confirmLabel and cancelLabel both null the dialog has no buttons and the x is the way out.
 *  onDismiss      optional: what Escape and a backdrop click do; defaults to onCancel. Give it when the
 *                 Cancel button is a real choice (for example "Leave") that closing must not trigger.
 */
export default function ConfirmDialog({
  idPrefix = 'confirm',
  eyebrow = '',
  title,
  description,
  children,
  error = '',
  cancelLabel = 'Cancel',
  confirmLabel = 'Confirm',
  secondaryLabel = '',
  tone = 'primary',
  busy = false,
  confirmDisabled = false,
  showClose = false,
  onCancel,
  onDismiss,
  onSecondary,
  onConfirm,
}) {
  const dismiss = onDismiss || onCancel;
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) dismiss();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [busy, dismiss]);

  const toneClass = tone === 'primary' ? ' confirm-dialog__submit--primary' : tone === 'dark' ? ' confirm-dialog__submit--dark' : '';

  // Rendered on the page body, so no parent (a hovered card, a filter, a transform) can move it off-centre.
  return createPortal(
    <div
      className="confirm-dialog__backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) dismiss();
      }}
    >
      <section
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${idPrefix}-title`}
        aria-describedby={description ? `${idPrefix}-description` : undefined}
      >
        <div className="confirm-dialog__header">
          <div className="confirm-dialog__icon" aria-hidden="true">!</div>
          <div className="confirm-dialog__heading">
            {eyebrow && <p className="confirm-dialog__eyebrow">{eyebrow}</p>}
            <h2 id={`${idPrefix}-title`}>{title}</h2>
          </div>
          {showClose && (
            <button type="button" className="confirm-dialog__close" onClick={dismiss} disabled={busy} aria-label="Close">
              ×
            </button>
          )}
        </div>
        {description && <p id={`${idPrefix}-description`} className="confirm-dialog__description">{description}</p>}
        {children}
        {error && <p className="confirm-dialog__error" role="alert">{error}</p>}
        {(cancelLabel || confirmLabel || secondaryLabel) && (
        <div className="confirm-dialog__actions">
          {cancelLabel && (
            <button type="button" className="confirm-dialog__cancel" onClick={onCancel} disabled={busy}>
              {cancelLabel}
            </button>
          )}
          {secondaryLabel && (
            <button type="button" className="confirm-dialog__submit" onClick={onSecondary} disabled={busy}>
              {secondaryLabel}
            </button>
          )}
          {confirmLabel && (
            <button
              type="button"
              className={`confirm-dialog__submit${toneClass}`}
              onClick={onConfirm}
              disabled={busy || confirmDisabled}
            >
              {confirmLabel}
            </button>
          )}
        </div>
        )}
      </section>
    </div>,
    document.body
  );
}

const DESTRUCTIVE = /delete|reject|withdraw|remove|discard|cancel|revoke|decline/i;

/**
 * For pages that keep their dialog in one state object:
 *   { isOpen, title, message, type: 'confirm' | 'alert', confirmLabel, tone, onConfirm }
 * A 'confirm' dialog shows Cancel and the confirm; an 'alert' only shows OK.
 * The tone is 'danger' for destructive labels (Delete, Reject, Withdraw ...) and 'primary' otherwise.
 */
export function StateConfirmDialog({ state, onClose, idPrefix, eyebrow }) {
  if (!state?.isOpen) return null;
  const isConfirm = state.type === 'confirm';
  const label = isConfirm ? (state.confirmLabel || 'Confirm') : 'OK';
  const tone = state.tone || (isConfirm && (DESTRUCTIVE.test(label) || DESTRUCTIVE.test(state.title || '')) ? 'danger' : 'primary');
  return (
    <ConfirmDialog
      idPrefix={idPrefix}
      eyebrow={state.eyebrow || eyebrow}
      title={state.title}
      description={state.message}
      cancelLabel={isConfirm ? 'Cancel' : null}
      confirmLabel={label}
      tone={tone}
      onCancel={onClose}
      onConfirm={() => {
        const callback = state.onConfirm;
        onClose();
        if (callback) callback();
      }}
    />
  );
}
