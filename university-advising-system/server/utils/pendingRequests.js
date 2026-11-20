// Requirements: 52 — students with pending requests

const SlotChangeRequest = require('../models/SlotChangeRequest');
const MandatoryCourseRemovalRequest = require('../models/MandatoryCourseRemovalRequest');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const ExitExamRequest = require('../models/ExitExamRequest');
const SwapRequest = require('../models/SwapRequest');

/**
 * Maps request type keys to their Mongoose models
 */
const REQUEST_MODEL_MAP = {
  SLOT_CHANGE: SlotChangeRequest,
  COURSE_REMOVAL: MandatoryCourseRemovalRequest,
  EXTRA_HOURS: ExtraHoursRequest,
  EXIT_EXAM: ExitExamRequest,
  SWAP: SwapRequest,
};

/**
 * Finds student ObjectIds who have pending/active requests of a given type
 * @param {string} requestType - Type of request (e.g. 'SLOT_CHANGE', 'EXTRA_HOURS')
 * @returns {Promise<Array<mongoose.Types.ObjectId>>} Array of Student ObjectIds
 */
const getStudentsWithPendingRequests = async (requestType) => {
  const normalizedType = requestType ? requestType.toUpperCase().trim() : '';
  const RequestModel = REQUEST_MODEL_MAP[normalizedType];

  if (!RequestModel) {
    return [];
  }

  // Find requests with status 'ACTIVE' or 'PENDING'
  const activeRequests = await RequestModel.find({
    status: { $in: ['ACTIVE', 'PENDING'] },
  })
    .select('metadata')
    .lean();

  // Extract student IDs stored inside metadata (e.g. metadata.studentId or metadata.student)
  const studentIds = activeRequests
    .map((req) => req.metadata && (req.metadata.student || req.metadata.studentId))
    .filter(Boolean);

  return studentIds;
};

module.exports = { getStudentsWithPendingRequests };
