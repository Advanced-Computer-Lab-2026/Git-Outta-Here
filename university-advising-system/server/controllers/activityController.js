const ActivityLog = require('../models/ActivityLog');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// GET ALL LOGS (Global Activity Page)
exports.getAll = async (req, res, next) => {
  try {
    const logs = await ActivityLog.find()
      .populate('userId', 'fullName email role')
      .populate({
        path: 'studentId',
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName' }
      })
      .sort({ actionDate: -1 }); // Newest first

    return successResponse(res, logs, 'Fetched activity logs successfully');
  } catch (err) {
    next(err);
  }
};

// GET LOGS BY STUDENT (Student Details Page)
exports.getByStudentId = async (req, res, next) => {
  try {
    const logs = await ActivityLog.find({ studentId: req.params.studentId })
      .populate('userId', 'fullName email role')
      .sort({ actionDate: -1 });

    return successResponse(res, logs, 'Fetched student activity logs successfully');
  } catch (err) {
    next(err);
  }
};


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
