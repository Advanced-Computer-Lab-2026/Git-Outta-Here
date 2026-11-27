// Requirements: 6, 36, 38 — whole-schedule swap requests expire at the term's swap deadline

const SwapRequest = require('../models/SwapRequest');
const AcademicTerm = require('../models/AcademicTerm');
const Student = require('../models/Student');
const { setWorkflowStatus } = require('../utils/workflowStatus');

const EXPIRATION_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const EXPIRATION_START_DELAY_MS = 15 * 1000;
let expirationKickoffHandle = null;
let expirationIntervalHandle = null;

/** True when the term's swap deadline has passed at `now`. A term without a deadline never expires. */
function isPastSwapDeadline(term, now = new Date()) {
  if (!term || !term.scheduleSwapDeadline) return false;
  return new Date(now).getTime() > new Date(term.scheduleSwapDeadline).getTime();
}

/**
 * Req. 38 — every Open swap request whose term's swap deadline has passed becomes Expired.
 * Req. 6 — the requester's workflow status moves from "Swap Request Open" to "Swap Expired".
 * Swap requests store the term by name. Returns the number of requests expired.
 */
async function expirePastDeadlineSwaps(now = new Date()) {
  const referenceDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(referenceDate.getTime())) {
    throw new Error('A valid date is required to expire swap requests');
  }

  const expiredTerms = await AcademicTerm.find({ scheduleSwapDeadline: { $lt: referenceDate } })
    .select('name')
    .lean();
  if (!expiredTerms.length) return 0;

  const termNames = expiredTerms.map((term) => term.name);
  const expiring = await SwapRequest.find({ status: 'Open', term: { $in: termNames } })
    .select('_id requester')
    .lean();
  if (!expiring.length) return 0;

  // The status filter makes the update safe against a completion or withdrawal that lands at the same moment.
  const result = await SwapRequest.updateMany(
    { _id: { $in: expiring.map((request) => request._id) }, status: 'Open' },
    { $set: { status: 'Expired' } }
  );

  const requesterIds = [...new Set(expiring.map((request) => String(request.requester)))];
  const students = await Student.find({ _id: { $in: requesterIds } });
  await Promise.all(students.map(async (student) => {
    // Only the status this request set is replaced; a student who already moved on keeps their status.
    if (student.workflowStatus !== 'Swap Request Open') return;
    const stillOpen = await SwapRequest.exists({ requester: student._id, status: 'Open' });
    if (stillOpen) return;
    setWorkflowStatus(student, 'Swap Expired');
    student.blockingStep = 'None';
    await student.save();
  }));

  return result.modifiedCount ?? result.nModified ?? 0;
}

function startExpirationScheduler() {
  if (process.env.NODE_ENV === 'test' || expirationIntervalHandle) return;

  const run = () => expirePastDeadlineSwaps().catch((error) => {
    console.error('[swapRequest] Expiration run failed:', error.message);
  });

  expirationKickoffHandle = setTimeout(run, EXPIRATION_START_DELAY_MS);
  if (typeof expirationKickoffHandle.unref === 'function') expirationKickoffHandle.unref();
  expirationIntervalHandle = setInterval(run, EXPIRATION_CHECK_INTERVAL_MS);
  if (typeof expirationIntervalHandle.unref === 'function') expirationIntervalHandle.unref();
}

function stopExpirationScheduler() {
  if (expirationKickoffHandle) clearTimeout(expirationKickoffHandle);
  if (expirationIntervalHandle) clearInterval(expirationIntervalHandle);
  expirationKickoffHandle = null;
  expirationIntervalHandle = null;
}

module.exports = {
  isPastSwapDeadline,
  expirePastDeadlineSwaps,
  startExpirationScheduler,
  stopExpirationScheduler,
};
