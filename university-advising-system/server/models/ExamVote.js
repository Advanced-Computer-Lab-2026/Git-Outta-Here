// Requirements: 178, 181 — a student's vote on one exam schedule

const mongoose = require('mongoose');

// Two courses whose exams the student wants exchanged, kept in course code order so "A with B" is "B with A".
const SwapSchema = new mongoose.Schema({
  courseA: { type: String, required: true },
  courseB: { type: String, required: true },
}, { _id: false });

// The swaps one student asks for. A vote with no swaps is a withdrawn vote and is deleted.
const ExamVoteSchema = new mongoose.Schema({
  schedule: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamSchedule', required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  swaps: { type: [SwapSchema], default: [] },
}, { timestamps: true });

// One vote per student per schedule (Midterms and Finals are separate schedules, so separate votes).
ExamVoteSchema.index({ schedule: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('ExamVote', ExamVoteSchema);
