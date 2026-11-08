const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const AcademicTerm = require('../models/AcademicTerm');
const { successResponse, errorResponse } = require('../utils/responseUtils');
const mongoose = require('mongoose');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const DeferredCharge = require('../models/DeferredCharge');
const DraftSchedule = require('../models/DraftSchedule');
const ProcessedSchedule = require('../models/ProcessedSchedule');

// ==========================================
// Req. 83 — Request extra credit hours (Advisor)
// ==========================================
exports.create = async (req, res, next) => {
  try {
    const { studentId, termId, requestedCourses } = req.body; 
    // requestedCourses: [{ courseId: '...', isRepeated: true/false }]

    if (!studentId || !termId || !requestedCourses || !Array.isArray(requestedCourses) || requestedCourses.length === 0) {
      return errorResponse(res, 'Missing required fields: studentId, termId, and requestedCourses', 400);
    }

    // 1. Identify Advisor from logged in user
    const advisor = await Advisor.findOne({ user: req.user.id });
    if (!advisor) return errorResponse(res, 'Advisor profile not found for authenticated user', 403);

    // 2. Identify Student
    const student = await Student.findById(studentId);
    if (!student) return errorResponse(res, 'Student not found', 404);

    // Rule Check: Probation students cannot receive extra hours
    if (student.academicStanding === 'PROBATION') {
      return errorResponse(res, 'Probation students are not eligible for extra credit hours.', 400);
    }

    // 3. Calculate requested credit hours and itemized costs
    let totalRequestedHours = 0;
    const itemizedSubtotals = [];

    for (const item of requestedCourses) {
      const course = await Course.findById(item.courseId);
      if (!course) return errorResponse(res, `Course not found: ${item.courseId}`, 404);

      const ch = course.creditHours;
      totalRequestedHours += ch;

      // Pricing Rule: Repeated courses cost EGP 1,000 each; new courses cost EGP 800 each per credit hour
      const pricePerHour = item.isRepeated ? 1000 : 800;
      const subtotal = ch * pricePerHour;

      itemizedSubtotals.push({
        courseCode: course.courseCode,
        creditHours: ch,
        pricePerHour,
        subtotal
      });
    }

    // Rule Check: Total hours may not exceed 34 total hours
    // (Standard allowance is ~18-21; absolute ceiling is 34)
    if (totalRequestedHours > 34) {
      return errorResponse(res, 'Requested extra hours exceed the absolute 34-hour ceiling.', 400);
    }

    const totalCost = itemizedSubtotals.reduce((sum, item) => sum + item.subtotal, 0);

    const extraRequest = await ExtraHoursRequest.create({
      student: student._id,
      advisor: advisor._id,
      term: termId,
      courses: itemizedSubtotals.map((sub, idx) => ({
        course: requestedCourses[idx].courseId,
        courseCode: sub.courseCode,
        courseName: sub.courseCode, // fallback or populate
        creditHours: sub.creditHours,
        isRepeated: requestedCourses[idx].isRepeated
      })),
      requestedCreditHours: totalRequestedHours,
      itemizedCost: {
        totalHours: totalRequestedHours,
        subtotals: itemizedSubtotals,
        totalCost
      },
      status: 'PENDING'
    });

    return successResponse(res, extraRequest, 'Extra credit hours request submitted successfully', 201);
  } catch (err) {
    next(err);
  }
};

// ==========================================
// Req. 84, 85, 86 — View, search, and filter extra-hours requests (Coordinator)
// ==========================================
exports.getAll = async (req, res, next) => {
  try {
    const { studentId, advisorId, decision, settlementOption, settlementStatus } = req.query;
    let query = {};

    // If logged in as a STUDENT, restrict query to their own student record
    if (req.user.role === 'STUDENT') {
      const student = await Student.findOne({ user: req.user.id });
      if (!student) return successResponse(res, [], 'Student profile not found');
      query.student = student._id;
    } 
    // If logged in as an ADVISOR, automatically restrict query to requests submitted by this advisor
    else if (req.user.role === 'ADVISOR') {
      const advisor = await Advisor.findOne({ user: req.user.id });
      if (!advisor) return successResponse(res, [], 'Advisor profile not found');
      query.advisor = advisor._id;
    } 
    else {
      // Coordinator / Administrator search & filters
      if (studentId) {
        const student = await Student.findOne({ studentId: { $regex: studentId, $options: 'i' } });
        if (student) {
          query.student = student._id;
        } else {
          return successResponse(res, [], 'No requests found for student ID');
        }
      }
      if (advisorId) query.advisor = advisorId;
    }

    if (decision) query.status = decision.toUpperCase();
    if (settlementOption) query.settlementOption = settlementOption.toUpperCase();
    if (settlementStatus) query.settlementStatus = settlementStatus.toUpperCase();

    const requests = await ExtraHoursRequest.find(query)
      .populate({
        path: 'student',
        select: 'studentId major currentSemester',
        populate: { path: 'user', select: 'fullName email' }
      })
      .populate({
        path: 'advisor',
        populate: { path: 'user', select: 'fullName email' }
      })
      .populate('term', 'name')
      .sort({ createdAt: -1 });

    return successResponse(res, requests, 'Extra-hours requests fetched successfully');
  } catch (err) {
    next(err);
  }
};

