import React from 'react';

export default function StatusBadge({ status = 'PENDING' }) {
  const map = {
    // Success / Final States (Green)
    'SCHEDULE ASSIGNED': { bg: '#dcfce7', text: '#15803d' },
    'SWAP COMPLETED': { bg: '#dcfce7', text: '#15803d' },
    'PROCESSED': { bg: '#dcfce7', text: '#15803d' },
    APPROVED: { bg: '#dcfce7', text: '#15803d' },
    COMPLETED: { bg: '#dcfce7', text: '#15803d' },

    // In-Progress / Pending States (Yellow)
    'SWAP REQUEST OPEN': { bg: '#fef3c7', text: '#b45309' },
    'READY FOR STUDENT REVIEW': { bg: '#fef3c7', text: '#b45309' },
    'CHANGE REQUEST PENDING': { bg: '#fef3c7', text: '#b45309' },
    'PENDING APPROVAL': { bg: '#fef3c7', text: '#b45309' },
    'AWAITING PAYMENT CHOICE': { bg: '#fef3c7', text: '#b45309' },
    'READY TO PROCESS': { bg: '#fef3c7', text: '#b45309' },
    PENDING: { bg: '#fef3c7', text: '#b45309' },

    // Neutral / Inactive / Draft States (Gray)
    'NOT STARTED': { bg: '#f1f5f9', text: '#475569' },
    'NOT OPENED': { bg: '#f1f5f9', text: '#475569' },
    'DRAFT': { bg: '#f1f5f9', text: '#475569' },
    'SWAP WITHDRAWN': { bg: '#f1f5f9', text: '#475569' },
    'SWAP EXPIRED': { bg: '#f1f5f9', text: '#475569' },
    'DEFERRED TO NEXT INSTALLMENT': { bg: '#f1f5f9', text: '#475569' },
    'REOPENED': { bg: '#f1f5f9', text: '#475569' },
    'NOT ASSIGNED': { bg: '#f1f5f9', text: '#475569' },

    // Error / Rejected States (Red)
    REJECTED: { bg: '#fee2e2', text: '#b91c1c' },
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
