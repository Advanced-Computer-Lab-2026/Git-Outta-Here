// Requirements: 168, 169, 173 — a student's vote on one exam schedule

const mongoose = require('mongoose');

// The courses the student wants the exam moved for. A vote with no courses is a withdrawn vote and is deleted.
const ExamVoteSchema = new mongoose.Schema({
  schedule: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamSchedule', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  courses: { type: [String], default: [] },
}, { timestamps: true });

// One vote per student per schedule (Midterms and Finals are separate schedules, so separate votes).
ExamVoteSchema.index({ schedule: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('ExamVote', ExamVoteSchema);
