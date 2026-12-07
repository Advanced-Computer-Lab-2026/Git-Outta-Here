// Requirements: 62–82 — advising draft schedules


const mongoose = require('mongoose');
const { SCHEDULE_STATUSES } = require('../constants/statuses');

const SlotSchema = new mongoose.Schema({
  // Reqs 76, 77, 78 — Direct reference to CourseSlot is required to atomically increment/decrement
  // assignedCount on seat reservation, swap, or removal, preventing overbooking.
  slotId:        { type: mongoose.Schema.Types.ObjectId, ref: 'CourseSlot' },
  courseCode:    String,
  courseName:    String,
  componentType: { type: String, enum: ['lecture','tutorial','lab','bachelor project'] },
  groupNumber:   mongoose.Schema.Types.Mixed,
  day:           String,
  startTime:     String,
  endTime:       String,
  room:          String,
  instructor:    String,
}, { _id: false });

// Reqs 71, 72, 73, 74 — Sub-schema to track courses added to the draft schedule.
// Needed so advisors can select courses (Req 71), remove them (Req 72), calculate credit hour
// consumption (Req 73), and persist partial progress before selecting specific slots (Req 74).
const DraftCourseSchema = new mongoose.Schema({
  course:      { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  courseCode:  { type: String, required: true },
  courseName:  { type: String },
  creditHours: { type: Number, default: 0 },
  isMandatory: { type: Boolean, default: false },
  // Added automatically because the student paid for (or deferred) it as extra hours. It uses the
  // extra hours, and it leaves the draft only through the extra-hours cancel and refund.
  fromExtraHours: { type: Boolean, default: false }
}, { _id: false });

const DraftScheduleSchema = new mongoose.Schema({
  student:        { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  term:           { type: String, required: true },
  // Reqs 71, 73, 74 — Holds courses chosen for this term's draft schedule
  courses:        { type: [DraftCourseSchema], default: [] },
  slots:          [SlotSchema],
  // Reqs 80, 81, 82 — Track schedule version for processing and reopening audit history
  version:        { type: Number, default: 1 },
  status:         { type: String, enum: SCHEDULE_STATUSES, default: 'Draft' },
  // Req. 158: when the schedule first reached Ready for Student Review (kept when it is later reopened)
  sentForReviewAt: { type: Date, default: null },
  // Req. 60 — whether the bachelor project is planned for this draft and in which term (Winter or Spring).
  // Decided before mandatory courses so the 2 core + 2 humanities limit can be shown while courses are chosen.
  bachelorDecision: {
    takeProject: { type: Boolean, default: false },
    projectTerm: { type: String, default: null },
    decidedAt:   { type: Date, default: null },
    decidedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  // The draft as it stood when it was last saved on purpose: Save draft, Mark ready for review or Process.
  // Builder edits write courses/slots above as they are made; this copy changes only on those actions.
  // The administrator's read-only view of an advising draft shows this copy, not the work in progress.
  savedCopy: {
    courses: { type: [DraftCourseSchema], default: undefined },
    slots:   { type: [SlotSchema], default: undefined },
    savedAt: { type: Date, default: null },
    savedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
}, { timestamps: true });

// Ensure a student has only one active draft per term
DraftScheduleSchema.index({ student: 1, term: 1 }, { unique: true });

module.exports = mongoose.model('DraftSchedule', DraftScheduleSchema);
