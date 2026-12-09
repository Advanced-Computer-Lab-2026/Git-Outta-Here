import React from 'react';

/**
 * The one success / error message (styles: styles/components/message.css).
 * variant: 'error' | 'success' | 'warning'. One line of text: an optional bold lead-in says what happened,
 * and the text follows on the same line (which record it was about and what to do next). onDismiss adds the close button.
 */
export default function Message({ variant = 'error', title, children, onDismiss, className = '' }) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={`app-message app-message--${variant}${className ? ` ${className}` : ''}`}
    >
      <div className="app-message__body">
        {title && <strong className="app-message__title">{/[.!?:]$/.test(title) ? title : `${title}.`}</strong>}
        {title && ' '}
        <span className="app-message__text">{children}</span>
      </div>
      {onDismiss && (
        <button type="button" className="app-message__close" onClick={onDismiss} aria-label="Dismiss message" title="Dismiss">
          &times;
        </button>
      )}
    </div>
  );
}
