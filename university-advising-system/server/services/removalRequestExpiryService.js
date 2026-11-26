// Requirements: 16, 17, 64-69 — mandatory-course removal requests expire at the advising deadline

const AcademicTerm = require('../models/AcademicTerm');
const MandatoryCourseRemovalRequest = require('../models/MandatoryCourseRemovalRequest');
const { refreshWorkflowStatus } = require('./advisingService');

const EXPIRED_RESPONSE_NOTE = 'Expired: advising deadline passed';
const EXPIRATION_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const EXPIRATION_START_DELAY_MS = 15 * 1000;
let expirationKickoffHandle = null;
let expirationIntervalHandle = null;

/**
 * A removal request does not name a term, so it expires when an advising deadline passes while it is still
 * PENDING: every PENDING request submitted before the latest advising deadline that has already passed becomes
 * EXPIRED. The coordinator can no longer decide it, and the course stays mandatory.
 * Returns the number of requests expired.
 */
async function expirePastDeadlineRemovalRequests(now = new Date()) {
  const referenceDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(referenceDate.getTime())) {
    throw new Error('A valid date is required to expire removal requests');
  }

  const latestPassed = await AcademicTerm.findOne({ advisingDeadline: { $lte: referenceDate } })
    .sort({ advisingDeadline: -1 })
    .select('advisingDeadline')
    .lean();
  if (!latestPassed) return 0;

  const expiring = await MandatoryCourseRemovalRequest.find({
    status: 'PENDING',
    submittedAt: { $lt: latestPassed.advisingDeadline },
  }).select('_id student').lean();
  if (!expiring.length) return 0;

  // The status filter keeps a decision that lands at the same moment.
  const result = await MandatoryCourseRemovalRequest.updateMany(
    { _id: { $in: expiring.map((request) => request._id) }, status: 'PENDING' },
    { $set: { status: 'EXPIRED', responseNote: EXPIRED_RESPONSE_NOTE, respondedAt: referenceDate } }
  );

  // Req. 6 — a student waiting on the removal decision no longer is.
  const studentIds = [...new Set(expiring.map((request) => String(request.student)))];
  await Promise.all(studentIds.map((studentId) => refreshWorkflowStatus(studentId)));

  return result.modifiedCount ?? result.nModified ?? 0;
}

function startExpirationScheduler() {
  if (process.env.NODE_ENV === 'test' || expirationIntervalHandle) return;

  const run = () => expirePastDeadlineRemovalRequests().catch((error) => {
    console.error('[removalRequest] Expiration run failed:', error.message);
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
  EXPIRED_RESPONSE_NOTE,
  expirePastDeadlineRemovalRequests,
  startExpirationScheduler,
  stopExpirationScheduler,
};
