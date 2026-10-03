const mongoose = require('mongoose');

// Student scheduling preferences, day-off preferences, preferred time slots
const SchedulingPreferenceSchema = new mongoose.Schema({
  // name: { type: String, trim: true },
  // status: { type: String, default: 'ACTIVE' },
  // metadata: { type: mongoose.Schema.Types.Mixed },
  student: {type: mongoose.Schema.Types.ObjectId,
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
    default: 'ACTIVE',
  },
  // Preferred days off (e.g., ['Saturday', 'Thursday'])
  preferredDaysOff: [{ type: String }],
  // Preferred time slots (e.g., ['SLOT_1', 'SLOT_2'])
  preferredTimeSlots: [{ type: String }],
  // Dynamic metadata storing explicit priority ranking, custom notes, etc.
  metadata: {
    priorityOrder: [{ type: String }], // e.g., ["Days Off First", "Morning Slots First"]
    notes: { type: String },
    type: mongoose.Schema.Types.Mixed,
  }
}, { timestamps: true });

module.exports = mongoose.model('SchedulingPreference', SchedulingPreferenceSchema);
