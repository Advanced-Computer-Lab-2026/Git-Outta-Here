import React from 'react';
import '../SlotChangeRequests/slotChangeStatus.css';

const STATUS_TONES = {
  PENDING: 'pending',
  Pending: 'pending',
  APPROVED: 'approved',
  Approved: 'approved',
  REJECTED: 'rejected',
  Rejected: 'rejected',
  // Still pending when the advising deadline passed (Reqs. 16, 17): the pending tone, as for slot changes.
  EXPIRED: 'pending',
  Expired: 'pending',
};

const STATUS_LABELS = {
  PENDING: 'Pending',
  Pending: 'Pending',
  APPROVED: 'Approved',
  Approved: 'Approved',
  REJECTED: 'Rejected',
  Rejected: 'Rejected',
  EXPIRED: 'Expired',
  Expired: 'Expired',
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
