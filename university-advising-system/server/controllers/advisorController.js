const User = require('../models/User');

const { successResponse, errorResponse } = require('../utils/responseUtils');

// Controller: Advisor profile and advisee roster
exports.getAll = async (req, res, next) => {
  try {
    return successResponse(res, [], 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Updated successfully');
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Removed successfully');
  } catch (err) {
    next(err);
  }
};
// ====================
// Req. 49 — advisor views ALL advising students
// ====================
exports.getAdvisingStudents = async (req, res, next) => {
  try {
    const students = await User.find({ studentType: 'advising' })
      .populate('assignedAdvisor', 'name email')
      .lean();

    const result = students.map(s => ({
      studentId: s.studentId,
      fullName: s.name,
      email: s.email,
      major: s.major,
      currentSemester: s.currentSemester,
      assignedAdvisor: s.assignedAdvisor
        ? { fullName: s.assignedAdvisor.name, email: s.assignedAdvisor.email }
        : null,
      workflowStatus: s.workflowStatus || 'Not Started',
      blockingStep: s.blockingStep || null,
      lastUpdateTime: s.updatedAt,
    }));

    return successResponse(res, result, 'Fetched advising students');
  } catch (e) { next(e); }
};