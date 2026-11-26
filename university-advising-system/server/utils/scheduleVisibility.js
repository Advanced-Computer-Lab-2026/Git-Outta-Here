// Requirements: 16, 17, 31, 32, 80 — an advising schedule not processed by the advising deadline is hidden from the student

const AcademicTerm = require('../models/AcademicTerm');

const termQuery = (term) => (/^[0-9a-fA-F]{24}$/.test(String(term)) ? { _id: term } : { name: term });

/** True when the advising deadline of the named term (name or id) has passed. An unknown term never closes. */
async function isTermPastAdvisingDeadline(term, now = new Date()) {
  if (!term) return false;
  const doc = await AcademicTerm.findOne(termQuery(term)).select('advisingDeadline').lean();
  if (!doc || !doc.advisingDeadline) return false;
  return new Date(doc.advisingDeadline).getTime() <= new Date(now).getTime();
}

/**
 * True when the student must no longer see this schedule: it was never processed (Draft, Ready for Student Review,
 * Ready to Process, Reopened) and its term's advising deadline has passed. The documents are kept; staff still see
 * them read-only. A processed schedule is never hidden.
 */
async function isHiddenFromStudent(schedule, now = new Date()) {
  if (!schedule || schedule.scheduleStatus === 'Processed') return false;
  return isTermPastAdvisingDeadline(schedule.term, now);
}

module.exports = { isTermPastAdvisingDeadline, isHiddenFromStudent };
