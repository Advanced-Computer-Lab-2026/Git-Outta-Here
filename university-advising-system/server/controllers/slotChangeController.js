// Requirements: 43–45 — advising slot-change request list

const { successResponse } = require('../utils/response');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');
const slotChangeService = require('../services/slotChangeService');

/**
 * Req: View / search / filter advising-student slot-change requests.
 *
 * Scope (depends on the caller's role):
 *  - ADVISOR     → only requests whose student is assigned to them.
 *  - COORDINATOR → every advising-student request.
 *
 * Query parameters (all optional, composable):
 *  - query        search by student ID, student name, or course code
 *  - status       Pending | Approved | Rejected | Withdrawn | Expired
 *  - advisor      Advisor _id, or 'me' (resolves the logged-in advisor)
 *  - course       course code filter
 *  - date         submission date — exact-day match on createdAt (ISO date)
 */
exports.listAdvisingRequests = async (req, res, next) => {
  try {
    const { query, status, advisor, course, date } = req.query;
    await slotChangeService.expirePastDeadlineRequests();

    // ── 1. Resolve the visible advising-student set based on role ──────────
    let studentFilter = { studentType: 'ADVISING' };

    if (req.user.role === 'ADVISOR') {
      const currentAdvisor = await Advisor.findOne({ user: req.user.id });
      if (!currentAdvisor) return successResponse(res, [], 'Fetched successfully');
      studentFilter = { studentType: 'ADVISING', advisor: currentAdvisor._id };
    }
    // Coordinators see all advising-student requests; no advisor restriction.

    const visibleStudents = await Student.find(studentFilter).select('_id');
    const studentIds = visibleStudents.map((s) => s._id);
    if (studentIds.length === 0) return successResponse(res, [], 'Fetched successfully');

    // ── 2. Build the request-level query ───────────────────────────────────
    const requestFilter = { student: { $in: studentIds } };

    if (status) requestFilter.status = status;
    if (course) requestFilter.courseCode = new RegExp(`^${course.trim()}$`, 'i');

    if (date) {
      const dayStart = new Date(`${date}T00:00:00.000Z`);
      const dayEnd = new Date(`${date}T23:59:59.999Z`);
      if (!Number.isNaN(dayStart.getTime())) {
        requestFilter.createdAt = { $gte: dayStart, $lte: dayEnd };
      }
    }

    // ── 3. Free-text search: student ID, student name, or course code ──────
    if (query && query.trim()) {
      const searchTerm = query.trim();
      const searchRegex = new RegExp(searchTerm, 'i');

      // Names live on User; student IDs live on Student; course code on the request.
      const matchingUsers = await User.find({
        role: 'STUDENT',
        fullName: searchRegex,
      }).select('_id');

      const matchingStudents = await Student.find({
        studentType: 'ADVISING',
        $or: [
          { studentId: searchRegex },
          { user: { $in: matchingUsers.map((u) => u._id) } },
        ],
      }).select('_id');

      requestFilter.$or = [
        { courseCode: searchRegex },
        { student: { $in: matchingStudents.map((s) => s._id) } },
      ];
    }

    // ── 4. Fetch, populate, and shape the response ─────────────────────────
    const requests = await SlotChangeRequest.find(requestFilter)
      .sort({ createdAt: -1 })
      .populate({
        path: 'student',
        select: 'studentId advisor',
        populate: [
          { path: 'user', select: 'fullName email' },
          { path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName' } },
        ],
      })
      .lean();

    // Advisor filter is applied post-populate because it lives two refs deep.
    const filtered = advisor && advisor !== 'me'
      ? requests.filter((r) => r.student?.advisor?._id?.toString() === advisor)
      : requests;

    const data = filtered.map((r) => ({
      _id: r._id,
      studentId: r.student?.studentId || 'N/A',
      studentName: r.student?.user?.fullName || 'N/A',
      advisorName: r.student?.advisor?.user?.fullName || 'Unassigned',
      courseCode: r.courseCode,
      componentType: r.componentType,
      currentGroup: r.currentGroup,
      preferenceNote: r.preferenceNote || '',
      status: r.status,
      advisorResponse: r.advisorResponse || '',
      submittedAt: r.createdAt,
    }));

    return successResponse(res, data, 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

/* ── Legacy generic CRUD endpoints (kept from the previous controller) ──── */

exports.getAll = async (req, res, next) => {
  try {
    const requests = await SlotChangeRequest.find({ status: 'Pending' })
      .populate({
        path: 'student',
        select: 'studentId user studentType',
        populate: { path: 'user', select: 'fullName email' },
      });
    return successResponse(res, requests, 'Fetched successfully');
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
