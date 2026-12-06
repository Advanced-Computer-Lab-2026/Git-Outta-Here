// Requirements: 117–121, 131, 134, 140–148 — notification type and event catalogue

/**
 * Reqs 117 / 119 / 120 / 121 — notification vocabulary.
 *
 * `type` is the coarse category stored on the Notification document (and used by
 * the `?type=` filter). `event` is the specific lifecycle transition and lives
 * in `metadata.event`, so the frontend can deep-link without exploding the
 * number of top-level types.
 *
 * `TYPE_AUDIENCE` gates student recipients only. Req. 119 advisor events
 * (`ADVISOR_ASSIGNED`, and `SLOT_CHANGE / SUBMITTED|WITHDRAWN`) are delivered
 * with `notificationService.notifyAdvisor`. Req. 120 coordinator events reuse
 * the same domain types with coordinator-specific events and are delivered with
 * `notificationService.notifyCoordinators`. Req. 121 advisor/coordinator
 * deadline reminders reuse the advisor-facing dispatch path.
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
  MANDATORY_REMOVAL: 'MANDATORY_REMOVAL',
  // Reqs. 131, 134, 140–148 — Summer term: voting, registration (seats, requests, cancellations) and payment.
  SUMMER_VOTING: 'SUMMER_VOTING',
  SUMMER_REGISTRATION: 'SUMMER_REGISTRATION',
  SUMMER_PAYMENT: 'SUMMER_PAYMENT',
  // Reqs. 150–154 — office hour and coordinator meetings.
  MEETING: 'MEETING',
  // Reqs. 171, 172, 176 — exam schedules: voting started, voting ended and the final schedule published, sent to
  // every active student, advisor, coordinator and administrator.
  EXAM_SCHEDULE: 'EXAM_SCHEDULE',
  // Advisor-facing events (Req. 119). Delivered with `notifyAdvisor`, never
  // through the student `TYPE_AUDIENCE` gate.
  ADVISOR_ASSIGNED: 'ADVISOR_ASSIGNED',
  PROBATION_WARNING: 'PROBATION_WARNING',
  // Req. 121 — advisor/coordinator reminder for an assigned advising schedule
  // that remains open before the term's advising deadline. Delivered with
  // `notifyAdvisor` (assigned advisor) or `notifyCoordinators`; never through
  // the student `TYPE_AUDIENCE` gate.
  ADVISOR_DEADLINE_REMINDER: 'ADVISOR_DEADLINE_REMINDER',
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
  // Req. 119 — advisor lifecycle events.
  ASSIGNED: 'ASSIGNED',
  SUBMITTED: 'SUBMITTED',
  WITHDRAWN: 'WITHDRAWN',
  // Req. 120 — a settled extra-hours request was cancelled and now needs a
  // coordinator to refund the wallet or cancel the deferred charge.
  REVERSAL_REQUESTED: 'REVERSAL_REQUESTED',
  // Req. 121 — advising-deadline reminder for an assigned schedule that remains
  // open before the advising deadline.
  REMINDER: 'REMINDER',
  // Reqs. 150–154 — meeting lifecycle events.
  BOOKED: 'BOOKED',
  CHANGE_REQUESTED: 'CHANGE_REQUESTED',
  DECLINED: 'DECLINED',
  FOLLOW_UP: 'FOLLOW_UP',
  // Reqs. 171, 172, 176 — exam schedule events.
  CLOSED: 'CLOSED',
  PUBLISHED: 'PUBLISHED',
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
  [TYPE.MANDATORY_REMOVAL]: ['ADVISING'],
  [TYPE.SUMMER_VOTING]: ['ADVISING'],
  [TYPE.SUMMER_REGISTRATION]: ['ADVISING'],
  [TYPE.SUMMER_PAYMENT]: ['ADVISING'],
  // Req. 119 — advisor-only type: an empty audience guarantees that even an
  // accidental `notifyStudent` call cannot deliver it to a student.
  [TYPE.ADVISOR_ASSIGNED]: [],
  [TYPE.PROBATION_WARNING]: ['ADVISING'],
  [TYPE.MEETING]: ['ADVISING'],
  // Reqs. 171, 172, 176 — every student, normal or advising, hears about the exam schedule.
  [TYPE.EXAM_SCHEDULE]: ['NORMAL', 'ADVISING'],
  // Req. 121 — advisor/coordinator-only type: an empty audience guarantees that
  // even an accidental `notifyStudent` call cannot deliver a deadline reminder
  // to a student. Advisor delivery goes through `notifyAdvisor` and coordinator
  // delivery through `notifyCoordinators`, both of which bypass this map.
  [TYPE.ADVISOR_DEADLINE_REMINDER]: [],
});

module.exports = { TYPE, EVENT, TYPE_AUDIENCE };
