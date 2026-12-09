// Requirements: 6, 38, 41, 95 — status values taken verbatim from requirements.xlsx

const NORMAL_WORKFLOW_STATUSES = [
  'Schedule Assigned',
  'Swap Request Open',
  'Swap Completed',
  'Swap Withdrawn',
  'Swap Expired',
];

const ADVISING_WORKFLOW_STATUSES = [
  'Not Started',
  'Draft',
  'Ready for Student Review',
  'Change Request Pending',
  'Pending Approval',
  'Awaiting Payment Choice',
  'Deferred to Next Installment',
  'Ready to Process',
  'Processed',
  'Reopened',
];

const ALL_WORKFLOW_STATUSES = [...NORMAL_WORKFLOW_STATUSES, ...ADVISING_WORKFLOW_STATUSES];

const SWAP_STATUSES = ['Open', 'Completed', 'Withdrawn', 'Expired'];

const SLOT_CHANGE_STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn'];

const SETTLEMENT_STATUSES = [
  'Awaiting Payment Choice',
  'Paid',
  'Deferred to Next Installment',
  'Failed',
  'Cancelled',
  'Refunded',
];

// Status of a stored draft / processed schedule document (subset of the advising workflow statuses).
const SCHEDULE_STATUSES = [
  'Draft',
  'Ready for Student Review',
  'Ready to Process',
  'Processed',
  'Reopened',
];

// Reqs. 137–140: a Summer course registration. Pending_Payment and Paid hold a seat; Waitlisted holds none.
const SUMMER_REGISTRATION_STATUSES = ['Waitlisted', 'Pending_Payment', 'Paid', 'Expired', 'Cancelled', 'Refunded'];
const SUMMER_SEAT_STATUSES = ['Pending_Payment', 'Paid'];
const SUMMER_ACTIVE_STATUSES = ['Waitlisted', ...SUMMER_SEAT_STATUSES];

// Reqs. 149–151: a published office hour time. Held is only found on data from when a reschedule waited for approval.
const OFFICE_SLOT_STATUSES = ['Open', 'Held', 'Booked', 'Withdrawn'];
const MEETING_STATUSES = ['Scheduled', 'Cancelled'];
const MEETING_MODES = ['online', 'in_person'];
// Req. 154
const MEETING_ATTENDANCE = ['Attended', 'No-show'];
// Reqs. 184–189. Old actions only: 'Done' is shown as Completed and 'Meeting Booked' as Under Review.
const FOLLOW_UP_STATUSES = ['Open', 'Under Review', 'Completed', 'Rejected', 'Needs Meeting', 'Meeting Booked', 'Done'];
// Req. 151
const CHANGE_REQUEST_TYPES = ['RESCHEDULE', 'SWITCH'];

module.exports = {
  OFFICE_SLOT_STATUSES,
  MEETING_STATUSES,
  MEETING_MODES,
  MEETING_ATTENDANCE,
  FOLLOW_UP_STATUSES,
  CHANGE_REQUEST_TYPES,
  SUMMER_REGISTRATION_STATUSES,
  SUMMER_SEAT_STATUSES,
  SUMMER_ACTIVE_STATUSES,
  NORMAL_WORKFLOW_STATUSES,
  ADVISING_WORKFLOW_STATUSES,
  ALL_WORKFLOW_STATUSES,
  SWAP_STATUSES,
  SLOT_CHANGE_STATUSES,
  SETTLEMENT_STATUSES,
  SCHEDULE_STATUSES,
};
