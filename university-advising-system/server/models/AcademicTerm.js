// Requirements: 16, 17, 118 — academic terms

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
        return Boolean(match && Number(match[2]) >= 2020);
      },
      message: 'Term name must be a season followed by a valid year (e.g. Winter 2026).',
    },
  },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },

  // Term Dates
  termStart: { type: Date, required: true },
  termEnd: { type: Date, required: true },

  // Req. 129 — Summer term support
termType: {
  type: String,
  enum: ['REGULAR', 'SUMMER'],
  default: 'REGULAR',
  required: true,
},
maxSummerCreditHours: {
  type: Number,
  default: null,
  // Only set when termType === 'SUMMER'. Enforced by controller.
},
  // Teaching Dates
  teachingStart: { type: Date, required: true },
  teachingEnd: { type: Date, required: true },

  // Deadlines (Actions blocked after these dates)
  advisingDeadline: { type: Date, required: true },
  scheduleSwapDeadline: { type: Date, required: true },

  // Req. 118 — end-of-term probation evaluation stamp.
  // Set once the term's `termEnd` has passed and every advising student's
  // standing for that term has been recorded. The in-process scheduler only
  // picks up terms where `probationEvaluatedAt` is null, so a term is never
  // evaluated (and never emails) twice.
  probationEvaluatedAt: { type: Date, default: null },
  probationEvaluatedCount: { type: Number, default: 0 },
}, { timestamps: true });
AcademicTermSchema.pre('validate', function (next) {
    if (this.termType === 'SUMMER') {
        if (
            !Number.isInteger(this.maxSummerCreditHours) ||
            this.maxSummerCreditHours <= 0
        ) {
            this.invalidate(
                'maxSummerCreditHours',
                'Summer maximum credit hours must be a positive whole number.'
            );
        }

        if (
            this.teachingStart &&
            this.teachingEnd &&
            this.teachingStart >= this.teachingEnd
        ) {
            this.invalidate(
                'teachingEnd',
                'Summer teaching end must be after teaching start.'
            );
        }
    }

    next();
});

module.exports = mongoose.model('AcademicTerm', AcademicTermSchema);
