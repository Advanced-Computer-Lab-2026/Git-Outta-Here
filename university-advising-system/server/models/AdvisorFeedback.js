// Requirements: 159, 160 — a problem report about an advising student's advisor

const mongoose = require('mongoose');

// Every entry is a problem report. `kind` stays so older entries of another kind are never listed.
const FEEDBACK_KINDS = ['PROBLEM'];
const PROBLEM_CATEGORIES = ['UNRESPONSIVE', 'DISRESPECTFUL', 'INCORRECT_ADVICE', 'OTHER'];

// Only the Coordinator sees who submitted it (Req. 159), and only the Coordinator sees whether it was reviewed (Req. 160).
const AdvisorFeedbackSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  advisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor', required: true, index: true },
  term: { type: String, trim: true, default: null },
  kind: { type: String, enum: FEEDBACK_KINDS, default: 'PROBLEM' },
  category: { type: String, enum: PROBLEM_CATEGORIES, required: true },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  reviewed: { type: Boolean, default: false, index: true },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('AdvisorFeedback', AdvisorFeedbackSchema);
module.exports.FEEDBACK_KINDS = FEEDBACK_KINDS;
module.exports.PROBLEM_CATEGORIES = PROBLEM_CATEGORIES;
