const { successResponse, errorResponse } = require('../utils/responseUtils');
const advisingService = require('../services/advisingService');
const MandatoryCourseRemovalRequest = require('../models/MandatoryCourseRemovalRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');
const Course = require('../models/Course');
const mongoose = require('mongoose');

// ===========================================================================
// GET /api/mandatory-courses/requests
// Query params:
//   q            – free-text: student ID, course code, advisor name OR guc email
//   advisorId    – ObjectId of advisor
//   status       – PENDING | APPROVED | REJECTED
//   date         – ISO date YYYY-MM-DD
//   from, to     – ISO dates (submission range)
//   page, limit  – pagination (default 1, 100)
// ===========================================================================

exports.listRequests = async (req, res, next) => {
  try {
    const {
      q = '',
      advisorId,
      status,
      date,
      from,
      to,
      page = 1,
      limit = 100,
    } = req.query;

    const filter = {};

    const normStatus = status ? String(status).toUpperCase() : '';
    if (normStatus && ['PENDING', 'APPROVED', 'REJECTED'].includes(normStatus)) {
      filter.status = normStatus;
    }
    if (advisorId && mongoose.Types.ObjectId.isValid(advisorId)) {
      filter.advisor = advisorId;
    }
    if (date) {
      const dayStart = new Date(`${date}T00:00:00.000Z`);
      const dayEnd = new Date(`${date}T23:59:59.999Z`);
      if (!Number.isNaN(dayStart.getTime())) {
        filter.$or = [
          { submittedAt: { $gte: dayStart, $lte: dayEnd } },
          { createdAt: { $gte: dayStart, $lte: dayEnd } },
        ];
      }
    } else if (from || to) {
      filter.submittedAt = {};
      if (from) filter.submittedAt.$gte = new Date(from);
      if (to) filter.submittedAt.$lte = new Date(to);
    }

    // Free-text search across studentId, course code, advisor name / email
    if (q && q.trim()) {
      const term = q.trim();
      const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

      // 1. Users whose fullName or email matches (covers Advisor & Student names and GUC emails)
      const matchingUsers = await User.find({
        $or: [{ fullName: rx }, { email: rx }],
      }).select('_id').lean();
      const userIds = matchingUsers.map((u) => u._id);

      // 2. Students whose studentId matches OR whose user matches
      const matchingStudents = await Student.find({
        $or: [{ studentId: rx }, { user: { $in: userIds } }],
      }).select('_id').lean();
      const studentIds = matchingStudents.map((s) => s._id);

      // 3. Courses whose courseCode or courseName matches
      const matchingCourses = await Course.find({
        $or: [{ courseCode: rx }, { courseName: rx }],
      }).select('_id').lean();
      const courseIds = matchingCourses.map((c) => c._id);

      // 4. Advisors whose user matches
      const matchingAdvisors = await Advisor.find({ user: { $in: userIds } }).select('_id').lean();
      const advisorIds = matchingAdvisors.map((a) => a._id);

      const searchConditions = [
        { student: { $in: studentIds } },
        { course:  { $in: courseIds } },
        { advisor: { $in: advisorIds } },
      ];

      if (filter.$or) {
        // combine existing $or (e.g. from date) with search conditions
        filter.$and = [
          { $or: filter.$or },
          { $or: searchConditions },
        ];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));

    const [total, docs] = await Promise.all([
      MandatoryCourseRemovalRequest.countDocuments(filter),
      MandatoryCourseRemovalRequest.find(filter)
        .sort({ submittedAt: -1 })
        .skip((pageNum - 1) * pageSize)
        .limit(pageSize)
        .populate({
          path: 'student',
          select: 'studentId faculty major currentSemester gpa academicStanding user',
          populate: { path: 'user', select: 'fullName email' },
        })
        .populate({ path: 'course', select: 'courseCode courseName creditHours' })
        .populate({
          path: 'advisor',
          select: 'user',
          populate: { path: 'user', select: 'fullName email' },
        })
        .lean(),
    ]);

    const data = docs.map((r) => ({
      id: r._id,
      status: r.status,
      reason: r.reason,
      submittedAt: r.submittedAt || r.createdAt,
      responseNote: r.responseNote || '',
      respondedAt: r.respondedAt || r.updatedAt,
      student: r.student
        ? {
            studentId: r.student.studentId,
            fullName: r.student.user?.fullName || 'N/A',
            gucEmail: r.student.user?.email || 'N/A',
            faculty: r.student.faculty,
            major: r.student.major,
            currentSemester: r.student.currentSemester,
            gpa: r.student.gpa,
            academicStanding: r.student.academicStanding,
          }
        : null,
      course: r.course
        ? {
            courseCode: r.course.courseCode,
            courseName: r.course.courseName,
            creditHours: r.course.creditHours,
          }
        : null,
      advisor: r.advisor?.user
        ? {
            advisorId: r.advisor._id,
            fullName: r.advisor.user.fullName,
            gucEmail: r.advisor.user.email,
          }
        : null,
    }));

    return successResponse(
      res,
      { items: data, total, page: pageNum, pageSize, totalPages: Math.ceil(total / pageSize) },
      'Mandatory removal requests fetched'
    );
  } catch (err) {
    next(err);
  }
};

