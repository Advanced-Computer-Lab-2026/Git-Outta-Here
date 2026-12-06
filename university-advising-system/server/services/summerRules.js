// Requirements: 129, 133, 136, 137 — shared Summer term rules: settings, phases, eligibility and price

const mongoose = require('mongoose');
const AcademicTerm = require('../models/AcademicTerm');
const Student = require('../models/Student');
const AcademicRecord = require('../models/AcademicRecord');
const ServiceError = require('../utils/serviceError');
const advisingService = require('./advisingService');

const PRICE_PER_HOUR = Object.freeze({ NEW: 800, REPEATED: 1000 });
const DEFAULT_SEAT_HOLD_MINUTES = 15;
const DEFAULT_MIN_VOTES = 10;
const FAILING_GRADES = new Set(['F', 'FF', 'FAIL']);

const codeOf = (value) => String(value || '').trim().toUpperCase();

const endOfDay = (value) => {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date;
};

/**
 * Req. 129 — checks the Summer settings sent with a term.
 * Returns `{ settings }` (ready to store, notice stamps carried over from `current`) or `{ error }`.
 */
function buildSettings(input, term, current) {
  const merged = { ...(current || {}), ...(input || {}) };
  const dates = {};
  const labels = {
    votingStart: 'Voting start',
    votingEnd: 'Voting deadline',
    registrationDeadline: 'Registration deadline',
  };
  for (const [key, label] of Object.entries(labels)) {
    if (!merged[key]) return { error: `${label} is required for a Summer term` };
    dates[key] = new Date(merged[key]);
    if (Number.isNaN(dates[key].getTime())) return { error: `${label} is not a valid date and time` };
  }
  const minVotes = Number(merged.minVotes ?? DEFAULT_MIN_VOTES);
  if (!Number.isInteger(minVotes) || minVotes < 1) return { error: 'Minimum votes must be a positive whole number' };
  const seatHoldMinutes = Number(merged.seatHoldMinutes ?? DEFAULT_SEAT_HOLD_MINUTES);
  if (!Number.isInteger(seatHoldMinutes) || seatHoldMinutes < 1) {
    return { error: 'Seat hold time must be a positive whole number of minutes' };
  }
  if (dates.votingEnd <= dates.votingStart) return { error: 'The voting deadline must be after voting starts' };
  if (dates.registrationDeadline <= dates.votingEnd) {
    return { error: 'The registration deadline must be after the voting deadline' };
  }
  if (term.termEnd && dates.registrationDeadline > endOfDay(term.termEnd)) {
    return { error: 'The registration deadline cannot be after the term ends' };
  }

  const settings = { ...(current || {}), ...dates, minVotes, seatHoldMinutes };
  // A moved date makes its notices due again.
  const moved = (key) => current?.[key] && new Date(current[key]).getTime() !== dates[key].getTime();
  if (moved('votingStart')) settings.votingOpenNotifiedAt = null;
  if (moved('votingEnd')) Object.assign(settings, { votingReminderSentAt: null, votingEndNotifiedAt: null });
  if (moved('registrationDeadline')) {
    Object.assign(settings, { registrationReminderSentAt: null, registrationEndNotifiedAt: null });
  }
  return { settings };
}

const isConfigured = (term) => Boolean(term && term.termType === 'SUMMER' && term.summer?.votingStart);

/** Where voting stands: UPCOMING, OPEN or CLOSED. */
function votingState(term, now = new Date()) {
  if (now < new Date(term.summer.votingStart)) return 'UPCOMING';
  return now < new Date(term.summer.votingEnd) ? 'OPEN' : 'CLOSED';
}

const registrationDeadlinePassed = (term, now = new Date()) => now >= new Date(term.summer.registrationDeadline);

/** The Summer term students and staff are working on: the earliest configured one that has not ended. */
async function getCurrentSummerTerm(now = new Date()) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const terms = await AcademicTerm.find({ termType: 'SUMMER', termEnd: { $gte: today } }).sort({ termStart: 1 });
  return terms.find(isConfigured) || null;
}

