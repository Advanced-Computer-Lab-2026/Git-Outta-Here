const mongoose = require('mongoose');

// Academic terms, semester codes, registration windows, and active state
const AcademicTermSchema = new mongoose.Schema({
  name: {
    type: String,
    trim: true,
    required: true,
    unique: true,
    set: (value) => {
      if (typeof value !== 'string') return value;
      const match = value.trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
      if (!match) return value.trim();
      const season = match[1].toLowerCase();
      return `${season[0].toUpperCase()}${season.slice(1)} ${match[2]}`;
    },
    validate: {
      validator: (value) => {
        if (typeof value !== 'string') return false;
        const match = value.match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
        return Boolean(match && Number(match[2]) >= 2026);
      },
      message: 'Term name must be a season followed by 2026 or a later year.',
    },
  },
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
