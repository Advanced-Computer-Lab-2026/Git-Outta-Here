// Requirements: 155, 156, 160 — a meeting the Coordinator schedules with one advisor or one advising student

const mongoose = require('mongoose');

const MEETING_STATUSES = ['PENDING', 'TIME_PROPOSED', 'CONFIRMED', 'COMPLETED'];

// A meeting has exactly one participant, an advisor or a student, so a student is never met together with the
// advisor about their feedback (Req. 155). `advisor` is always the advisor the meeting is about.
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
  scheduledAt: { type: Date, required: true },
  mode: { type: String, enum: ['IN_PERSON', 'ONLINE'], required: true },
  notes: { type: String, trim: true, maxlength: 1000, default: '' },
  // Online meetings: the Google Meet link and the Coordinator's Google Calendar event that holds it
  meetingLink: { type: String, trim: true, default: null },
  googleEventId: { type: String, default: null },
  status: { type: String, enum: MEETING_STATUSES, default: 'PENDING', index: true },
  proposedAt: { type: Date, default: null },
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