// ==========================================
// Req. 84 (Single view) & Req. 88 — View specific request details / itemized cost (Student / Coordinator)
// ==========================================
exports.getById = async (req, res, next) => {
  try {
    const request = await ExtraHoursRequest.findById(req.params.id)
      .populate({
        path: 'student',
        select: 'studentId major',
        populate: { path: 'user', select: 'fullName email' }
      })
      .populate({
        path: 'advisor',
        populate: { path: 'user', select: 'fullName email' }
      })
      .populate('term', 'name');

    if (!request) return errorResponse(res, 'Extra-hours request not found', 404);

    // If user is a student, ensure they own the request
    if (req.user.role === 'STUDENT') {
      const student = await Student.findOne({ user: req.user.id });
      if (!student || request.student._id.toString() !== student._id.toString()) {
        return errorResponse(res, 'Forbidden', 403);
      }
    }

    return successResponse(res, request, 'Extra-hours request details fetched');
  } catch (err) {
    next(err);
  }
};

// ==========================================
// Req. 87 — Approve or reject an extra-hours request (Coordinator)
// ==========================================
exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, coordinatorResponse } = req.body; // status: 'APPROVED' or 'REJECTED'

    if (!status || !['APPROVED', 'REJECTED'].includes(status.toUpperCase())) {
      return errorResponse(res, 'Valid status (APPROVED or REJECTED) is required', 400);
    }

    const request = await ExtraHoursRequest.findById(id);
    if (!request) return errorResponse(res, 'Extra-hours request not found', 404);

    request.status = status.toUpperCase();
    if (coordinatorResponse) request.coordinatorResponse = coordinatorResponse;

    await request.save();

    return successResponse(res, request, `Extra-hours request ${status.toLowerCase()} successfully`);
  } catch (err) {
    next(err);
  }
};

exports.getFinancialRecords = async (req, res, next) => {
  try {
    const records = await ExtraHoursRequest.find()
      .populate({
        path: 'student',
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName email' }
      })
      .sort({ createdAt: -1 });

    return successResponse(res, records, 'Financial records fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.refundOrCancel = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // 1. Find the request and populate the student
    const request = await ExtraHoursRequest.findById(id).populate('student');
    if (!request) return errorResponse(res, 'Request not found', 404);

    // 2. Validate status
    if (['REFUNDED', 'CANCELLED'].includes(request.settlementStatus)) {
      return errorResponse(res, 'This request has already been refunded or cancelled', 400);
    }
    if (request.settlementStatus === 'UNSETTLED') {
      return errorResponse(res, 'Cannot refund an unpaid request. It must be PAID or DEFERRED first.', 400);
    }

    const student = request.student;
    const refundType = request.settlementStatus === 'PAID' ? 'WALLET_REFUND' : 'DEFERRED_CANCEL';

    // ====================================================================
    // 3. REVERSE THE MONEY
    // ====================================================================
        if (refundType === 'WALLET_REFUND') {
      console.log("Processing Wallet Refund for Student:", student.studentId);
      console.log("Looking for Wallet linked to User ID:", student.user);
      
      const wallet = await Wallet.findOne({ student: student.user });
      
      if (wallet) {
        console.log("Wallet found! Old balance:", wallet.balance);
        wallet.balance += request.itemizedCost.totalCost;
        await wallet.save();
        console.log("Wallet saved! New balance:", wallet.balance);

        await WalletTransaction.create({
          wallet: wallet._id,
          amount: request.itemizedCost.totalCost,
          type: 'refund',
          relatedRequest: request._id,
          resultingBalance: wallet.balance,
          metadata: { note: 'Extra Hours Refund' }
        });
      } else {
        console.error("❌ WALLET NOT FOUND FOR USER:", student.user);
      }
      request.settlementStatus = 'REFUNDED';
    } else if (refundType === 'DEFERRED_CANCEL') {
      // Find the DeferredCharge by the request ID and update its status to CANCELLED
      // (We don't delete it, so we keep the audit trail)
      await DeferredCharge.findOneAndUpdate(
        { request: request._id },
        { status: 'CANCELLED' }
      );
      request.settlementStatus = 'CANCELLED';
    }

    // ====================================================================
    // 4. REVOKE THE ACADEMICS (Remove courses from schedules)
    // ====================================================================
    const requestedCourseCodes = request.courses.map(c => c.courseCode);

    if (requestedCourseCodes.length > 0) {
      // Remove from Draft Schedule (if it exists)
      const draft = await DraftSchedule.findOne({ student: student._id });
      if (draft) {
        // Remove courses from the courses array
        draft.courses = draft.courses.filter(c => !requestedCourseCodes.includes(c.courseCode));
        // Remove the associated slots
        draft.slots = draft.slots.filter(s => !requestedCourseCodes.includes(s.courseCode));
        await draft.save();
      }

      // Remove from Processed Schedule (if it exists)
      const processed = await ProcessedSchedule.findOne({ student: student._id });
      if (processed) {
        processed.slots = processed.slots.filter(s => !requestedCourseCodes.includes(s.courseCode));
        await processed.save();
      }
    }

    // ====================================================================
    // 5. UPDATE HISTORY & SAVE
    // ====================================================================
    request.status = 'CANCELLED';

     if (!request.refundHistory) {
      request.refundHistory = [];
    }

    request.refundHistory.push({
      refundedBy: req.user.id,
      type: refundType,
      notes: `Reversed ${refundType} by ${req.user.role}`
    });

    await request.save();

    return successResponse(res, request, 'Financial record reversed and schedule updated successfully');
  } catch (err) {
    next(err);
  }
};
// ==========================================
// Delete / Remove stub (if needed)
// ==========================================
// exports.remove = async (req, res, next) => {
//   try {
//     const request = await ExtraHoursRequest.findByIdAndDelete(req.params.id);
//     if (!request) return errorResponse(res, 'Extra-hours request not found', 404);
//     return successResponse(res, { id: req.params.id }, 'Extra-hours request deleted successfully');
//   } catch (err) {
//     next(err);
//   }
// };