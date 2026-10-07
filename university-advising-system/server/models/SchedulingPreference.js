const mongoose = require('mongoose');

// Student scheduling preferences, day-off preferences, preferred time slots
const SchedulingPreferenceSchema = new mongoose.Schema({
  // Links this preference directly to the Advising Student
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true,
    index: true,
  },
  
  // The academic term this preference is for
  term: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AcademicTerm',
  },
  
  // Status of the preference submission
  status: {
    type: String,
    enum: ['ACTIVE', 'ARCHIVED', 'SUBMITTED'],
    default: 'SUBMITTED',
  },
  
  // Array of strings representing days the student wants off (e.g., ['Saturday', 'Sunday'])
  preferredDaysOff: [{ type: String }],
  
  // Days the student specifically wants to come to campus
  preferredDaysToAttend: [{ type: String }],
  
  // Array of preferred times (e.g., ['Early Morning', 'Late Morning'])
  preferredTimeSlots: [{ type: String }],
  
  // Array of specific group numbers the student prefers (e.g., ['Group 1', 'Group 4'])
  preferredGroups: [{ type: String }],
  
  // Explicit priority ranking (e.g., ["Days Off First", "Morning Slots First"])
  priorityOrder: [{ type: String }], 
  
  // Optional notes left by the student for the advisor
  notes: { type: String }
  
}, { timestamps: true });

module.exports = mongoose.model('SchedulingPreference', SchedulingPreferenceSchema);
