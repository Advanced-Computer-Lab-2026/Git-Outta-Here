// Requirements: 57, 58 — scheduling preferences

const mongoose = require('mongoose');

// Student scheduling preferences: desired days off, preferred/avoided days, preferred/avoided time slots, preferred groups, priority order, and notes
const SchedulingPreferenceSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true,
  },
  term: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AcademicTerm',
  },
  status: {
    type: String,
    enum: ['ACTIVE', 'ARCHIVED', 'SUBMITTED'],
    default: 'SUBMITTED',
  },
  preferredDaysOff: [{ type: String }],
  preferredDaysToAttend: [{ type: String }],
  avoidedDays: [{ type: String }],
  preferredTimeSlots: [{ type: String }],
  avoidedTimeRanges: [{ type: String }],
  preferredGroups: [{ type: String }],
  priorityOrder: [{ type: String }],
  notes: { type: String },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

module.exports = mongoose.model('SchedulingPreference', SchedulingPreferenceSchema);
