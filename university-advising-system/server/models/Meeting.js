// Requirements: 150–155 — booked meetings, their changes and their records

const mongoose = require('mongoose');
const {
  MEETING_STATUSES, MEETING_MODES, MEETING_ATTENDANCE, FOLLOW_UP_STATUSES, CHANGE_REQUEST_TYPES,
} = require('../constants/statuses');

const ref = (model, extra = {}) => ({ type: mongoose.Schema.Types.ObjectId, ref: model, ...extra });

// Req. 151 — the one change waiting for the other side's answer.
const ChangeRequestSchema = new mongoose.Schema(
  {
    type: { type: String, enum: CHANGE_REQUEST_TYPES, required: true },
    requestedBy: ref('User', { required: true }),
    // Reschedule only: the held time.
    slot: ref('OfficeHourSlot', { default: null }),
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    mode: { type: String, enum: MEETING_MODES, required: true },
    location: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// Req. 154 — a follow-up action for the person who booked the meeting. Reqs. 184–188: submitted, then reviewed.
const FollowUpSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true, maxlength: 500 },
  dueDate: { type: String, default: null }, // 'YYYY-MM-DD'
  status: { type: String, enum: FOLLOW_UP_STATUSES, default: 'Open' },
  note: { type: String, default: '' }, // from whoever submitted it
  submittedAt: { type: Date, default: null },
  feedback: { type: String, default: '' }, // from the reviewer
  reviewedAt: { type: Date, default: null },
  linkedMeeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting', default: null }, // Req. 189 — its discussion
  // Req. 190 — reminders already sent, so each goes out once per person and due date.
  reminders: { type: [{ _id: false, user: mongoose.Schema.Types.ObjectId, days: Number, dueDate: String }], default: [] },
});

const MeetingSchema = new mongoose.Schema(
  {
    slot: ref('OfficeHourSlot', { required: true }),
    // The advisor or coordinator who published the time.
    host: ref('User', { required: true }),
    hostRole: { type: String, enum: ['ADVISOR', 'COORDINATOR'], required: true },
    // Who booked it: an advising student with their advisor, or an advisor with a coordinator.
    guest: ref('User', { required: true }),
    guestRole: { type: String, enum: ['STUDENT', 'ADVISOR'], required: true },
    student: ref('Student', { default: null }),
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    mode: { type: String, enum: MEETING_MODES, required: true },
    location: { type: String, default: '' },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: MEETING_STATUSES, default: 'Scheduled' },
    // Only set on meetings saved when changes waited for approval; the meeting jobs clear it.
    changeRequest: { type: ChangeRequestSchema, default: null },

    cancelledBy: ref('User', { default: null }),
    cancelReason: { type: String, default: '' },
    cancelledAt: { type: Date, default: null },

    // Req. 154 — attendance and notes are staff only; follow-ups are also shown to whoever booked.
    attendance: { type: String, enum: [...MEETING_ATTENDANCE, null], default: null },
    notes: { type: String, default: '', maxlength: 4000 },
    followUps: { type: [FollowUpSchema], default: [] },

    // Reqs. 150, 153 — Google Calendar. `meetStatus` is Pending until an online meeting has its link.
    meetLink: { type: String, default: null },
    meetStatus: { type: String, enum: ['None', 'Pending', 'Ready'], default: 'None' },
    calendarEvents: [{ _id: false, user: ref('User'), eventId: String }],
    calendarPending: { type: Boolean, default: false },
    calendarAttempts: { type: Number, default: 0 },
    // Bumped on every change, so a downloaded calendar file replaces the older one.
    revision: { type: Number, default: 0 },

    // Req. 152 — a reminder whose time had already passed when the meeting time was set is not sent.
    timeSetAt: { type: Date, default: Date.now },
    reminders: [{ _id: false, user: ref('User'), minutes: Number }],

    history: [{ _id: false, action: String, by: ref('User', { default: null }), at: { type: Date, default: Date.now }, detail: String }],
  },
  { timestamps: true }
);

MeetingSchema.index({ host: 1, startsAt: 1 });
MeetingSchema.index({ guest: 1, startsAt: 1 });
MeetingSchema.index({ status: 1, startsAt: 1 });
MeetingSchema.index({ student: 1 });

module.exports = mongoose.model('Meeting', MeetingSchema);
