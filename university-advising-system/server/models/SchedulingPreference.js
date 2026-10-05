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
  
  // The academic term this preference is for (e.g., Winter 2026)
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
  preferredDaysOff: [{ 
    type: String 
  }],
  
  // Array of days the student specifically wants to avoid, if they can't get the whole day off
  avoidedDays: [{ 
    type: String 
  }],
  
  // Array of preferred times (e.g., ['Morning', 'Afternoon'] or specific slots ['SLOT_1'])
  preferredTimeSlots: [{ 
    type: String 
  }],
  
  // Array of time ranges the student wants to avoid (e.g., ['Night', 'Early Morning'])
  avoidedTimeRanges: [{ 
    type: String 
  }],
  
  // Array of specific group numbers the student prefers (e.g., ['Group 1', 'Group 4'])
  preferredGroups: [{ 
    type: String 
  }],
  
  // Dynamic metadata storing explicit priority ranking, custom notes, and avoiding overlapping rules
  metadata: {
    priorityOrder: [{ type: String }], // e.g., ["Days Off First", "Morning Slots First"]
    preferredDaysToAttend: [{ type: String }], // Days the student specifically wants to come to campus
    notes: { type: String },           // Optional notes left by the student for the advisor
  }
}, { timestamps: true });

module.exports = mongoose.model('SchedulingPreference', SchedulingPreferenceSchema);
