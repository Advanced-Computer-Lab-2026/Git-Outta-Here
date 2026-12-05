// Req. 83 — how many extra credit hours may still be requested for a student in a term. The one place this rule is
// worked out: submitting a request, approving it and both client pages use it.
//
//   Probation students                     0
//   Not graduating within one year         at most 3 hours above the standard allowance, and never past 34 in total
//   Graduating within one year             up to 34 in total
//
// Hours already "held" by the student's other requests of the term count against both limits. With the bachelor
// project planned for the term, its own course limits apply instead of these hour limits (Req. 60).

const mongoose = require('mongoose');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const AcademicTerm = require('../models/AcademicTerm');
const DraftSchedule = require('../models/DraftSchedule');
const GraduationPlan = require('../models/GraduationPlan');
const advisingService = require('./advisingService');

const TOTAL_HOURS_MAXIMUM = 34;
const EXTRA_HOURS_WHEN_NOT_GRADUATING = 3;
const FIRST_GRADUATING_SEMESTER = 9;

// Requests that are decided and still hold their hours: approved and not reversed (awaiting payment, failed, paid or
// deferred), or cancelled while the payment or deferral waits for the coordinator's reversal.
// A Summer add course request (Req. 142) is never an extra-hours holding.
const REGULAR = { isSummer: { $ne: true } };
const DECIDED_HOLDING = [
  { ...REGULAR, status: 'APPROVED', settlementStatus: { $nin: ['Refunded', 'Cancelled'] } },
  { ...REGULAR, status: 'CANCELLED', settlementStatus: { $in: ['Paid', 'Deferred to Next Installment'] } },
];
// A pending request holds its hours too. Rejected, withdrawn and reversed requests hold nothing.
const HOLDING = [{ ...REGULAR, status: 'PENDING' }, ...DECIDED_HOLDING];

/** The student's draft of the term and whether the bachelor project is planned in it. */
async function findBachelorPlan(studentId, termId) {
  const term = mongoose.Types.ObjectId.isValid(termId)
    ? await AcademicTerm.findById(termId).select('name').lean()
    : await AcademicTerm.findOne({ name: termId }).select('name').lean();
  const draft = term
    ? await DraftSchedule.findOne({ student: studentId, term: { $in: [term.name, String(term._id)] } }).lean()
    : null;
  return { draft, planned: Boolean(advisingService.isBachelorPlannedFor(draft, term?.name)) };
}

/** Semester 9 or higher, or a graduation plan the Coordinator accepted (Req. 113). */
async function isGraduatingWithinOneYear(student) {
  if ((student.currentSemester || 0) >= FIRST_GRADUATING_SEMESTER) return true;
  return Boolean(await GraduationPlan.exists({ student: student._id, status: 'ACCEPTED' }));
}

/**
 * @param student   the Student document
 * @param termId    the academic term of the request
 * @param options.decidingRequestId  when a pending request is being decided: it is left out, and only the other
 *                                   decided requests count (another pending one holds nothing until it is approved)
 * @returns {{ standardAllowance, heldHours, graduatingWithinOneYear, probation, bachelorPlanned, maxNewHours }}
 *          maxNewHours is null when the bachelor project's course limits apply instead of an hour limit.
 */
async function getExtraHoursLimit(student, termId, { decidingRequestId } = {}) {
  const filter = { student: student._id, term: termId, $or: decidingRequestId ? DECIDED_HOLDING : HOLDING };
  if (decidingRequestId) filter._id = { $ne: decidingRequestId };

  const [others, graduating, bachelor] = await Promise.all([
    ExtraHoursRequest.find(filter).select('requestedCreditHours').lean(),
    isGraduatingWithinOneYear(student),
    findBachelorPlan(student._id, termId),
  ]);

  const standardAllowance = advisingService.calculateCreditHourAllowance(student);
  const heldHours = others.reduce((sum, r) => sum + (r.requestedCreditHours || 0), 0);
  const probation = student.academicStanding === 'PROBATION';

  const roomToTotal = TOTAL_HOURS_MAXIMUM - standardAllowance - heldHours;
  const room = graduating ? roomToTotal : Math.min(EXTRA_HOURS_WHEN_NOT_GRADUATING - heldHours, roomToTotal);

  let maxNewHours = Math.max(0, room);
  if (bachelor.planned) maxNewHours = null;
  if (probation) maxNewHours = 0;

  return {
    standardAllowance,
    heldHours,
    graduatingWithinOneYear: graduating,
    probation,
    bachelorPlanned: bachelor.planned,
    maxNewHours,
  };
}

/** Why the requested hours are over the limit, or null when they are allowed. */
function overLimitMessage(limit, requestedHours) {
  if (limit.maxNewHours === null || requestedHours <= limit.maxNewHours) return null;
  const rule = limit.graduatingWithinOneYear
    ? `Students graduating within one year cannot exceed ${TOTAL_HOURS_MAXIMUM} total credit hours.`
    : `A student not graduating within one year may add at most ${EXTRA_HOURS_WHEN_NOT_GRADUATING} hours above the standard allowance, and cannot exceed ${TOTAL_HOURS_MAXIMUM} total credit hours.`;
  return `${rule} Allowance ${limit.standardAllowance}, extra hours already held this term ${limit.heldHours}, still allowed ${limit.maxNewHours} (requested: ${requestedHours}).`;
}

module.exports = {
  TOTAL_HOURS_MAXIMUM, HOLDING, findBachelorPlan, getExtraHoursLimit, overLimitMessage,
};
