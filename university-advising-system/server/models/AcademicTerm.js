const mongoose = require('mongoose');

// Academic terms, semester codes, registration windows, and active state
const AcademicTermSchema = new mongoose.Schema({
  name: { type: String, trim: true, required: true },
  status: { type: String, default: 'ACTIVE' },

  // Term Dates
  termStart: { type: Date, required: true },
  termEnd: { type: Date, required: true },

  // Teaching Dates
  teachingStart: { type: Date, required: true },
  teachingEnd: { type: Date, required: true },

  // Deadlines (Actions blocked after these dates)
  advisingDeadline: { type: Date, required: true },
  scheduleSwapDeadline: { type: Date, required: true },
}, { timestamps: true });

module.exports = mongoose.model('AcademicTerm', AcademicTermSchema);
