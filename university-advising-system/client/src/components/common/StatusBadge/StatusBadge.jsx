import React from 'react';

export default function StatusBadge({ status = 'PENDING' }) {
  const map = {
    APPROVED: { bg: '#dcfce7', text: '#15803d' },
    COMPLETED: { bg: '#dcfce7', text: '#15803d' },
    PENDING: { bg: '#fef3c7', text: '#b45309' },
    REJECTED: { bg: '#fee2e2', text: '#b91c1c' },
    DRAFT: { bg: '#f1f5f9', text: '#475569' }
  };
  const current = map[status.toUpperCase()] || map.PENDING;
  return (
    <span style={{
      background: current.bg,
      color: current.text,
      padding: '0.2rem 0.5rem',
      borderRadius: '9999px',
      fontSize: '0.75rem',
      fontWeight: '600',
      display: 'inline-block'
    }}>
      {status}
    </span>
  );
}
