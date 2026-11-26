import React from 'react';
import './DeadlineNotice.css';

/**
 * Reqs. 16, 17: the card that says a deadline has passed. It is the same card on every page and always sits at the
 * top of the page, above the page's own controls. Renders nothing without a message.
 */
export default function DeadlineNotice({ children }) {
  if (!children) return null;
  return <p className="deadline-notice" role="status">{children}</p>;
}
