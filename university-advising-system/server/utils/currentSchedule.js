// Requirements: 31, 137 — which processed schedule is the student's current one when a Summer term exists

const AcademicTerm = require('../models/AcademicTerm');

const SUMMER_TERM_NAME = /^Summer /;

/** The Summer term whose dates contain today, or null. A Summer term is "active" by its dates. */
async function activeSummerTerm(now = new Date()) {
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(now);
  dayEnd.setHours(23, 59, 59, 999);
  return AcademicTerm.findOne({ termType: 'SUMMER', termStart: { $lte: dayEnd }, termEnd: { $gte: dayStart } }).lean();
}

/** Schedules of regular (Winter and Spring) terms: the advising workflow never runs on a Summer schedule. */
const regularScheduleFilter = (studentId) => ({ student: studentId, term: { $not: SUMMER_TERM_NAME } });

/**
 * Req. 137-b — the filter for the student's current schedule: the Summer one while a Summer term is active,
 * otherwise the regular ones, so a Summer schedule never replaces a Winter or Spring schedule early or late.
 */
async function currentScheduleFilter(studentId) {
  const summer = await activeSummerTerm();
  return summer ? { student: studentId, term: summer.name } : regularScheduleFilter(studentId);
}

module.exports = { activeSummerTerm, regularScheduleFilter, currentScheduleFilter };