// ===========================================================================
// GET /api/mandatory-courses/requests/:id
// ===========================================================================

exports.getRequestById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, 'Invalid request id', 400);
    }

    const r = await MandatoryCourseRemovalRequest.findById(id)
      .populate({
        path: 'student',
        select: 'studentId faculty major currentSemester gpa academicStanding user',
        populate: { path: 'user', select: 'fullName email' },
      })
      .populate({ path: 'course', select: 'courseCode courseName creditHours prerequisites' })
      .populate({
        path: 'advisor',
        select: 'user',
        populate: { path: 'user', select: 'fullName email' },
      })
      .lean();

    if (!r) return errorResponse(res, 'Request not found', 404);

    const data = {
      id: r._id,
      status: r.status,
      reason: r.reason,
      submittedAt: r.submittedAt || r.createdAt,
      responseNote: r.responseNote || '',
      student: r.student
        ? {
            studentId: r.student.studentId,
            fullName: r.student.user?.fullName || 'N/A',
            gucEmail: r.student.user?.email || 'N/A',
            faculty: r.student.faculty,
            major: r.student.major,
            currentSemester: r.student.currentSemester,
            gpa: r.student.gpa,
            academicStanding: r.student.academicStanding,
          }
        : null,
      course: r.course
        ? {
            courseCode: r.course.courseCode,
            courseName: r.course.courseName,
            creditHours: r.course.creditHours,
            prerequisites: r.course.prerequisites || [],
          }
        : null,
      advisor: r.advisor?.user
        ? {
            advisorId: r.advisor._id,
            fullName: r.advisor.user.fullName,
            gucEmail: r.advisor.user.email,
          }
        : null,
    };

    return successResponse(res, data, 'Request fetched');
  } catch (err) {
    next(err);
  }
};

// ===========================================================================
// PATCH /api/mandatory-courses/requests/:id/respond
// Body: { status: 'APPROVED' | 'REJECTED', note: string }
// ===========================================================================
exports.respondToRequest = async (req, res, next) => {
  try {
    const { status, note } = req.body || {};
    const normStatus = status ? String(status).toUpperCase() : '';
    if (!['APPROVED', 'REJECTED'].includes(normStatus)) {
      return errorResponse(res, 'Invalid status. Must be APPROVED or REJECTED', 400);
    }
    if (!note || !String(note).trim()) {
      return errorResponse(res, 'A response note is required', 400);
    }

    const updatedRequest = await advisingService.processRemovalRequest(
      req.params.id,
      normStatus,
      String(note).trim(),
      req.user?.id
    );

    return successResponse(res, updatedRequest, `Request ${normStatus.toLowerCase()} successfully`);
  } catch (err) {
    next(err);
  }
};

// Controller: Mandatory course drop/replacement petitions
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

// exports.respondToRequest = async (req, res, next) => {
//   try {
//     const { status, note } = req.body;
//     if (!['APPROVED', 'REJECTED'].includes(status)) {
//       return errorResponse(res, 'Invalid status. Must be APPROVED or REJECTED', 400);
//     }

//     const updatedRequest = await advisingService.processRemovalRequest(
//       req.params.id,
//       status,
//       note
//     );

//     return successResponse(res, updatedRequest, `Request ${status.toLowerCase()} successfully`);
//   } catch (err) {
//     next(err);
//   }
// };


