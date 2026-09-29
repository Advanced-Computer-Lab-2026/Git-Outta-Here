const mongoose = require('mongoose');

// Approved graduation roadmap mapping remaining required semesters and credits
const GraduationPlanSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('GraduationPlan', GraduationPlanSchema);
