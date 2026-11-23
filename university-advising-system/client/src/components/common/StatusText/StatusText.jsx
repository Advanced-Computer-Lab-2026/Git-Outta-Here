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

// Colour of a student's workflow status (Requirement 6), the same families the students list uses:
// done = green, waiting on someone = olive, over or sent back = red, not started or in draft = grey.
const WORKFLOW_TONES = {
  'Schedule Assigned': 'active',
  'Swap Completed': 'active',
  Processed: 'active',
  'Swap Request Open': 'pending',
  'Ready for Student Review': 'pending',
  'Change Request Pending': 'pending',
  'Pending Approval': 'pending',
  'Awaiting Payment Choice': 'pending',
  'Ready to Process': 'pending',
  'Swap Withdrawn': 'danger',
  'Swap Expired': 'danger',
  Reopened: 'danger',
  'Not Started': 'muted',
  Draft: 'muted',
  'Deferred to Next Installment': 'muted',
};

export const workflowStatusTone = (status) => WORKFLOW_TONES[status] || 'muted';
