import React from 'react';
import Message from '../Message/Message';

/** Fallback for pages without the app shell (sign in, reset password): a banner over the top of the page. */
export default function ToastContainer({ toast, onDismiss }) {
  if (!toast || !toast.message) return null;
  return (
    <div className="app-message-fallback">
      <Message key={toast.id} variant={toast.type} title={toast.title} onDismiss={onDismiss}>
        {toast.message}
      </Message>
    </div>
  );
}