async function requireSummerTerm(termId, session = null) {
  if (!mongoose.Types.ObjectId.isValid(termId)) throw new ServiceError(400, 'A valid Summer term id is required.');
  const term = await AcademicTerm.findById(termId).session(session);
  if (!term) throw new ServiceError(404, 'Academic term not found.');
  if (!isConfigured(term)) {
    throw new ServiceError(400, `${term.name} has no Summer voting and registration settings.`);
  }
  return term;
}

/** The signed-in Advising Student. Summer voting, registration and payment are theirs alone. */
async function requireAdvisingStudent(userId, session = null) {
  const student = await Student.findOne({ user: userId }).session(session);
  if (!student) throw new ServiceError(404, 'Student profile not found.');
  if (student.studentType !== 'ADVISING') {
    throw new ServiceError(403, 'Summer courses are available to advising students only.');
  }
  if (student.enrollmentStatus !== 'ACTIVE') throw new ServiceError(403, 'Your enrolment is not active.');
  return student;
}

/** What the student's transcript says about passed and failed courses. */
async function transcriptOf(studentId, session = null) {
  const records = await AcademicRecord.find({ student: studentId })
    .populate('course', 'courseCode')
    .session(session)
    .lean();
  const passed = advisingService.completedCodesOf(records);
  const failed = new Set(
    records
      .filter((r) => r.course && (r.status === 'FAILED' || FAILING_GRADES.has(r.grade)))
      .map((r) => codeOf(r.course.courseCode))
  );
  return { passed, failed };
}

/**
 * Reqs. 136, 137 — why the student may not vote for or register in a course, or null when they may.
 * The recommended semester is deliberately not a restriction.
 */
function ineligibilityReason(course, student, transcript) {
  const code = codeOf(course.courseCode);
  if (code === codeOf(advisingService.BACHELOR_PROJECT_CODE)) return 'The bachelor project is not a Summer course.';
  if (course.major && course.major !== 'BOTH' && course.major !== student.major) {
    return `${course.courseCode} is not part of the ${student.major} major.`;
  }
  if (transcript.passed.has(code)) return `You already passed ${course.courseCode}.`;
  const unmet = advisingService.unmetPrerequisitesOf(course, transcript.passed)
    .filter((p) => codeOf(p) !== 'X');
  if (unmet.length) return `${course.courseCode} requires ${unmet.join(', ')} first.`;
  return null;
}

function priceOf(course, transcript) {
  const isRepeated = transcript.failed.has(codeOf(course.courseCode));
  const pricePerHour = isRepeated ? PRICE_PER_HOUR.REPEATED : PRICE_PER_HOUR.NEW;
  return { isRepeated, pricePerHour, amount: pricePerHour * course.creditHours };
}

const termSummary = (term, now = new Date()) => ({
  id: term._id,
  name: term.name,
  votingStart: term.summer.votingStart,
  votingEnd: term.summer.votingEnd,
  votingState: votingState(term, now),
  minVotes: term.summer.minVotes,
  registrationDeadline: term.summer.registrationDeadline,
  registrationClosed: registrationDeadlinePassed(term, now),
  seatHoldMinutes: term.summer.seatHoldMinutes,
  maxSummerCreditHours: term.maxSummerCreditHours,
  finalizedAt: term.summer.finalizedAt,
});

module.exports = {
  PRICE_PER_HOUR,
  DEFAULT_SEAT_HOLD_MINUTES,
  DEFAULT_MIN_VOTES,
  buildSettings,
  isConfigured,
  votingState,
  registrationDeadlinePassed,
  getCurrentSummerTerm,
  requireSummerTerm,
  requireAdvisingStudent,
  transcriptOf,
  ineligibilityReason,
  priceOf,
  termSummary,
};
