// Requirements: 5, 117–121 — notifications

const mongoose = require('mongoose');

// User-facing notifications. Every notification belongs to exactly one recipient.
//
// NOTE: this is not an audit log — that is ScheduleActivity.
// Notifications are user-visible, mutable (read/unread), and are fanned out
// by senders at write time (see notificationService.create).
//
// `type` vocabulary (extend as new senders land — Reqs 117/119/120/121):
//   SWAP_REQUEST | SLOT_CHANGE | EXTRA_HOURS | GRADUATION_PLAN
//   EXIT_EXAM | MANDATORY_REMOVAL | PAYMENT | REFUND | SCHEDULE
//   ADVISOR_ASSIGNED | PROBATION_WARNING
//   SUMMER_VOTING | SUMMER_REGISTRATION | SUMMER_PAYMENT (Reqs 131, 134, 140–148)
//   MEETING (Reqs 150–154)
//
// Req. 119 reuses SLOT_CHANGE for advisor-facing events:
//   metadata.event = SUBMITTED | WITHDRAWN (recipient = assigned advisor)
//   metadata.event = APPROVED  | REJECTED  (recipient = advising student)
//
// Req. 120 reuses the domain types for coordinator-facing action requests:
//   GRADUATION_PLAN / SUBMITTED, EXIT_EXAM / SUBMITTED,
//   MANDATORY_REMOVAL / SUBMITTED, EXTRA_HOURS / SUBMITTED,
//   REFUND / REVERSAL_REQUESTED (cancelled settled request awaiting reversal).
// Req. 121 adds the advisor/coordinator-facing advising-deadline reminder:
//   ADVISOR_DEADLINE_REMINDER / REMINDER (assigned schedule still open before
//   the term's advising deadline; delivered by the advising reminder scheduler).
const RelatedEntitySchema = new mongoose.Schema({
  kind: { type: String, default: null },
  id:   { type: mongoose.Schema.Types.ObjectId, default: null },
}, { _id: false });

const NotificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  type:     { type: String, required: true },
  title:    { type: String, required: true, trim: true },
  message:  { type: String, required: true, trim: true },
  isRead:   { type: Boolean, default: false, index: true },
  readAt:   { type: Date, default: null },
  relatedEntity: { type: RelatedEntitySchema, default: null },

  // Retained from the previous schema; free-form for future senders.
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

// Primary read pattern: "my unread notifications, newest first".
NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', NotificationSchema);