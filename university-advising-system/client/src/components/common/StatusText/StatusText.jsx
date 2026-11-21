import React from 'react';

/**
 * Status as coloured text with a dot (no pill), the same everywhere (Active on the Users page, the term
 * status, extra-hours financial status ...). tone: 'active' (green) | 'pending' (olive) | 'danger' | 'muted'.
 */
export default function StatusText({ tone = 'muted', children }) {
  return (
    <span className={`status-text is-${tone}`}>
      <span aria-hidden="true" />
      {children}
    </span>
  );
}
