// Requirements: 130, 132, 136 — Summer course votes

const mongoose = require('mongoose');

// One document per student per Summer term. The candidate courses are the term's course offerings, so a vote only
// stores the courses the student chose. Withdrawing a vote removes the document.
const SummerVoteSchema = new mongoose.Schema(
  {
    term: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicTerm', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    courses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }],
  },
  { timestamps: true }
);

SummerVoteSchema.index({ term: 1, student: 1 }, { unique: true });

module.exports = mongoose.model('SummerVote', SummerVoteSchema);
