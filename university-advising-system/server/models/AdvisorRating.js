// Requirements: 153, 157 — an advising student's once-per-term rating of their assigned advisor

const mongoose = require('mongoose');

const score = { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger };

// One rating per student per term (Req. 153). The student is stored only to enforce that rule; it is never
// returned to anyone with the rating, so ratings stay anonymous.
const AdvisorRatingSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  advisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor', required: true, index: true },
  term: { type: String, required: true, trim: true, index: true },
  responsiveness: score,
  helpfulness: score,
  clarity: score,
  attitude: score,
  comment: { type: String, trim: true, maxlength: 1000, default: '' },
}, { timestamps: true });

AdvisorRatingSchema.index({ student: 1, term: 1 }, { unique: true });

module.exports = mongoose.model('AdvisorRating', AdvisorRatingSchema);
