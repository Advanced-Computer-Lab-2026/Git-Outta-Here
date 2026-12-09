// Requirements: none — the automatically recorded history of every change to an exam schedule

const mongoose = require('mongoose');

const PlaceSchema = new mongoose.Schema({
  date: { type: String, default: null },
  slot: { type: String, default: null },
}, { _id: false });

const ACTIONS = [
  'CREATED', 'PERIOD_CHANGED', 'PLACED', 'MOVED', 'SWAPPED', 'CLEARED',
  'DRAFT_PUBLISHED', 'FINAL_PUBLISHED', 'VOTING_OPENED', 'VOTING_CLOSED', 'DECISION',
];

const ExamScheduleLogSchema = new mongoose.Schema({
  schedule: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamSchedule', required: true, index: true },
  termName: { type: String, required: true },
  examType: { type: String, enum: ['MIDTERM', 'FINAL'], required: true },
  action: { type: String, enum: ACTIONS, required: true, index: true },
  courseCode: { type: String, default: null },
  before: { type: PlaceSchema, default: null },
  after: { type: PlaceSchema, default: null },
  version: { type: Number, default: null },
  note: { type: String, default: '' },
  actor: {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    fullName: { type: String, default: '' },
    email: { type: String, default: '' },
    role: { type: String, default: '' },
  },
}, { timestamps: { createdAt: true, updatedAt: false } });

ExamScheduleLogSchema.statics.ACTIONS = ACTIONS;

module.exports = mongoose.model('ExamScheduleLog', ExamScheduleLogSchema);
