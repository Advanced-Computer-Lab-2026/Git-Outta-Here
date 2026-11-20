import React from 'react';
import './Toast.css';

export default function ToastContainer({ toast, onDismiss }) {
  if (!toast || !toast.message) return null;

  const variant = toast.type === 'error' ? 'error' : 'success';

  return (
    <div
      className="app-toast-container"
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
    >
      <div key={toast.id} className={`app-toast app-toast--${variant}`}>
        <span className="app-toast__text">{toast.message}</span>
        <button
          type="button"
          className="app-toast__close"
          onClick={onDismiss}
          aria-label="Close notification"
          title="Close"
        >
          &times;
        </button>
      </div>
    </div>
  );
}
