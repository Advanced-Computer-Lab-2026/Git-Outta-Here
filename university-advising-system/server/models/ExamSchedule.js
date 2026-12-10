// Requirements: 166–183 — exam schedules (midterms and finals), their published versions, voting and decisions

const mongoose = require('mongoose');
const { EXAM_TYPES, PLACEMENT_KINDS } = require('../constants/examSlots');

// One exam of one course: a midterm, a final, or the second-chance midterm that goes with a final.
// The date is a plain YYYY-MM-DD text, so no time zone can move an exam to another day.
const PlacementSchema = new mongoose.Schema({
  courseCode: { type: String, required: true, trim: true },
  courseName: { type: String, default: '', trim: true },
  kind: { type: String, enum: PLACEMENT_KINDS, required: true },
  date: { type: String, required: true },
  slot: { type: String, required: true },
}, { _id: false });

// A version students and advisors can see: the draft version, then the final version.
const VersionSchema = new mongoose.Schema({
  label: { type: String, enum: ['DRAFT', 'FINAL'], required: true },
  version: { type: Number, required: true },
  publishedAt: { type: Date, required: true },
  publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  placements: { type: [PlacementSchema], default: [] },
}, { _id: false });

const DecisionSchema = new mongoose.Schema({
  courseCode: { type: String, required: true },
  decision: { type: String, enum: ['KEPT', 'CHANGED'], required: true },
  note: { type: String, default: '', trim: true, maxlength: 500 },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  decidedAt: { type: Date, default: Date.now },
}, { _id: false });

const ExamScheduleSchema = new mongoose.Schema({
  term: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', required: true, index: true },
  termName: { type: String, required: true },
  type: { type: String, enum: EXAM_TYPES, required: true },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true },
  // The working copy: only the Coordinator (and, read only, the Administrator) sees it.
  placements: { type: [PlacementSchema], default: [] },
  versions: { type: [VersionSchema], default: [] },
  // Reqs. 173, 174 — a toggle: off, on once until its deadline (closesAt), then closed for good (no second vote).
  voting: {
    status: { type: String, enum: ['NOT_STARTED', 'OPEN', 'CLOSED'], default: 'NOT_STARTED' },
    openedAt: { type: Date, default: null },
    closesAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  decisions: { type: [DecisionSchema], default: [] },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

// A term has at most one Midterms and one Finals schedule.
ExamScheduleSchema.index({ term: 1, type: 1 }, { unique: true });

module.exports = mongoose.model('ExamSchedule', ExamScheduleSchema);
