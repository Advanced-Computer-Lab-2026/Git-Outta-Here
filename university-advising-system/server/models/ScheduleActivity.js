// Requirements: none — placeholder schema

const mongoose = require('mongoose');

// Audit trail record for every schedule change, swap, and advisor override
const ScheduleActivitySchema = new mongoose.Schema({
  name: { type: String, trim: true },
  status: { type: String, default: 'ACTIVE' },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('ScheduleActivity', ScheduleActivitySchema);
