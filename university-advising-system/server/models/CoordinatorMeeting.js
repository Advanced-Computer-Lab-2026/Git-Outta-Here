// Requirements: 155, 156, 160 — a meeting the Coordinator asks for with one advisor or one advising student.
// The Coordinator does not set the time: the advisor or student picks one of the Coordinator's open office hour times,
// which books an office hour meeting (models/Meeting.js) linked here as `officeMeeting`.

const mongoose = require('mongoose');

// AWAITING_TIME: asked for, no time picked yet. SCHEDULED: a time is booked. COMPLETED: the outcome is recorded.
const MEETING_STATUSES = ['AWAITING_TIME', 'SCHEDULED', 'COMPLETED'];

// A meeting has exactly one participant, an advisor or a student, so a student is never met together with the
// advisor about their report (Req. 160). `advisor` is always the advisor the meeting is about.
const FlagSnapshotSchema = new mongoose.Schema({
  code: { type: String, required: true },
  value: { type: Number, default: null },
}, { _id: false });

const ImprovementSchema = new mongoose.Schema({
  code: { type: String, required: true },
  before: { type: Number, default: null },
  after: { type: Number, default: null },
  result: { type: String, enum: ['IMPROVED', 'NO_CHANGE', 'WORSE'], required: true },
}, { _id: false });

const CoordinatorMeetingSchema = new mongoose.Schema({
  participantRole: { type: String, enum: ['ADVISOR', 'STUDENT'], required: true },
  participantUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  advisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
  feedback: { type: mongoose.Schema.Types.ObjectId, ref: 'AdvisorFeedback', default: null },
  term: { type: String, trim: true, default: null },
  // Copied from the booked office hour meeting; empty until a time is picked
  scheduledAt: { type: Date, default: null },
  mode: { type: String, enum: ['IN_PERSON', 'ONLINE', null], default: null },
  officeMeeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting', default: null },
  notes: { type: String, trim: true, maxlength: 1000, default: '' },
  // Online meetings: the Google Meet link of the booked office hour meeting
  meetingLink: { type: String, trim: true, default: null },
  status: { type: String, enum: MEETING_STATUSES, default: 'AWAITING_TIME', index: true },
  outcome: { type: String, trim: true, maxlength: 2000, default: '' },
  completedAt: { type: Date, default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Req. 160: the advisor's flag reasons and their values when the meeting was scheduled, compared later
  flagsAtMeeting: { type: [FlagSnapshotSchema], default: [] },
  improvement: { type: [ImprovementSchema], default: undefined },
  improvementNotifiedAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('CoordinatorMeeting', CoordinatorMeetingSchema);
module.exports.MEETING_STATUSES = MEETING_STATUSES;
