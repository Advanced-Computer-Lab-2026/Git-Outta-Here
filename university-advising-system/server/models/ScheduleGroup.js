// Requirements: 30 — standard schedule groups

const mongoose = require('mongoose');

// Cohort schedule groups for synchronized student class assignment
const ScheduleGroupSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('ScheduleGroup', ScheduleGroupSchema);
