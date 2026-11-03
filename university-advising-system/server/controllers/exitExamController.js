const ExitExamRequest = require('../models/ExitExamRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// Controller: Senior exit exam registrations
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

// Req 108: Request an exit exam for an advising student
exports.createExitExamRequest = async (req, res, next) => {
  try {
    const { studentId, courseId, reason } = req.body;
    if (!studentId || !courseId || !reason) {
      return errorResponse(res, 'Missing required fields: studentId, courseId, reason', 400);
    }

    const advisor = await Advisor.findOne({ user: req.user.id });
    if (!advisor) return errorResponse(res, 'Advisor profile not found', 403);

    const student = await Student.findById(studentId);
    if (!student) return errorResponse(res, 'Student not found', 404);

    const course = await Course.findById(courseId);
    if (!course) return errorResponse(res, 'Course not found', 404);

    const request = await ExitExamRequest.create({
      student: student._id,
      advisor: advisor._id,
      course: course._id,
      courseCode: course.courseCode,
      reason: reason,
      status: 'PENDING'
    });

    return successResponse(res, request, 'Exit exam request submitted successfully', 201);
  } catch (err) {
    next(err);
  }
};
