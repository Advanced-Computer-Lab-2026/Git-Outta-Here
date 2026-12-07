// Requirements: 154, 155, 159 — positive feedback or a problem report about an advising student's advisor

const mongoose = require('mongoose');

const FEEDBACK_KINDS = ['POSITIVE', 'PROBLEM'];
const PROBLEM_CATEGORIES = ['UNRESPONSIVE', 'DISRESPECTFUL', 'INCORRECT_ADVICE', 'OTHER'];

// Only the Coordinator sees who submitted it (Req. 154), and only the Coordinator sees whether it was reviewed or
// flagged (Req. 155).
const AdvisorFeedbackSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
  advisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor', required: true, index: true },
  term: { type: String, trim: true, default: null },
  kind: { type: String, enum: FEEDBACK_KINDS, required: true },
  category: { type: String, enum: [...PROBLEM_CATEGORIES, null], default: null },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  reviewed: { type: Boolean, default: false, index: true },
  reviewedAt: { type: Date, default: null },
  flagged: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('AdvisorFeedback', AdvisorFeedbackSchema);
module.exports.FEEDBACK_KINDS = FEEDBACK_KINDS;
module.exports.PROBLEM_CATEGORIES = PROBLEM_CATEGORIES;
