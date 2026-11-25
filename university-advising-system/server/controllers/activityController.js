// Requirements: 123, 124, 125, 126 — schedule activity history

const mongoose = require('mongoose');
const ActivityLog = require('../models/ActivityLog');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const Student = require('../models/Student');
const User = require('../models/User');
const { successResponse, errorResponse } = require('../utils/response');

const allowedActions = new Set(['PROCESSED', 'REOPENED']);
const isoDateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/i;

function parseDateBoundary(value) {
  if (typeof value !== 'string' || !isoDateTimePattern.test(value)) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const calendarDate = new Date(0);
  calendarDate.setUTCFullYear(year, month - 1, day);
  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET ALL LOGS (Global Activity Page)
// Req. 123, 124, 125, 126
exports.getAll = async (req, res, next) => {
  try {
    const { action, search, startDate, endDate } = req.query;
    const query = {};

    if (action) {
      const normalizedAction = typeof action === 'string' ? action.trim().toUpperCase() : '';
      if (!allowedActions.has(normalizedAction)) {
        return errorResponse(res, 'Action must be PROCESSED or REOPENED.', 400);
      }
      query.action = normalizedAction;
    }

    const start = startDate ? parseDateBoundary(startDate) : null;
    const end = endDate ? parseDateBoundary(endDate) : null;
    if ((startDate && !start) || (endDate && !end)) {
      return errorResponse(res, 'Start date and end date must be ISO date-time values with a timezone.', 400);
    }
    if (start && end && start >= end) {
      return errorResponse(res, 'Start date must be before the exclusive end date.', 400);
    }
    if (start || end) {
      query.actionDate = {};
      if (start) query.actionDate.$gte = start;
      if (end) query.actionDate.$lt = end;
    }

    if (search !== undefined && typeof search !== 'string') {
      return errorResponse(res, 'Search must be a text value.', 400);
    }
    const normalizedSearch = (search || '').trim();
    if (normalizedSearch.length > 100) {
      return errorResponse(res, 'Search must be 100 characters or fewer.', 400);
    }

    if (normalizedSearch) {
      const searchPattern = new RegExp(escapeRegex(normalizedSearch), 'i');
      const [students, users] = await Promise.all([
        Student.find({ studentId: searchPattern }).select('_id').lean(),
        User.find({
          $or: [
            { fullName: searchPattern },
            { email: searchPattern },
          ],
        }).select('_id').lean(),
      ]);

      query.$or = [
        { studentId: { $in: students.map(({ _id }) => _id) } },
        { userId: { $in: users.map(({ _id }) => _id) } },
      ];
    }

    const logs = await ActivityLog.find(query)
      .select('-scheduleSnapshot')
      .populate('userId', 'fullName email role')
      .populate({
        path: 'studentId',
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName email' }
      })
      .sort({ actionDate: -1 }); // Newest first

    return successResponse(res, logs, 'Fetched activity logs successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 123
// An entry written before schedule snapshots existed shows the one processed schedule of that version, when there is
// exactly one. Used by the staff entry and by the student's own entry.
async function withFallbackSnapshot(log) {
  if (!log.scheduleSnapshot && log.studentId?._id && log.actionDate) {
    const actionTime = new Date(log.actionDate).getTime();
    if (Number.isFinite(actionTime)) {
      const schedules = await ProcessedSchedule.find({
        student: log.studentId._id,
        version: log.scheduleVersion,
      }).lean();
      const matchingSchedules = schedules.filter((schedule) => {
        const updatedTime = new Date(schedule.updatedAt).getTime();
        return Number.isFinite(updatedTime) && updatedTime <= actionTime;
      });

      if (matchingSchedules.length === 1) {
        const [schedule] = matchingSchedules;
        log.scheduleSnapshot = {
          term: schedule.term,
          studyGroup: schedule.studyGroup,
          slots: schedule.slots || [],
          isFallback: true,
        };
      }
    }
  }
  return log;
}

exports.getById = async (req, res, next) => {
  try {
    const { activityId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(activityId)) {
      return errorResponse(res, 'Activity history ID is invalid.', 400);
    }

    const log = await ActivityLog.findById(activityId)
      .populate('userId', 'fullName email role')
      .populate({
        path: 'studentId',
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName email' }
      })
      .lean();

    if (!log) {
      return errorResponse(res, 'Activity history record not found.', 404);
    }

    await withFallbackSnapshot(log);

    return successResponse(res, log, 'Fetched activity log successfully');
  } catch (err) {
    next(err);
  }
};

// GET LOGS BY STUDENT (Student Details Page)
// Requirement 123 — View automatically recorded history from a selected student's advising details
// Needed to resolve student identifier whether passed as MongoDB _id or string studentId (e.g., "99-1234")
exports.getByStudentId = async (req, res, next) => {
  try {
    const studentId = req.params.studentId || req.params.studentIdentifier;
    let targetStudentId = studentId;

    if (mongoose.Types.ObjectId.isValid(studentId)) {
      const studentDoc = await Student.findById(studentId);
      if (studentDoc) targetStudentId = studentDoc._id;
    } else {
      const studentDoc = await Student.findOne({ studentId });
      if (studentDoc) targetStudentId = studentDoc._id;
    }

    const logs = await ActivityLog.find({ studentId: targetStudentId })
      .select('-scheduleSnapshot')
      .populate('userId', 'fullName email role')
      .populate({
        path: 'studentId',
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName email' }
      })
      .sort({ actionDate: -1 });

    return successResponse(res, logs, 'Fetched student activity logs successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 123
exports.create = async (req, res, next) => {
  try {
    const { studentId, action, scheduleVersion, reopeningReason } = req.body;
    
    // The staff member is taken from the authenticated user session (req.user)
    // NEVER trust the frontend to send the userId for an audit log.
    const userId = req.user.id; 

    // Validation (Safety check)
    if (!studentId || !action || !scheduleVersion) {
      return errorResponse(res, 'Missing required fields', 400);
    }

    const newLog = await ActivityLog.create({
      studentId,
      action,
      scheduleVersion,
      userId,
      reopeningReason: reopeningReason || null,
       actionDate: Date.now()
    });

    return successResponse(res, newLog, 'Activity log recorded successfully', 201);
  } catch (err) {
    next(err);
  }
};

// Req. 123 for the advising student: their own schedule history, the processing and reopening entries (with the reason of a
// reopening and who did it), newest first. A student never sees another student's entries.
exports.getMyHistory = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id }).select('_id').lean();
    if (!student) return errorResponse(res, 'Student profile not found', 403);
    const logs = await ActivityLog.find({ studentId: student._id })
      .select('-scheduleSnapshot')
      .populate('userId', 'fullName role')
      .sort({ actionDate: -1 })
      .lean();
    return successResponse(res, logs, 'Fetched schedule history successfully');
  } catch (err) {
    next(err);
  }
};

// One of the student's own entries with the schedule as it was (after a processing, or before a reopening).
exports.getMyHistoryEntry = async (req, res, next) => {
  try {
    const { activityId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(activityId)) return errorResponse(res, 'Activity history ID is invalid.', 400);
    const student = await Student.findOne({ user: req.user.id }).select('_id').lean();
    if (!student) return errorResponse(res, 'Student profile not found', 403);
    const log = await ActivityLog.findOne({ _id: activityId, studentId: student._id })
      .populate('userId', 'fullName role')
      .populate({ path: 'studentId', select: 'studentId user', populate: { path: 'user', select: 'fullName email' } })
      .lean();
    if (!log) return errorResponse(res, 'Activity history record not found.', 404);
    await withFallbackSnapshot(log);
    return successResponse(res, log, 'Fetched schedule history entry successfully');
  } catch (err) {
    next(err);
  }
};
