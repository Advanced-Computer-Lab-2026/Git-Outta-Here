// Requirements: 108, 109, 115 — exit-exam requests

const ExitExamRequest = require('../models/ExitExamRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const AcademicRecord = require('../models/AcademicRecord');
const { successResponse, errorResponse } = require('../utils/response');
const { AdvisorScopeError, requireAdvisor, assignedStudentIds, isAssigned } = require('../utils/advisorScope');
// Req. 117 — exit-exam decision notification
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');

// Controller: Senior exit exam registrations
// Req. 109
exports.getAllExitExamRequests = async (req, res, next) => {
  try {
    const filter = {};
    // An Advisor sees the requests of the advising students currently assigned to them; a Coordinator sees all.
    if (req.user.role === 'ADVISOR') {
      let advisor;
      try {
        advisor = await requireAdvisor(req.user);
      } catch (err) {
        if (err instanceof AdvisorScopeError) return errorResponse(res, err.message, err.statusCode);
        throw err;
      }
      filter.student = { $in: await assignedStudentIds(advisor._id) };
    }

    const requests = await ExitExamRequest.find(filter)
      .populate({ path: 'student', select: 'studentId major studentType', populate: { path: 'user', select: 'fullName email' } })
      .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } })
      .sort({ createdAt: -1 });
    return successResponse(res, requests, 'Exit exam requests fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const request = await ExitExamRequest.findById(req.params.id)
      .populate({ path: 'student', populate: { path: 'user', select: 'fullName email' } })
      .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } });
    if (!request) return errorResponse(res, 'Exit exam request not found', 404);
    return successResponse(res, request, 'Exit exam request fetched successfully');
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
    if (!(await isAssigned(advisor._id, student))) {
      return errorResponse(res, 'You can only request an exit exam for students assigned to you', 403);
    }

    const course = await Course.findById(courseId);
    if (!course) return errorResponse(res, 'Course not found', 404);

    // Req. 108 — an exit exam is only for a student with exactly one failed course, and only for that course.
    const records = await AcademicRecord.find({ student: student._id }).populate('course', 'courseCode').lean();
    const code = (r) => r.course?.courseCode;
    const passed = new Set(records.filter((r) => r.status === 'COMPLETED' && !['F', 'FF', 'FA'].includes(String(r.grade || '').toUpperCase())).map(code));
    const failed = new Set(records.filter((r) => (r.status === 'FAILED' || ['F', 'FF', 'FA'].includes(String(r.grade || '').toUpperCase()))).map(code).filter((c) => c && !passed.has(c)));
    if (failed.size !== 1) {
      return errorResponse(res, `An exit exam is only possible for a student with exactly one failed course (this student has ${failed.size}).`, 400);
    }
    if (!failed.has(course.courseCode)) {
      return errorResponse(res, 'The exit exam must be for the student\'s one failed course.', 400);
    }

    const request = await ExitExamRequest.create({
      student: student._id,
      advisor: advisor._id,
      course: course._id,
      courseCode: course.courseCode,
      reason: reason,
      status: 'PENDING'
    });

    // Req. 120 — a pending exit-exam request is coordinator work. Notification
    // failures must never roll back the request.
    try {
      const advisorWithUser = await Advisor.findById(advisor._id).populate('user', 'fullName').lean();
      await notificationService.notifyCoordinators(
        notificationTemplates.coordinatorExitExamSubmitted({
          studentId: student.studentId,
          advisorName: advisorWithUser?.user?.fullName || null,
          courseCode: course.courseCode,
        })
      );
    } catch (notificationError) {
      console.error('[notifications] Coordinator exit-exam dispatch failed:', notificationError.message);
    }

    return successResponse(res, request, 'Exit exam request submitted successfully', 201);
  } catch (err) {
    next(err);
  }
};

// Req 109: Approve or reject an exit-exam request (Coordinator)
exports.updateExitExamDecision = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, coordinatorResponse } = req.body; // status: 'APPROVED' or 'REJECTED'

    if (!status || !['APPROVED', 'REJECTED'].includes(status.toUpperCase())) {
      return errorResponse(res, 'Valid status (APPROVED or REJECTED) is required', 400);
    }

    const request = await ExitExamRequest.findById(id);
    if (!request) return errorResponse(res, 'Exit exam request not found', 404);
    // Req. 109 — a request is decided once.
    if (request.status !== 'PENDING') {
      return errorResponse(res, `This request was already ${request.status.toLowerCase()} and cannot be decided again`, 400);
    }

    request.status = status.toUpperCase();
    if (coordinatorResponse) request.coordinatorResponse = coordinatorResponse;

    await request.save();

    // Req. 117 — notify the student who owns the exit-exam petition.
    const decisionTemplate = request.status === 'APPROVED'
      ? notificationTemplates.exitExamApproved({ courseCode: request.courseCode })
      : notificationTemplates.exitExamRejected({
        courseCode: request.courseCode,
        note: request.coordinatorResponse,
      });
    await notificationService.notifyStudent(request.student, decisionTemplate);

    return successResponse(res, request, `Exit exam request ${status.toLowerCase()} successfully`);
  } catch (err) {
    next(err);
  }
};

// Req. 115: the exit-exam requests an Advisor submitted for the signed-in student, with status and the Coordinator's response.
exports.getMyExitExamRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id || req.user._id }).select('_id').lean();
    if (!student) return errorResponse(res, 'Student profile not found', 403);

    const requests = await ExitExamRequest.find({ student: student._id })
      .populate({ path: 'course', select: 'courseCode courseName creditHours' })
      .populate({ path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName' } })
      .sort({ createdAt: -1 });
    return successResponse(res, requests, 'Exit exam requests fetched successfully');
  } catch (err) {
    next(err);
  }
};
