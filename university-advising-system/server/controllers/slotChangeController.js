// Requirements: 43–45 — advising slot-change request list

const mongoose = require('mongoose');
const { successResponse } = require('../utils/response');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');
const slotChangeService = require('../services/slotChangeService');

// Search text is matched literally, so characters such as "(" cannot break the pattern.
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Joins one referenced document in the list query; a missing reference keeps the row (shown as N/A or Unassigned).
const joinOne = (from, localField, as) => [
  { $lookup: { from, localField, foreignField: '_id', as } },
  { $unwind: { path: `$${as}`, preserveNullAndEmptyArrays: true } },
];

/**
 * Req: View / search / filter advising-student slot-change requests.
 *
 * Scope (depends on the caller's role):
 *  - ADVISOR     → only requests whose student is assigned to them.
 *  - COORDINATOR → every advising-student request.
 *
 * Query parameters (all optional, composable):
 *  - query        search by student ID, student name, or course code
 *  - status       Pending | Approved | Rejected | Withdrawn
 *  - advisor      Advisor _id, or 'me' (resolves the logged-in advisor)
 *  - course       course code filter
 *  - date         submission date — exact-day match on createdAt (ISO date)
 */
exports.listAdvisingRequests = async (req, res, next) => {
  try {
    const { query, status, advisor, course, date } = req.query;
    slotChangeService.expirePastDeadlineRequestsInBackground();

    // ── 1. Role scope: an Advisor sees only their assigned students; a Coordinator sees every advising student.
    const studentConditions = [{ 'student.studentType': 'ADVISING' }];
    if (req.user.role === 'ADVISOR') {
      const currentAdvisor = await Advisor.findOne({ user: req.user.id }).select('_id').lean();
      if (!currentAdvisor) return successResponse(res, [], 'Fetched successfully');
      studentConditions.push({ 'student.advisor': currentAdvisor._id });
    }
    if (advisor && advisor !== 'me') {
      if (!mongoose.Types.ObjectId.isValid(String(advisor))) return successResponse(res, [], 'Fetched successfully');
      studentConditions.push({ 'student.advisor': new mongoose.Types.ObjectId(String(advisor)) });
    }

    // ── 2. Request-level filters ───────────────────────────────────────────
    const requestFilter = {};
    if (status) requestFilter.status = String(status);
    if (course) requestFilter.courseCode = new RegExp(`^${escapeRegex(String(course).trim())}$`, 'i');

    if (date) {
      const dayStart = new Date(`${date}T00:00:00.000Z`);
      const dayEnd = new Date(`${date}T23:59:59.999Z`);
      if (!Number.isNaN(dayStart.getTime())) {
        requestFilter.createdAt = { $gte: dayStart, $lte: dayEnd };
      }
    }

    // ── 3. Free-text search: student ID, student name, or course code ──────
    const searchTerm = query ? String(query).trim() : '';
    const searchRegex = searchTerm ? new RegExp(escapeRegex(searchTerm), 'i') : null;

    // ── 4. One database query: filter, join the student, advisor and names, and shape the rows ──
    const rows = await SlotChangeRequest.aggregate([
      { $match: requestFilter },
      ...joinOne(Student.collection.name, 'student', 'student'),
      { $match: { $and: studentConditions } },
      ...joinOne(User.collection.name, 'student.user', 'studentUser'),
      ...(searchRegex ? [{
        $match: {
          $or: [
            { courseCode: searchRegex },
            { 'student.studentId': searchRegex },
            { 'studentUser.fullName': searchRegex },
          ],
        },
      }] : []),
      ...joinOne(Advisor.collection.name, 'student.advisor', 'advisorProfile'),
      ...joinOne(User.collection.name, 'advisorProfile.user', 'advisorUser'),
      { $sort: { createdAt: -1 } },
      // Only these fields leave the database (never any other user field).
      {
        $project: {
          studentId: '$student.studentId',
          studentName: '$studentUser.fullName',
          advisorName: '$advisorUser.fullName',
          courseCode: 1,
          componentType: 1,
          currentGroup: 1,
          preferenceNote: 1,
          status: 1,
          advisorResponse: 1,
          createdAt: 1,
        },
      },
    ]);

    const data = rows.map((r) => ({
      _id: r._id,
      studentId: r.studentId || 'N/A',
      studentName: r.studentName || 'N/A',
      advisorName: r.advisorName || 'Unassigned',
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

