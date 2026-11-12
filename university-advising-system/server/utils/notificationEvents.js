/**
 * Req. 117 — notification vocabulary.
 *
 * `type` is the coarse category stored on the Notification document (and used by
 * the `?type=` filter). `event` is the specific lifecycle transition and lives
 * in `metadata.event`, so the frontend can deep-link without exploding the
 * number of top-level types.
 *
 * Keep this file in sync with the vocabulary documented in models/Notification.js.
 */

const TYPE = Object.freeze({
  SWAP_REQUEST: 'SWAP_REQUEST',
  SLOT_CHANGE: 'SLOT_CHANGE',
  SCHEDULE: 'SCHEDULE',
  EXTRA_HOURS: 'EXTRA_HOURS',
  PAYMENT: 'PAYMENT',
  DEFERRED_CHARGE: 'DEFERRED_CHARGE',
  REFUND: 'REFUND',
  GRADUATION_PLAN: 'GRADUATION_PLAN',
  EXIT_EXAM: 'EXIT_EXAM',
  PROBATION_WARNING: 'PROBATION_WARNING',
});

const EVENT = Object.freeze({
  OPEN: 'OPEN',
  COMPLETED: 'COMPLETED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  READY_FOR_REVIEW: 'READY_FOR_REVIEW',
  PROCESSED: 'PROCESSED',
  REOPENED: 'REOPENED',
  PAID: 'PAID',
  DEFERRED: 'DEFERRED',
  REFUNDED: 'REFUNDED',
  CANCELLED: 'CANCELLED',
  ACCEPTED: 'ACCEPTED',
  WARNING: 'WARNING',
});

/**
 * Which student types may receive each notification type.
 *
 * Req. 117 requires that "only events relevant to the student's type" are sent:
 *  - whole-schedule swaps only exist for normal students;
 *  - advising schedules, slot changes, extra hours, graduation plans and exit
 *    exams only exist for advising students;
 *  - money movements are type-agnostic and are delivered to either type.
 */
const TYPE_AUDIENCE = Object.freeze({
  [TYPE.SWAP_REQUEST]: ['NORMAL'],
  [TYPE.SCHEDULE]: ['ADVISING'],
  [TYPE.SLOT_CHANGE]: ['ADVISING'],
  [TYPE.EXTRA_HOURS]: ['ADVISING'],
  [TYPE.PAYMENT]: ['NORMAL', 'ADVISING'],
  [TYPE.DEFERRED_CHARGE]: ['NORMAL', 'ADVISING'],
  [TYPE.REFUND]: ['NORMAL', 'ADVISING'],
  [TYPE.GRADUATION_PLAN]: ['ADVISING'],
  [TYPE.EXIT_EXAM]: ['ADVISING'],
  [TYPE.PROBATION_WARNING]: ['ADVISING'],
});

module.exports = { TYPE, EVENT, TYPE_AUDIENCE };
