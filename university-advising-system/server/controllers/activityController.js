const mongoose = require('mongoose');
const ActivityLog = require('../models/ActivityLog');
const Student = require('../models/Student');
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
      .populate('userId', 'fullName email role')
      .populate({
        path: 'studentId',
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName' }
      })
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
