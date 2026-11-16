import React from 'react';
import '../SlotChangeRequests/slotChangeStatus.css';

const STATUS_TONES = {
  PENDING: 'pending',
  Pending: 'pending',
  APPROVED: 'approved',
  Approved: 'approved',
  REJECTED: 'rejected',
  Rejected: 'rejected',
};

const STATUS_LABELS = {
  PENDING: 'Pending',
  Pending: 'Pending',
  APPROVED: 'Approved',
  Approved: 'Approved',
  REJECTED: 'Rejected',
  Rejected: 'Rejected',
};

export default function MandatoryRemovalStatus({ status }) {
  const tone = STATUS_TONES[status] || 'pending';
  const label = STATUS_LABELS[status] || status || 'Pending';
  return (
    <span className={`slot-change-status is-${tone}`}>
      <span aria-hidden="true" />
      {label}
    </span>
  );
}
