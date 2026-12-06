// Requirements: 16, 17, 118, 129, 177 — academic terms

const mongoose = require('mongoose');

// Reqs. 129–148 — the voting and registration settings of a Summer term, and a stamp for every notice that must be
// sent only once.
const SummerSettingsSchema = new mongoose.Schema({
  votingStart: { type: Date, required: true },
  votingEnd: { type: Date, required: true },
  minVotes: { type: Number, required: true, min: 1, default: 10 },
  registrationDeadline: { type: Date, required: true },
  seatHoldMinutes: { type: Number, required: true, min: 1, default: 15 },
  votingOpenNotifiedAt: { type: Date, default: null },
  votingReminderSentAt: { type: Date, default: null },
  votingEndNotifiedAt: { type: Date, default: null },
  registrationOpenNotifiedAt: { type: Date, default: null },
  registrationReminderSentAt: { type: Date, default: null },
  registrationEndNotifiedAt: { type: Date, default: null },
  finalizedAt: { type: Date, default: null },
}, { _id: false });

// Reqs. 177 — the dates by which the Coordinator must publish the draft and the final version of the Midterms and of the
// Finals exam schedule. All optional: a schedule without a date has no deadline.
const ExamDatesSchema = new mongoose.Schema({
  midtermDraft: { type: Date, default: null },
  midtermFinal: { type: Date, default: null },
  finalsDraft: { type: Date, default: null },
  finalsFinal: { type: Date, default: null },
}, { _id: false });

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

  // Req. 129 — Summer term support. `termType` follows the name; the limit and `summer` settings are only set
  // for Summer terms (validated by the term controller).
  termType: { type: String, enum: ['REGULAR', 'SUMMER'], default: 'REGULAR', required: true },
  maxSummerCreditHours: { type: Number, default: null },
  summer: { type: SummerSettingsSchema, default: undefined },
  // Teaching Dates
  teachingStart: { type: Date, required: true },
  teachingEnd: { type: Date, required: true },

  // Deadlines (Actions blocked after these dates)
  advisingDeadline: { type: Date, required: true },
  scheduleSwapDeadline: { type: Date, required: true },

  // Req. 177 — exam schedule submission dates (draft and final version, Midterms and Finals).
  examDates: { type: ExamDatesSchema, default: undefined },

  // Req. 118 — end-of-term probation evaluation stamp.
  // Set once the term's `termEnd` has passed and every advising student's
  // standing for that term has been recorded. The in-process scheduler only
  // picks up terms where `probationEvaluatedAt` is null, so a term is never
  // evaluated (and never emails) twice.
  probationEvaluatedAt: { type: Date, default: null },
  probationEvaluatedCount: { type: Number, default: 0 },
}, { timestamps: true });
AcademicTermSchema.pre('validate', function checkSummer(next) {
  if (this.termType === 'SUMMER') {
    if (!Number.isInteger(this.maxSummerCreditHours) || this.maxSummerCreditHours <= 0) {
      this.invalidate('maxSummerCreditHours', 'Summer maximum credit hours must be a positive whole number.');
    }
    if (this.teachingStart && this.teachingEnd && this.teachingStart >= this.teachingEnd) {
      this.invalidate('teachingEnd', 'Summer teaching end must be after teaching start.');
    }
  }
  next();
});

module.exports = mongoose.model('AcademicTerm', AcademicTermSchema);
