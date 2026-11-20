import React from 'react';
import './slotChangeStatus.css';

const STATUS_TONES = {
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
  Withdrawn: 'withdrawn',
  // An expired request was still pending when the deadline passed, so it keeps
  // the pending tone rather than borrowing the rejected (red) one.
  Expired: 'pending',
};

export default function SlotChangeStatus({ status }) {
  const tone = STATUS_TONES[status] || 'pending';
  return (
    <span className={`slot-change-status is-${tone}`}>
      <span aria-hidden="true" />
      {status}
    </span>
  );
}
