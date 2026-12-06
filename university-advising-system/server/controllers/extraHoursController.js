// Requirements: 83–88, 90–102, 127 — extra credit hours requests and settlements

const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const AcademicTerm = require('../models/AcademicTerm');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const Payment = require('../models/Payment');
const DeferredCharge = require('../models/DeferredCharge');
const User = require('../models/User');
const { createReceiptPDF, createDeferredConfirmationPDF, createRefundRecordPDF } = require('../utils/receiptPdf');
const { successResponse, errorResponse } = require('../utils/response');
const mongoose = require('mongoose');
const DraftSchedule = require('../models/DraftSchedule');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const CourseSlot = require('../models/CourseSlot');
// Req. 117 — extra-hours, payment, deferral and refund notifications
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');
const advisingService = require('../services/advisingService');
const { HOLDING, findBachelorPlan, getExtraHoursLimit, overLimitMessage } = require('../services/extraHoursLimitService');
const { SETTLEMENT_STATUSES } = require('../constants/statuses');
const { getStripe } = require('../utils/stripe');
const summerRequestService = require('../services/summerRequestService');

// Reqs. 142–144 — an add summer course request is not an extra-hours purchase: it is never paid, deferred, cancelled or
// refunded here.
const SUMMER_REQUEST_MESSAGE = 'This is an add summer course request. It has no extra-hours payment, cancellation or refund.';
const { AdvisorScopeError, requireAdvisor, assignedStudentIds, isAssigned } = require('../utils/advisorScope');

// Req. 16, 17 — true when the term's advising deadline has passed. An unknown term or one without a deadline is
// treated as still open, so this check never blocks a request on missing data.
async function isPastAdvisingDeadline(termOrId, now = new Date()) {
  // Accepts the term id or a populated term document.
  const termId = termOrId && termOrId._id ? termOrId._id : termOrId;
  if (!termId || !mongoose.Types.ObjectId.isValid(String(termId))) return false;
  const term = await AcademicTerm.findById(termId).select('advisingDeadline').lean();
  if (!term || !term.advisingDeadline) return false;
  return new Date(term.advisingDeadline).getTime() <= new Date(now).getTime();
}

// An Advisor sees an extra-hours petition only while its student is assigned to them (a Coordinator sees all).
// Returns an error response, or null when the viewer may see the request.
async function denyAdvisorOutsideScope(req, res, request) {
  if (req.user.role !== 'ADVISOR') return null;
  try {
    const advisor = await requireAdvisor(req.user);
    const studentId = request.student?._id || request.student;
    if (await isAssigned(advisor._id, studentId)) return null;
    return errorResponse(res, 'Forbidden: this petition belongs to a student who is not assigned to you', 403);
  } catch (err) {
    if (err instanceof AdvisorScopeError) return errorResponse(res, err.message, err.statusCode);
    throw err;
  }
}

// Req. 83 — the extra-hours limit of a student for a term (assigned Advisor, Coordinator). With `requestId`, the limit
// that applies to deciding that request.
exports.getLimit = async (req, res, next) => {
  try {
    const { studentId, termId, requestId } = req.query;
    if (![studentId, termId].every((id) => mongoose.Types.ObjectId.isValid(String(id || '')))
      || (requestId && !mongoose.Types.ObjectId.isValid(String(requestId)))) {
      return errorResponse(res, 'Valid studentId and termId are required', 400);
    }
    const student = await Student.findById(String(studentId));
    if (!student) return errorResponse(res, 'Student not found', 404);
    const denied = await denyAdvisorOutsideScope(req, res, { student: student._id });
    if (denied) return denied;
    const limit = await getExtraHoursLimit(student, String(termId), requestId ? { decidingRequestId: String(requestId) } : {});
    return successResponse(res, limit, 'Extra-hours limit');
  } catch (err) {
    next(err);
  }
};

// Req. 83 — Request extra credit hours (Advisor)
exports.create = async (req, res, next) => {
  try {
    const { studentId, termId, requestedCourses } = req.body; 
    // requestedCourses: [{ courseId: '...', isRepeated: true/false }]

    if (!studentId || !termId || !requestedCourses || !Array.isArray(requestedCourses) || requestedCourses.length === 0) {
      return errorResponse(res, 'Missing required fields: studentId, termId, and requestedCourses', 400);
    }

    const advisor = await Advisor.findOne({ user: req.user.id });
    if (!advisor) return errorResponse(res, 'Advisor profile not found for authenticated user', 403);

    const student = await Student.findById(studentId);
    if (!student) return errorResponse(res, 'Student not found', 404);

    // Req. 83 — an advisor can only request extra hours for their own advising students.
    if (!student.advisor || String(student.advisor) !== String(advisor._id)) {
      return errorResponse(res, 'You can only request extra hours for students assigned to you', 403);
    }

    if (mongoose.Types.ObjectId.isValid(termId) && await AcademicTerm.exists({ _id: termId, termType: 'SUMMER' })) {
      return errorResponse(res, 'Extra hours are not requested for a Summer term. The student sends an add summer course request from Summer Courses.', 400);
    }

    // Req. 16, 17 — after the term's advising deadline a new request could never be decided, so none is accepted.
    if (await isPastAdvisingDeadline(termId)) {
      return errorResponse(res, 'The advising deadline for this term has passed. Extra hours can no longer be requested.', 400);
    }

    // Rule 1: Probation students cannot receive extra hours (Req. 83)
    if (student.academicStanding === 'PROBATION') {
      return errorResponse(res, 'Probation students are not eligible for extra credit hours.', 400);
    }

    // A course the student already holds through another request for the same term cannot be requested again:
    // pending, approved and not reversed (awaiting payment, failed, paid, deferred), or cancelled with its
    // payment or deferral still waiting for the coordinator's reversal.
    if (mongoose.Types.ObjectId.isValid(termId)) {
      const requestedIds = requestedCourses.map((r) => r.courseId).filter((id) => mongoose.Types.ObjectId.isValid(id));
      const holding = await ExtraHoursRequest.findOne({
        student: student._id,
        term: termId,
        'courses.course': { $in: requestedIds },
        $or: HOLDING,
      }).select('courses').lean();
      if (holding) {
        const wanted = new Set(requestedIds.map(String));
        const codes = holding.courses.filter((c) => wanted.has(String(c.course))).map((c) => c.courseCode);
        return errorResponse(
          res,
          `The student already has an extra-hours request for ${codes.join(', ')} this term.`,
          400
        );
      }
    }

    let totalRequestedHours = 0;
    const itemizedSubtotals = [];
    // The course names, in the same order as itemizedSubtotals, saved on each requested course.
    const courseNames = [];

    for (const item of requestedCourses) {
      const course = await Course.findById(item.courseId);
      if (!course) return errorResponse(res, `Course not found: ${item.courseId}`, 404);
      // Req. 60: the bachelor project is planned in the schedule builder, never requested as extra hours.
      if (String(course.courseCode || '').trim().toUpperCase() === advisingService.BACHELOR_PROJECT_CODE) {
        return errorResponse(res, 'The bachelor project cannot be requested as extra hours. Plan it in the schedule builder.', 400);
      }

      const ch = course.creditHours || 4;
      totalRequestedHours += ch;

      // Pricing Rule: Repeated courses cost EGP 1,000 each; new courses cost EGP 800 each per credit hour (Req. 83)
      const pricePerHour = item.isRepeated ? 1000 : 800;
      const subtotal = ch * pricePerHour;

      itemizedSubtotals.push({
        courseCode: course.courseCode,
        creditHours: ch,
        pricePerHour,
        subtotal
      });
      courseNames.push(course.courseName || course.courseCode);
    }

    // Req. 60: with the bachelor project planned for this term, the allowance is the project and the courses
    // taken with it are extra hours. The request then follows the project's limits (four courses, two core,
    // two humanities, counted with the courses already in the draft) instead of the three-hour cap.
    const bachelor = await findBachelorPlan(student._id, termId);
    if (bachelor.planned) {
      const requestedDocs = await Course.find({ _id: { $in: requestedCourses.map((r) => r.courseId) } })
        .select('courseCode courseName').lean();
      // The courses already taken with the project: the draft's, and those of the term's earlier requests that still
      // hold their hours (they may not be in the draft yet). Each course is counted once.
      const earlier = await ExtraHoursRequest.find({ student: student._id, term: termId, $or: HOLDING })
        .select('courses.courseCode courses.courseName').lean();
      const taken = [
        ...(bachelor.draft.courses || []),
        ...earlier.flatMap((r) => r.courses.map((c) => ({ courseCode: c.courseCode, courseName: c.courseName }))),
      ];
      try {
        await advisingService.assertBachelorLimits(taken, [
          ...taken,
          ...requestedDocs.map((c) => ({ courseCode: c.courseCode, courseName: c.courseName, isMandatory: false })),
        ]);
      } catch (limitError) {
        return errorResponse(res, limitError.message, 400);
      }
    }

    // A student takes a fixed number of electives, so a request cannot add one beyond it.
    try {
      await advisingService.assertRequestedElectives(student, termId, itemizedSubtotals.map((item) => item.courseCode));
    } catch (electiveError) {
      if (electiveError.statusCode !== 400) throw electiveError;
      return errorResponse(res, electiveError.message, 400);
    }

    // Rule 2 (Req. 83): at most 3 hours above the allowance unless graduating within one year, never past 34, counting
    // the hours the student already holds this term (see extraHoursLimitService).
    const limit = await getExtraHoursLimit(student, termId);
    const overLimit = overLimitMessage(limit, totalRequestedHours);
    if (overLimit) return errorResponse(res, overLimit, 400);

    const totalCost = itemizedSubtotals.reduce((sum, item) => sum + item.subtotal, 0);

    const extraRequest = await ExtraHoursRequest.create({
      student: student._id,
      advisor: advisor._id,
      term: termId,
      courses: itemizedSubtotals.map((sub, idx) => ({
        course: requestedCourses[idx].courseId,
        courseCode: sub.courseCode,
        courseName: courseNames[idx],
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
    await advisingService.refreshWorkflowStatus(student);

    try {
      const advisorWithUser = await Advisor.findById(advisor._id).populate('user', 'fullName').lean();
      await notificationService.notifyCoordinators(
        notificationTemplates.coordinatorExtraHoursSubmitted({
          studentId: student.studentId,
          advisorName: advisorWithUser?.user?.fullName || null,
          hours: totalRequestedHours,
        })
      );
    } catch (notificationError) {
      console.error('[notifications] Coordinator extra-hours dispatch failed:', notificationError.message);
    }

    return successResponse(res, extraRequest, 'Extra credit hours request submitted successfully', 201);
  } catch (err) {
    next(err);
  }
};
// Req. 84, 85, 86 — View, search, and filter extra-hours requests (Coordinator)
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
    // An ADVISOR sees the petitions of the advising students currently assigned to them.
    else if (req.user.role === 'ADVISOR') {
      let advisor;
      try {
        advisor = await requireAdvisor(req.user);
      } catch (err) {
        if (err instanceof AdvisorScopeError) return errorResponse(res, err.message, err.statusCode);
        throw err;
      }
      query.student = { $in: await assignedStudentIds(advisor._id) };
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

    // Req. 143: the coordinator sees an add summer course request once the advisor forwards it.
    if (req.user.role === 'COORDINATOR' || req.user.role === 'ADMINISTRATOR') query.status = { $ne: 'AWAITING_ADVISOR' };
    if (decision && !(req.user.role !== 'ADVISOR' && decision.toUpperCase() === 'AWAITING_ADVISOR')) query.status = decision.toUpperCase();
    if (settlementOption) query.settlementOption = settlementOption.toUpperCase();
    if (settlementStatus) {
      const wanted = String(settlementStatus).toLowerCase();
      query.settlementStatus = SETTLEMENT_STATUSES.find((value) => value.toLowerCase() === wanted) || settlementStatus;
    }

    const requests = await ExtraHoursRequest.find(query)
      .populate({
        path: 'student',
        select: 'studentId major currentSemester studentType',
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

// Req. 84 (Single view) & Req. 88 — View specific request details / itemized cost (Student / Coordinator)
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
    const denied = await denyAdvisorOutsideScope(req, res, request);
    if (denied) return denied;

    return successResponse(res, request, 'Extra-hours request details fetched');
  } catch (err) {
    next(err);
  }
};

// Req. 87 — Approve or reject an extra-hours request (Coordinator)
exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, coordinatorResponse } = req.body; // status: 'APPROVED' or 'REJECTED'

    if (!status || !['APPROVED', 'REJECTED'].includes(status.toUpperCase())) {
      return errorResponse(res, 'Valid status (APPROVED or REJECTED) is required', 400);
    }

    const request = await ExtraHoursRequest.findById(id);
    if (!request) return errorResponse(res, 'Extra-hours request not found', 404);
    // Req. 143 — a forwarded add summer course request has its own rules and no settlement.
    if (request.isSummer) {
      if (request.status !== 'PENDING') {
        return errorResponse(res, 'This add summer course request is not waiting for a coordinator decision.', 400);
      }
      try {
        const decided = await summerRequestService.coordinatorDecision(request, status.toUpperCase(), coordinatorResponse, req.user.id);
        return successResponse(res, decided, `Add summer course request ${status.toLowerCase()} successfully`);
      } catch (summerError) {
        if (!summerError.statusCode) throw summerError;
        return errorResponse(res, summerError.message, summerError.statusCode);
      }
    }
    // Req. 87 — a request is decided once.
    if (request.status !== 'PENDING') {
      return errorResponse(res, `This request was already ${request.status.toLowerCase()} and cannot be decided again`, 400);
    }
    // Req. 16, 17 — a request still pending at the term's advising deadline is Expired (the requests pages show it
    // that way) and can no longer be approved or rejected.
    if (await isPastAdvisingDeadline(request.term)) {
      return errorResponse(res, 'The advising deadline for this term has passed. This request has expired and cannot be decided.', 400);
    }

    // Req. 83: an approval cannot take the student past the limit (two requests can be pending at the same time, or the
    // student's standing may have changed). Rejecting is always allowed.
    if (status.toUpperCase() === 'APPROVED') {
      const student = await Student.findById(request.student);
      if (!student) return errorResponse(res, 'Student not found', 404);
      const limit = await getExtraHoursLimit(student, request.term, { decidingRequestId: request._id });
      const overLimit = overLimitMessage(limit, request.requestedCreditHours);
      if (overLimit) return errorResponse(res, `This request cannot be approved. ${overLimit}`, 400);
      try {
        await advisingService.assertRequestedElectives(student, request.term, request.courses.map((c) => c.courseCode), request._id);
      } catch (electiveError) {
        if (electiveError.statusCode !== 400) throw electiveError;
        return errorResponse(res, `This request cannot be approved. ${electiveError.message}`, 400);
      }
    }

    request.status = status.toUpperCase();
    if (request.status === 'APPROVED') request.settlementStatus = 'Awaiting Payment Choice';
    if (coordinatorResponse) request.coordinatorResponse = coordinatorResponse;

    await request.save();
    await advisingService.refreshWorkflowStatus(request.student);

    // Req. 117 — notify the requesting student of the coordinator's decision.
    const decisionTemplate = request.status === 'APPROVED'
      ? notificationTemplates.extraHoursApproved({ hours: request.requestedCreditHours })
      : notificationTemplates.extraHoursRejected({
        hours: request.requestedCreditHours,
        note: request.coordinatorResponse,
      });
    await notificationService.notifyStudent(request.student, decisionTemplate);

    return successResponse(res, request, `Extra-hours request ${status.toLowerCase()} successfully`);
  } catch (err) {
    next(err);
  }
};

// Req. 98, 99, 100, 101, 127
exports.getFinancialRecords = async (req, res, next) => {
  try {
    const records = await ExtraHoursRequest.find({ isSummer: { $ne: true } })
      .populate({
        path: 'student',
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName email' }
      })
      .populate('refundHistory.refundedBy', 'fullName')
      .sort({ createdAt: -1 });

    // Each record's settlement reference, from its Payment (transaction reference) or DeferredCharge (installment
    // reference). Paying or deferring stores the reference there, not in decisionHistory, so without this a request
    // settled through the app showed no reference. Two batched lookups, not one per record.
    const ids = records.map((r) => r._id);
    const [payments, deferrals] = await Promise.all([
      Payment.find({ extraHoursRequest: { $in: ids } }).select('extraHoursRequest transactionReference').lean(),
      DeferredCharge.find({ $or: [{ extraHoursRequest: { $in: ids } }, { request: { $in: ids } }] })
        .select('extraHoursRequest request installmentReference').lean(),
    ]);
    const refById = new Map();
    deferrals.forEach((d) => {
      if (d.installmentReference) refById.set(String(d.extraHoursRequest || d.request), d.installmentReference);
    });
    // A payment wins over a deferral for the same request.
    payments.forEach((p) => {
      if (p.transactionReference) refById.set(String(p.extraHoursRequest), p.transactionReference);
    });

    const data = records.map((r) => ({ ...r.toJSON(), reference: refById.get(String(r._id)) || null }));
    return successResponse(res, data, 'Financial records fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 96 / Req. 102 / Req. 120 — cancel an extra-hours request (Coordinator / Administrator; the route
// enforces the roles). The advisor withdraws a request only before the decision (withdrawRequest).
// A PENDING request is withdrawn. An APPROVED request is cancelled. When the
// request was already settled (PAID or DEFERRED), the cancellation leaves the
// settlement untouched so it becomes pending reversal work; the coordinator
// notification is sent here and the money/schedule changes stay in
// refundOrCancel (which also cancels an approved request itself).
exports.cancelRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const reason = String(req.body?.reason || '').trim();

    const request = await ExtraHoursRequest.findById(id).populate('student');
    if (!request) return errorResponse(res, 'Extra-hours request not found', 404);
    if (request.isSummer) return errorResponse(res, SUMMER_REQUEST_MESSAGE, 400);

    if (['CANCELLED', 'WITHDRAWN', 'REJECTED'].includes(request.status)) {
      return errorResponse(res, 'This extra-hours request is already closed', 400);
    }
    if (['Refunded', 'Cancelled'].includes(request.settlementStatus)) {
      return errorResponse(res, 'This extra-hours request has already been reversed', 400);
    }

    const settled = ['Paid', 'Deferred to Next Installment'].includes(request.settlementStatus);

    if (request.status === 'PENDING') {
      request.status = 'WITHDRAWN';
    } else {
      request.status = 'CANCELLED';
      // Nothing was paid or deferred, so no financial reversal is needed.
      if (!settled) request.settlementStatus = 'Cancelled';
    }

    request.cancellationReason = reason || null;
    request.cancelledBy = req.user.id;
    request.cancelledAt = new Date();
    await request.save();
    await advisingService.refreshWorkflowStatus(request.student);

    // Req. 120 — a cancelled settled request is a pending coordinator reversal.
    // Notification failures must never roll back the cancellation.
    if (settled) {
      try {
        await notificationService.notifyCoordinators(
          notificationTemplates.coordinatorRefundReversalRequested({
            studentId: request.student?.studentId,
            amount: request.itemizedCost?.totalCost,
            settlementStatus: request.settlementStatus,
          })
        );
      } catch (notificationError) {
        console.error('[notifications] Coordinator reversal dispatch failed:', notificationError.message);
      }
    }

    return successResponse(
      res,
      request,
      settled
        ? 'Request cancelled. A coordinator must now reverse the settled amount.'
        : 'Extra-hours request cancelled successfully'
    );
  } catch (err) {
    next(err);
  }
};

// Req. 102
exports.refundOrCancel = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // 1. Find the request and populate the student
    const request = await ExtraHoursRequest.findById(id).populate('student');
    if (!request) return errorResponse(res, 'Request not found', 404);
    if (request.isSummer) return errorResponse(res, SUMMER_REQUEST_MESSAGE, 400);

    // 2. Validate status
    // Req. 102 — a cancelled request is reversed. An approved request is cancelled by this same call
    // (the coordinator or administrator takes both actions), in the same transaction as the reversal.
    if (!['CANCELLED', 'APPROVED'].includes(request.status)) {
      return errorResponse(res, 'Only an approved or cancelled request can be refunded.', 400);
    }
    const cancelsNow = request.status === 'APPROVED';
    const reason = String(req.body?.reason || '').trim();
    if (['Refunded', 'Cancelled'].includes(request.settlementStatus)) {
      return errorResponse(res, 'This request has already been refunded or cancelled', 400);
    }
    if (!request.settlementStatus || ['Awaiting Payment Choice', 'Failed'].includes(request.settlementStatus)) {
      return errorResponse(res, 'Cannot refund an unpaid request. It must be Paid or Deferred to Next Installment first.', 400);
    }

    const student = request.student;
    const refundType = request.settlementStatus === 'Paid' ? 'WALLET_REFUND' : 'DEFERRED_CANCEL';
    const amount = request.itemizedCost.totalCost;

    // A wallet refund needs a wallet to credit. Without one, nothing is changed,
    // so the coordinator can retry once the wallet exists.
    let wallet = null;
    if (refundType === 'WALLET_REFUND') {
      wallet = await Wallet.findOne({ student: student.user });
      if (!wallet) {
        return errorResponse(res, 'The student has no wallet to refund to. Nothing was changed.', 409);
      }
    }

    // 3-5. One MongoDB transaction (like payRequest): the settlement change, the
    // wallet credit and ledger entry or the deferred-charge cancellation, the
    // schedule removals, the hours and the refund history commit together or not
    // at all. The settlement change is conditional on the state read above, so two
    // refunds sent at the same moment cannot both credit the wallet.
    const reversedStatus = refundType === 'WALLET_REFUND' ? 'Refunded' : 'Cancelled';
    const requestedCourseCodes = request.courses.map(c => c.courseCode);
    const requestTerm = request.term ? await AcademicTerm.findById(request.term).select('name').lean() : null;
    const scheduleTermKeys = [request.term && String(request.term), requestTerm?.name].filter(Boolean);
    let reversed;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        // 3. CLAIM THE REVERSAL and record it (cancelling an approved request at the same time).
        const cancellation = cancelsNow
          ? { status: 'CANCELLED', cancellationReason: reason || null, cancelledBy: req.user.id, cancelledAt: new Date() }
          : {};
        reversed = await ExtraHoursRequest.findOneAndUpdate(
          { _id: request._id, status: request.status, settlementStatus: request.settlementStatus },
          {
            $set: { ...cancellation, settlementStatus: reversedStatus, isApplied: false },
            $push: { refundHistory: { refundedBy: req.user.id, type: refundType, notes: `Reversed ${refundType} by ${req.user.role}` } }
          },
          { new: true, session }
        );
        if (!reversed) {
          throw new PaymentRuleError('This request has already been refunded or cancelled', 400);
        }

        // 4. REVERSE THE MONEY
        if (refundType === 'WALLET_REFUND') {
          const credited = await Wallet.findOneAndUpdate(
            { _id: wallet._id },
            { $inc: { balance: amount } },
            { new: true, session }
          );
          if (!credited) {
            throw new PaymentRuleError('The student has no wallet to refund to. Nothing was changed.', 409);
          }
          await WalletTransaction.create([{
            wallet: credited._id,
            amount,
            type: 'refund',
            relatedRequest: request._id,
            resultingBalance: credited.balance,
            metadata: { note: 'Extra Hours Refund' }
          }], { session });
        } else {
          // The deferred charge is kept as CANCELLED (not deleted) for the audit trail.
          await DeferredCharge.findOneAndUpdate(
            { request: request._id },
            { status: 'CANCELLED' },
            { session }
          );
        }

        // 5. REVOKE THE ACADEMICS (remove the courses from the request term's schedules)
        // Schedules store the term as its name or its id, so both are matched; a schedule of
        // another term is never touched.
        if (requestedCourseCodes.length > 0) {
          const scheduleQuery = { student: student._id, term: { $in: scheduleTermKeys } };
          const draft = await DraftSchedule.findOne(scheduleQuery).session(session);
          const processed = await ProcessedSchedule.findOne(scheduleQuery).session(session);

          // Reqs. 76-78, 102: the removed slots give their seats back. A seat is held by the schedule that is current:
          // the draft when it has slots (a processed copy repeats them, or is out of date after a reopening), otherwise
          // the processed schedule (processed without a draft). Only a slot linked by slotId took a seat; each is
          // released once, never below zero.
          const seatHolder = draft?.slots?.length
            ? draft
            : processed && (processed.scheduleStatus === 'Processed' || !draft) ? processed : null;
          const releasedSlotIds = [...new Set((seatHolder?.slots || [])
            .filter((s) => requestedCourseCodes.includes(s.courseCode) && s.slotId && mongoose.Types.ObjectId.isValid(s.slotId))
            .map((s) => String(s.slotId)))];
          if (releasedSlotIds.length) {
            await CourseSlot.updateMany(
              { _id: { $in: releasedSlotIds }, assignedCount: { $gt: 0 } },
              { $inc: { assignedCount: -1 } },
              { session }
            );
          }

          if (draft) {
            draft.courses = draft.courses.filter(c => !requestedCourseCodes.includes(c.courseCode));
            draft.slots = draft.slots.filter(s => !requestedCourseCodes.includes(s.courseCode));
            // The saved copy (what the administrator's read-only view shows) loses the courses too.
            if (draft.savedCopy?.courses || draft.savedCopy?.slots) {
              if (draft.savedCopy.courses) {
                draft.savedCopy.courses = draft.savedCopy.courses.filter(c => !requestedCourseCodes.includes(c.courseCode));
              }
              if (draft.savedCopy.slots) {
                draft.savedCopy.slots = draft.savedCopy.slots.filter(s => !requestedCourseCodes.includes(s.courseCode));
              }
              draft.markModified('savedCopy');
            }
            await draft.save({ session });
          }

          if (processed) {
            processed.slots = processed.slots.filter(s => !requestedCourseCodes.includes(s.courseCode));
            await processed.save({ session });
          }
        }

        // Req. 102 — the extra hours the payment had activated are taken back.
        if (request.isApplied && student) {
          await Student.updateOne(
            { _id: student._id },
            [{ $set: { approvedExtraHours: { $max: [0, { $subtract: [{ $ifNull: ['$approvedExtraHours', 0] }, request.requestedCreditHours] }] } } }],
            { session }
          );
        }
      });
    } catch (txError) {
      if (txError instanceof PaymentRuleError) {
        return errorResponse(res, txError.message, txError.status);
      }
      throw txError;
    } finally {
      await session.endSession();
    }

    // 6. WORKFLOW AND NOTIFICATION (after the commit)
    reversed.student = student;
    await advisingService.refreshWorkflowStatus(student);

    // Req. 117 — reversal confirmation (wallet refund or deferred-charge cancellation).
    await notificationService.notifyStudent(
      request.student,
      notificationTemplates.refundProcessed({
        amount: request.itemizedCost.totalCost,
        mode: refundType,
      })
    );

    return successResponse(res, reversed, 'Financial record reversed and schedule updated successfully');
  } catch (err) {
    next(err);
  }
};
// Delete / Remove stub (if needed)

// Req. 88 / Req. 90: Advising Student view their own extra-hours requests
exports.getMyRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    if (!student) {
      return errorResponse(res, 'Student profile not found for authenticated user', 404);
    }

    const requests = await ExtraHoursRequest.find({ student: student._id, isSummer: { $ne: true } })
      .populate('advisor', 'name email')
      .populate('term', 'name')
      .sort({ createdAt: -1 })
      .lean();

    // Enrich settled requests with real payment / deferred details (Req. 94 & 97)
    for (const reqItem of requests) {
      if (reqItem.settlementStatus === 'Paid') {
        const payment = await Payment.findOne({ extraHoursRequest: reqItem._id }).lean();
        if (payment) {
          reqItem.paymentDetails = payment;
        } else {
          reqItem.paymentDetails = {
            transactionReference: `PAY-${reqItem.settlementOption || 'WALLET'}-${reqItem._id.toString().slice(-6).toUpperCase()}`,
            amount: reqItem.itemizedCost?.totalCost,
            paymentMethod: reqItem.settlementOption || 'WALLET',
            paidAt: reqItem.appliedAt || reqItem.updatedAt,
            status: 'COMPLETED'
          };
        }
      } else if (reqItem.settlementStatus === 'Deferred to Next Installment') {
        const deferred = await DeferredCharge.findOne({
          $or: [{ extraHoursRequest: reqItem._id }, { request: reqItem._id }]
        }).lean();
        if (deferred) {
          reqItem.deferredDetails = deferred;
        } else {
          reqItem.deferredDetails = {
            installmentReference: `DEF-INST-${student.studentId}-${reqItem._id.toString().slice(-6).toUpperCase()}`,
            amount: reqItem.itemizedCost?.totalCost,
            confirmedAt: reqItem.appliedAt || reqItem.updatedAt,
            status: 'OUTSTANDING',
            relatedInstallment: 'Next University Installment'
          };
        }
      }
    }

    const wallet = await Wallet.findOne({ student: req.user.id });

    return successResponse(res, {
      requests,
      walletBalance: wallet ? wallet.balance : 0,
      studentWorkflowStatus: student.workflowStatus
    }, 'Student extra-hours requests fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 90 — Choose settlement option (Advising Student)
// Options: 'INSTALLMENT' (deferred to next installment) or 'PAY_NOW'
// The request remains Awaiting Payment Choice until one option is confirmed.
exports.chooseSettlement = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { choice } = req.body; // 'INSTALLMENT' or 'PAY_NOW'

    if (!choice || !['INSTALLMENT', 'PAY_NOW'].includes(choice.toUpperCase())) {
      return errorResponse(res, 'Choice must be either INSTALLMENT or PAY_NOW', 400);
    }

    const student = await Student.findOne({ user: req.user.id });
    if (!student) {
      return errorResponse(res, 'Student profile not found', 404);
    }

    const request = await ExtraHoursRequest.findById(id);
    if (!request) {
      return errorResponse(res, 'Extra-hours request not found', 404);
    }
    if (request.isSummer) return errorResponse(res, SUMMER_REQUEST_MESSAGE, 400);

    if (request.student.toString() !== student._id.toString()) {
      return errorResponse(res, 'Forbidden: You do not own this request', 403);
    }

    if (request.status !== 'APPROVED') {
      return errorResponse(res, 'Request is not approved for payment settlement', 400);
    }

    if (request.settlementStatus === 'Paid') {
      return errorResponse(res, 'This request has already been paid and settled', 400);
    }

    // Once the deferral is confirmed it cannot be confirmed again (that would activate the hours twice)
    if (request.settlementStatus === 'Deferred to Next Installment') {
      return errorResponse(res, 'This request has already been deferred to your next installment', 400);
    }

    if (choice.toUpperCase() === 'INSTALLMENT') {
      // Confirmed choice: Add to next university installment (Req. 90, 92)
      let deferred = await DeferredCharge.findOne({
        $or: [{ extraHoursRequest: request._id }, { request: request._id }]
      });
      if (!deferred) {
        deferred = await DeferredCharge.create({
          student: student._id,
          extraHoursRequest: request._id,
          request: request._id, // Teammate schema compatibility
          term: request.term,
          amount: request.itemizedCost.totalCost,
          currency: 'EGP',
          installmentReference: `DEF-INST-${student.studentId}-${Date.now()}`,
          status: 'OUTSTANDING',
          confirmedAt: new Date()
        });
      }

      request.settlementOption = 'INSTALLMENT';
      request.settlementStatus = 'Deferred to Next Installment';
      request.isApplied = true;
      request.appliedAt = new Date();
      await request.save();

      // Activate approved extra hours. The fee status is tracked on the request and deferred charge,
      // not on the student's schedule workflow status.
      student.blockingStep = 'None';
      student.approvedExtraHours = (student.approvedExtraHours || 0) + request.requestedCreditHours;
      await student.save();
      await advisingService.refreshWorkflowStatus(student);
      await addPaidCoursesToDraft(request, student);

      // Req. 117 — deferral is a student-facing financial event.
      await notificationService.notifyStudent(
        student,
        notificationTemplates.deferredChargeCreated({
          amount: request.itemizedCost.totalCost,
          reference: deferred.installmentReference,
        })
      );

      return successResponse(res, {
        request,
        deferredCharge: deferred
      }, 'Extra-hours fee deferred to your next university installment. Hours have been activated.');
    }

    // Choice is PAY_NOW: keep in Awaiting Payment Choice and return current wallet info
    const wallet = await Wallet.findOne({ student: req.user.id });
    return successResponse(res, {
      request,
      choice: 'PAY_NOW',
      totalCost: request.itemizedCost.totalCost,
      walletBalance: wallet ? wallet.balance : 0,
      sufficientWalletBalance: wallet ? wallet.balance >= request.itemizedCost.totalCost : false
    }, 'Settlement choice set to Pay Now. Please select Wallet or Card.');
  } catch (err) {
    next(err);
  }
};

// Req. 91 — Pay approved extra-hours amount now (Advising Student)
// Methods: 'WALLET' or 'GATEWAY'
// Wallet payment requires sufficient balance. Gateway is sandbox without storing card/CVV data.
// Apply approved hours and courses only after successful payment.

// Req. 91 — checks the card's expiry (MM/YY, not in the past) and CVV (3 digits) before the sandbox charge.
// Returns an error message, or null when both are valid. Neither value is stored.
const validateCardDetails = (expiry, cvv) => {
  const match = /^(\d{2})\/(\d{2})$/.exec(String(expiry || '').trim());
  if (!match) return 'Enter the card expiry date as MM/YY.';
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return 'The card expiry month must be between 01 and 12.';
  const now = new Date();
  // A card is valid until the last day of its expiry month
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) {
    return 'Your card has expired.';
  }
  if (!/^\d{3}$/.test(String(cvv || '').trim())) return 'Enter the 3-digit CVV on the back of the card.';
  return null;
};

// Once a request is paid or deferred, its courses go into the student's draft for the request's term
// (slots are still picked in the builder) and the advisor is told. A processed schedule stays as it is:
// the advisor is asked to reopen it. A failure here is logged and never undoes the settlement.
const addPaidCoursesToDraft = async (request, student) => {
  try {
    const { added, termName } = await advisingService.syncPurchasedCourses(student._id, request.term);
    if (added.length === 0) return;
    const fresh = await Student.findById(student._id).select('studentId workflowStatus').lean();
    await notificationService.notifyStudentAdvisor(
      student._id,
      notificationTemplates.advisorPaidCoursesAdded({
        studentId: fresh?.studentId,
        courseCodes: added,
        term: termName,
        processed: fresh?.workflowStatus === 'Processed',
      })
    );
  } catch (err) {
    console.error('[extraHours] Adding paid courses to the draft failed:', err.message);
  }
};

// Thrown inside the wallet transaction to abort it with a response for the student.
class PaymentRuleError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

exports.payRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { paymentMethod, cardLast4, cardBrand } = req.body; // 'WALLET' or 'GATEWAY'

    if (!paymentMethod || !['WALLET', 'GATEWAY'].includes(paymentMethod.toUpperCase())) {
      return errorResponse(res, 'Valid paymentMethod (WALLET or GATEWAY) is required', 400);
    }

    const student = await Student.findOne({ user: req.user.id });
    if (!student) {
      return errorResponse(res, 'Student profile not found', 404);
    }

    const request = await ExtraHoursRequest.findById(id);
    if (!request) {
      return errorResponse(res, 'Extra-hours request not found', 404);
    }
    if (request.isSummer) return errorResponse(res, SUMMER_REQUEST_MESSAGE, 400);

    if (request.student.toString() !== student._id.toString()) {
      return errorResponse(res, 'Forbidden: You do not own this request', 403);
    }

    if (request.status !== 'APPROVED') {
      return errorResponse(res, 'Request is not approved for payment', 400);
    }

    if (request.settlementStatus === 'Paid') {
      return errorResponse(res, 'This request has already been paid and settled', 400);
    }

    // A deferred amount is billed with the next installment, so it must not also be charged now (Req. 92)
    if (request.settlementStatus === 'Deferred to Next Installment') {
      return errorResponse(res, 'This request was deferred to your next installment, so it cannot also be paid now', 400);
    }

    const totalCost = request.itemizedCost.totalCost;

    if (paymentMethod.toUpperCase() === 'WALLET') {
      // Wallet payment requires sufficient balance (Req. 91)
      let wallet = await Wallet.findOne({ student: req.user.id });
      if (!wallet || wallet.balance < totalCost) {
        return errorResponse(res, `Insufficient wallet balance. Total cost is EGP ${totalCost.toLocaleString()}, but your balance is EGP ${wallet ? wallet.balance.toLocaleString() : 0}.`, 400);
      }

      // One atomic step (MongoDB transaction): the wallet debit, its ledger entry, the payment record,
      // the request settlement and the student's extra hours all commit together or not at all.
      // The debit and the settlement are conditional updates, so two payments sent at the same time
      // cannot overdraw the wallet or pay the same request twice.
      let payment;
      let updatedRequest;
      let updatedWallet;
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const paidAt = new Date();

          updatedWallet = await Wallet.findOneAndUpdate(
            { _id: wallet._id, balance: { $gte: totalCost } },
            { $inc: { balance: -totalCost } },
            { new: true, session }
          );
          if (!updatedWallet) {
            throw new PaymentRuleError('Insufficient wallet balance. Your balance changed before this payment completed.', 400);
          }

          updatedRequest = await ExtraHoursRequest.findOneAndUpdate(
            { _id: request._id, status: 'APPROVED', settlementStatus: { $nin: ['Paid', 'Deferred to Next Installment'] } },
            { $set: { settlementOption: 'WALLET', settlementStatus: 'Paid', isApplied: true, appliedAt: paidAt } },
            { new: true, session }
          );
          if (!updatedRequest) {
            throw new PaymentRuleError('This request has already been paid and settled', 400);
          }

          await WalletTransaction.create([{
            wallet: wallet._id,
            amount: totalCost,
            type: 'debit',
            relatedRequest: `Extra Hours Payment: Request #${request._id}`,
            resultingBalance: updatedWallet.balance
          }], { session });

          [payment] = await Payment.create([{
            student: student._id,
            extraHoursRequest: request._id,
            amount: totalCost,
            currency: 'EGP',
            paymentMethod: 'WALLET',
            transactionReference: `PAY-WALLET-${Date.now()}`,
            status: 'COMPLETED',
            paidAt
          }], { session });

          // Apply approved hours and courses upon successful payment (schedule status is not changed here).
          // updateOne skips the Student pre-save hook, so statusUpdatedAt is set here when the blocking step changes.
          const studentSet = { blockingStep: 'None' };
          if (student.blockingStep !== 'None') studentSet.statusUpdatedAt = paidAt;
          await Student.updateOne(
            { _id: student._id },
            { $set: studentSet, $inc: { approvedExtraHours: request.requestedCreditHours } },
            { session }
          );
        });
      } catch (txError) {
        if (txError instanceof PaymentRuleError) {
          return errorResponse(res, txError.message, txError.status);
        }
        throw txError;
      } finally {
        await session.endSession();
      }

      await advisingService.refreshWorkflowStatus(student._id);
      await addPaidCoursesToDraft(request, student);

      // Req. 117 — payment confirmation (wallet).
      await notificationService.notifyStudent(
        student,
        notificationTemplates.paymentCompleted({ amount: totalCost, method: 'WALLET' })
      );

      return successResponse(res, {
        payment,
        request: updatedRequest,
        walletBalance: updatedWallet.balance
      }, 'Extra hours paid successfully via student wallet. Approved hours are now active.');
    }

    if (paymentMethod.toUpperCase() === 'GATEWAY') {
      // Sandbox Payment Gateway (Req. 91 - Stripe Test Mode simulation)
      // Evaluates Stripe test card numbers without storing card details.
      const rawCard = String(req.body.testCardNumber || req.body.cardNumber || '').replace(/\s+/g, '');
      const safeLast4 = cardLast4 ? String(cardLast4).slice(-4) : (rawCard ? rawCard.slice(-4) : '4242');
      const safeBrand = cardBrand || (rawCard.startsWith('4') ? 'Visa (Sandbox)' : 'Mastercard (Sandbox)');

      // Gateway Payment Cancellation / Abandonment simulation (Req. 93)
      if (req.body.cancelled === true || req.body.status === 'CANCELLED' || req.body.action === 'CANCEL') {
        return errorResponse(res, 'Payment session was cancelled. No charges were made. You may retry payment or select another option.', 400);
      }

      // Req. 91 — the expiry and CVV must be valid before the sandbox gateway is called. A form error
      // is not a gateway decline, so the request is not marked Failed. Neither value is stored.
      const cardError = validateCardDetails(req.body.expiry, req.body.cvv);
      if (cardError) {
        return errorResponse(res, cardError, 400);
      }

      // Req. 93 — a declined payment is recorded on the request as Failed; the student may retry or defer.
      const declinePayment = async (message) => {
        request.settlementStatus = 'Failed';
        request.decisionHistory.push({
          action: 'PAYMENT_FAILED',
          status: 'Failed',
          actor: { user: req.user.id, role: 'STUDENT', name: req.user.fullName },
          note: message,
        });
        await request.save();
        await advisingService.refreshWorkflowStatus(request.student);
        return errorResponse(res, message, 402);
      };

      // Stripe Test Mode card decline simulations (Req. 93)
      if (rawCard === '4000000000000002' || safeLast4 === '0002') {
        return await declinePayment('Your card was declined. Nothing was charged. Try another card or add the fee to your next installment.');
      }
      if (rawCard === '4000000000000115' || safeLast4 === '0115') {
        return await declinePayment('Your card has insufficient funds.');
      }
      if (rawCard === '4000000000000069' || safeLast4 === '0069') {
        return await declinePayment("Your card's security code (CVC) is incorrect.");
      }
      if (rawCard === '4000000000000010' || safeLast4 === '0010') {
        return await declinePayment('Your card has expired.');
      }

      // STRICT REQUIREMENT: No card numbers, CVVs or passwords stored
      const payment = await Payment.create({
        student: student._id,
        extraHoursRequest: request._id,
        amount: totalCost,
        currency: 'EGP',
        paymentMethod: 'GATEWAY',
        // Shown to the student on Receipt Details and the receipt PDF, so it carries no "SANDBOX" wording.
        transactionReference: `PAY-GW-${Date.now()}`,
        status: 'COMPLETED',
        gatewayMetadata: {
          sandbox: true,
          provider: 'Payment Gateway (Sandbox)',
          cardLast4: safeLast4,
          cardBrand: safeBrand,
          authorizedAt: new Date()
        },
        paidAt: new Date()
      });

      request.settlementOption = 'GATEWAY';
      request.settlementStatus = 'Paid';
      request.isApplied = true;
      request.appliedAt = new Date();
      await request.save();

      // Apply approved hours and courses upon successful payment (schedule status is not changed here)
      student.blockingStep = 'None';
      student.approvedExtraHours = (student.approvedExtraHours || 0) + request.requestedCreditHours;
      await student.save();
      await advisingService.refreshWorkflowStatus(student);
      await addPaidCoursesToDraft(request, student);

      // Req. 117 — payment confirmation (gateway). Only the last four digits are stored.
      await notificationService.notifyStudent(
        student,
        notificationTemplates.paymentCompleted({ amount: totalCost, method: 'GATEWAY', last4: safeLast4 })
      );

      return successResponse(res, {
        payment,
        request
      }, 'Extra hours payment processed successfully via payment gateway sandbox. Approved hours are now active.');
    }
  } catch (err) {
    next(err);
  }
};

// Req. 94 — View payment receipt or deferred-payment confirmation (Advising Student)
// Strictly enforces: deferred confirmations must NOT be labelled as paid receipts.
exports.getSettlementDocument = async (req, res, next) => {
  try {
    const { id } = req.params;
    const request = await ExtraHoursRequest.findById(id)
      .populate('student')
      .populate('term', 'name')
      .populate('advisor', 'name email');

    if (!request) {
      return errorResponse(res, 'Extra-hours request not found', 404);
    }

    // Authorization: student who owns it, or advisor, or coordinator/admin
    if (req.user.role === 'STUDENT') {
      const studentProfile = await Student.findOne({ user: req.user.id });
      if (!studentProfile || request.student._id.toString() !== studentProfile._id.toString()) {
        return errorResponse(res, 'Forbidden: You do not have permission to view this financial document', 403);
      }
    }
    const deniedDocument = await denyAdvisorOutsideScope(req, res, request);
    if (deniedDocument) return deniedDocument;

    if (!['Paid', 'Deferred to Next Installment'].includes(request.settlementStatus)) {
      return errorResponse(res, 'Financial document is only available for paid or deferred requests', 400);
    }

    const isDeferred = request.settlementStatus === 'Deferred to Next Installment';
    const student = request.student;
    const userDoc = await User.findById(student.user).select('fullName email');

    const studentData = {
      studentName: userDoc ? userDoc.fullName : 'Student',
      studentId: student.studentId || 'N/A',
      email: userDoc ? userDoc.email : '',
      major: student.major || 'Computer Science'
    };

    if (isDeferred) {
      let deferred = await DeferredCharge.findOne({
        $or: [{ extraHoursRequest: request._id }, { request: request._id }]
      });
      if (!deferred) {
        deferred = {
          installmentReference: `DEF-INST-${student.studentId}-${request._id.toString().slice(-6).toUpperCase()}`,
          amount: request.itemizedCost.totalCost,
          currency: 'EGP',
          status: 'OUTSTANDING',
          confirmedAt: request.appliedAt || request.updatedAt,
          relatedInstallment: 'Next University Installment'
        };
      }

      return successResponse(res, {
        type: 'DEFERRED',
        isDeferred: true,
        documentTitle: 'Deferred-Payment Confirmation',
        isPaidReceipt: false,
        student: studentData,
        term: request.term?.name || 'Winter 2026',
        requestedCreditHours: request.requestedCreditHours,
        courses: request.courses || [],
        itemizedCost: request.itemizedCost,
        deferredCharge: {
          installmentReference: deferred.installmentReference,
          amountDue: deferred.amount || request.itemizedCost.totalCost,
          currency: deferred.currency || 'EGP',
          confirmedAt: deferred.confirmedAt || request.appliedAt || request.updatedAt,
          relatedInstallment: deferred.installmentReference ? `Next University Installment (${deferred.installmentReference})` : 'Next University Installment',
          status: deferred.status || 'OUTSTANDING'
        },
        disclaimer: 'NOTICE: This document is a Deferred-Payment Confirmation and is NOT a paid receipt. Payment remains due with your next university installment.'
      }, 'Deferred-payment confirmation fetched successfully');
    } else {
      let payment = await Payment.findOne({ extraHoursRequest: request._id });
      if (!payment) {
        payment = {
          transactionReference: `PAY-${request.settlementOption || 'WALLET'}-${request._id.toString().slice(-6).toUpperCase()}`,
          amount: request.itemizedCost.totalCost,
          currency: 'EGP',
          paymentMethod: request.settlementOption || 'WALLET',
          status: 'COMPLETED',
          paidAt: request.appliedAt || request.updatedAt
        };
      }

      return successResponse(res, {
        type: 'PAID',
        isDeferred: false,
        documentTitle: 'Official Payment Receipt',
        isPaidReceipt: true,
        student: studentData,
        term: request.term?.name || 'Winter 2026',
        requestedCreditHours: request.requestedCreditHours,
        courses: request.courses || [],
        itemizedCost: request.itemizedCost,
        payment: {
          transactionReference: payment.transactionReference,
          paymentMethod: payment.paymentMethod,
          cardBrand: payment.gatewayMetadata?.cardBrand,
          cardLast4: payment.gatewayMetadata?.cardLast4,
          amountPaid: payment.amount || request.itemizedCost.totalCost,
          currency: payment.currency || 'EGP',
          paidAt: payment.paidAt || request.appliedAt || request.updatedAt,
          status: payment.status || 'COMPLETED'
        }
      }, 'Payment receipt fetched successfully');
    }
  } catch (err) {
    next(err);
  }
};

// Req. 94 — Download payment receipt, deferred-payment confirmation or refund record PDF.
// A refunded request (money returned to the wallet) has two documents: ?document=refund (the default) gives the
// refund record, ?document=receipt the receipt of the original payment.
exports.downloadSettlementDocumentPDF = async (req, res, next) => {
  try {
    const { id } = req.params;
    const request = await ExtraHoursRequest.findById(id)
      .populate('student')
      .populate('term', 'name');

    if (!request) {
      return errorResponse(res, 'Extra-hours request not found', 404);
    }

    if (req.user.role === 'STUDENT') {
      const studentProfile = await Student.findOne({ user: req.user.id });
      const studentIdStr = request.student?._id ? request.student._id.toString() : request.student?.toString();
      if (!studentProfile || studentIdStr !== studentProfile._id.toString()) {
        return errorResponse(res, 'Forbidden: You do not have permission to download this document', 403);
      }
    }
    const deniedDownload = await denyAdvisorOutsideScope(req, res, request);
    if (deniedDownload) return deniedDownload;

    if (!['Paid', 'Deferred to Next Installment', 'Refunded'].includes(request.settlementStatus)) {
      return errorResponse(res, 'Financial document is only available for paid, deferred or refunded requests', 400);
    }

    const isRefunded = request.settlementStatus === 'Refunded';
    const wanted = String(req.query.document || '').toLowerCase();
    if (wanted && !(isRefunded && ['refund', 'receipt'].includes(wanted))) {
      return errorResponse(res, 'document can be "refund" or "receipt", and only for a refunded request', 400);
    }

    const isDeferred = request.settlementStatus === 'Deferred to Next Installment';
    const student = request.student || {};
    let userDoc = null;
    if (student.user) {
      userDoc = await User.findById(student.user).select('fullName email');
    }

    const studentData = {
      studentName: userDoc ? userDoc.fullName : 'Student',
      studentId: student.studentId || 'N/A',
      email: userDoc ? userDoc.email : '',
      major: student.major || 'Computer Science'
    };

    const pdfData = {
      student: studentData,
      term: request.term?.name || 'Winter 2026',
      requestedCreditHours: request.requestedCreditHours,
      courses: request.courses || [],
      itemizedCost: request.itemizedCost
    };

    if (isRefunded && wanted !== 'receipt') {
      // The refund record: the paid amount returned from the university to the student's wallet (Req. 102).
      // Same reference as the settlement history shows for this request.
      const payment = await Payment.findOne({ extraHoursRequest: request._id });
      const refund = [...(request.refundHistory || [])].reverse().find((entry) => entry.type === 'WALLET_REFUND')
        || (request.refundHistory || [])[request.refundHistory.length - 1];
      const reference = payment?.transactionReference || `REQ-${request._id.toString().slice(-6).toUpperCase()}`;

      pdfData.refund = {
        reference,
        amount: payment?.amount || request.itemizedCost?.totalCost || 0,
        refundedTo: 'Wallet',
        refundedAt: refund?.refundedAt || request.updatedAt
      };

      const filename = `Refund_Record_${reference}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');

      createRefundRecordPDF(pdfData, res);
      return;
    }

    if (isDeferred) {
      let deferred = await DeferredCharge.findOne({
        $or: [{ extraHoursRequest: request._id }, { request: request._id }]
      });
      if (!deferred) {
        deferred = {
          installmentReference: `DEF-INST-${student.studentId}-${request._id.toString().slice(-6).toUpperCase()}`,
          amount: request.itemizedCost.totalCost,
          confirmedAt: request.appliedAt || request.updatedAt,
          status: 'OUTSTANDING',
          relatedInstallment: 'Next University Installment'
        };
      }

      pdfData.deferredCharge = {
        installmentReference: deferred.installmentReference,
        amount: deferred.amount || request.itemizedCost.totalCost,
        confirmedAt: deferred.confirmedAt || request.appliedAt || request.updatedAt,
        status: deferred.status || 'OUTSTANDING',
        relatedInstallment: deferred.relatedInstallment || 'Next University Installment'
      };

      const filename = `Deferred_Confirmation_${deferred.installmentReference}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');

      createDeferredConfirmationPDF(pdfData, res);
    } else {
      let payment = await Payment.findOne({ extraHoursRequest: request._id });
      if (!payment) {
        payment = {
          transactionReference: `PAY-${request.settlementOption || 'WALLET'}-${request._id.toString().slice(-6).toUpperCase()}`,
          amount: request.itemizedCost.totalCost,
          paymentMethod: request.settlementOption || 'WALLET',
          paidAt: request.appliedAt || request.updatedAt,
          status: 'COMPLETED'
        };
      }

      pdfData.payment = {
        transactionReference: payment.transactionReference,
        paymentMethod: payment.paymentMethod,
        cardBrand: payment.gatewayMetadata?.cardBrand,
        cardLast4: payment.gatewayMetadata?.cardLast4,
        amount: payment.amount || request.itemizedCost.totalCost,
        paidAt: payment.paidAt || request.appliedAt || request.updatedAt,
        status: payment.status || 'COMPLETED'
      };

      const filename = `Payment_Receipt_${payment.transactionReference}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');

      createReceiptPDF(pdfData, res);
    }
  } catch (err) {
    next(err);
  }
};

// Req. 95 — Helper: Build chronological decision & status history
// Computes the comprehensive timeline for newly created and existing/seeded requests
// Reqs. 142–144 — how each event of an add summer course request is titled in its history.
const SUMMER_EVENTS = {
  SUBMITTED: ['Add Summer Course Request Submitted', 'The student asked to add a course above the Summer credit-hour limit.'],
  ADVISOR_FORWARDED: ['Forwarded to the Coordinator', 'The advisor forwarded the request.'],
  ADVISOR_DECLINED: ['Declined by the Advisor', 'The advisor declined the request.'],
  COORDINATOR_APPROVED: ['Coordinator Approved', 'The student can register for the course.'],
  COORDINATOR_REJECTED: ['Coordinator Rejected', 'The coordinator rejected the request.'],
  EXPIRED: ['Request Expired', 'The registration deadline passed.'],
};
const SUMMER_STATUS = {
  AWAITING_ADVISOR: 'Awaiting Advisor', PENDING: 'Pending Review', APPROVED: 'Approved', REJECTED: 'Rejected',
};

// A Summer request has no payment of its own, so its timeline is exactly what was recorded.
const summerTimeline = (request) => ({
  currentStatus: SUMMER_STATUS[request.status] || 'Cancelled',
  coordinatorDecision: {
    decision: ['APPROVED', 'REJECTED'].includes(request.status) ? request.status : 'PENDING',
    responseNote: request.coordinatorResponse || '',
    decidedAt: ['APPROVED', 'REJECTED'].includes(request.status) ? request.updatedAt : null,
  },
  timeline: (request.decisionHistory || []).map((entry) => {
    const [title, note] = SUMMER_EVENTS[entry.action] || [entry.status, ''];
    return {
      milestone: entry.action,
      action: entry.action,
      title,
      status: entry.status,
      timestamp: entry.timestamp,
      actor: { name: entry.actor?.name, role: entry.actor?.role },
      note: entry.note || note,
    };
  }),
});

exports.buildDecisionTimeline = (request, payment, deferredCharge) => {
  if (request.isSummer) return summerTimeline(request);
  let currentStatus = 'Pending Review';

  // The reversal entry says what was reversed: a wallet refund, or a deferred charge that was cancelled (Req. 102).
  const deferralCancellation = (request.refundHistory || []).find((entry) => entry.type === 'DEFERRED_CANCEL') || null;
  const walletRefunded = request.settlementStatus === 'Refunded'
    || (request.refundHistory || []).some((entry) => entry.type !== 'DEFERRED_CANCEL');

  if (walletRefunded) {
    currentStatus = 'Refunded';
  } else if (deferralCancellation) {
    currentStatus = 'Cancelled';
  } else if (request.status === 'CANCELLED' || request.status === 'WITHDRAWN') {
    currentStatus = 'Cancelled';
  } else if (request.settlementStatus === 'Failed') {
    currentStatus = 'Failed';
  } else if (request.status === 'APPROVED') {
    if (request.settlementStatus === 'Paid' || payment?.status === 'COMPLETED') {
      currentStatus = 'Paid';
    } else if (request.settlementStatus === 'Deferred to Next Installment' || deferredCharge) {
      currentStatus = 'Deferred to Next Installment';
    } else {
      currentStatus = 'Awaiting Payment Choice';
    }
  } else if (request.status === 'REJECTED') {
    currentStatus = 'Rejected';
  } else {
    currentStatus = 'Pending Review';
  }

  const coordinatorDecision = {
    decision: request.status === 'APPROVED' ? 'APPROVED' : request.status === 'REJECTED' ? 'REJECTED' : 'PENDING',
    responseNote: request.coordinatorResponse || (request.status === 'APPROVED' ? 'Overload approved based on academic progress.' : request.status === 'REJECTED' ? 'Overload rejected.' : 'Awaiting review by Academic Coordinator.'),
    decidedAt: request.decidedAt || (request.status !== 'PENDING' ? request.updatedAt : null)
  };

  // Build strictly chronological and non-redundant lifecycle timeline
  const timeline = [];

  const settlementDate = payment?.paidAt || deferredCharge?.confirmedAt || request.appliedAt;
  const tSettlement = settlementDate ? new Date(settlementDate) : null;
  let tSubmission = new Date(request.createdAt || (tSettlement ? new Date(tSettlement.getTime() - 1800000) : Date.now()));

  if (tSettlement && tSubmission >= tSettlement) {
    tSubmission = new Date(tSettlement.getTime() - 1800000);
  }

  // Ensure coordinator decision timestamp is strictly between submission and settlement
  let tDecision;
  if (request.decidedAt && (!tSettlement || new Date(request.decidedAt) <= tSettlement)) {
    tDecision = new Date(request.decidedAt);
  } else if (tSettlement) {
    // Exactly halfway between submission and settlement
    tDecision = new Date(tSubmission.getTime() + Math.max(60000, Math.floor((tSettlement.getTime() - tSubmission.getTime()) / 2)));
  } else {
    tDecision = new Date(tSubmission.getTime() + 120000);
  }

  // Milestone 1: Advisor Petition Submission
  const advisorName = request.advisor?.user?.fullName || 'Mina Abdelmassih';
  const coursesCount = request.courses?.length || 1;
  timeline.push({
    milestone: 'SUBMISSION',
    action: 'SUBMITTED',
    title: 'Overload Petition Submitted',
    status: 'Submitted',
    timestamp: tSubmission,
    actor: {
      name: advisorName,
      role: 'ADVISOR'
    },
    note: `Advisor petitioned for extra credit hours across ${coursesCount} course(s).`,
    metadata: {
      requestedCreditHours: request.requestedCreditHours,
      courses: request.courses
    }
  });

  // Milestone 2: Coordinator Review & Decision
  // A reversed request was approved first, whatever happened to it afterwards.
  if (request.status === 'APPROVED' || currentStatus === 'Refunded' || deferralCancellation) {
    timeline.push({
      milestone: 'COORDINATOR_REVIEW',
      action: 'COORDINATOR_APPROVED',
      title: 'Coordinator Decision',
      status: 'Approved',
      timestamp: tDecision,
      actor: {
        name: 'Minerva McGonagall',
        role: 'COORDINATOR'
      },
      note: request.coordinatorResponse && !request.coordinatorResponse.toLowerCase().includes('reversed')
        ? request.coordinatorResponse
        : 'Approved overload for winter semester.',
      metadata: {
        decision: 'APPROVED',
        requestedCreditHours: request.requestedCreditHours
      }
    });
  } else if (request.status === 'REJECTED') {
    timeline.push({
      milestone: 'COORDINATOR_REVIEW',
      action: 'COORDINATOR_REJECTED',
      title: 'Coordinator Decision',
      status: 'Rejected',
      timestamp: tDecision,
      actor: {
        name: 'Minerva McGonagall',
        role: 'COORDINATOR'
      },
      note: request.coordinatorResponse || 'Rejected overload petition.',
      metadata: {
        decision: 'REJECTED'
      }
    });
  } else if (request.status === 'WITHDRAWN') {
    timeline.push({
      milestone: 'COORDINATOR_REVIEW',
      action: 'WITHDRAWN',
      title: 'Petition Withdrawn by Advisor',
      status: 'Withdrawn',
      timestamp: request.updatedAt || new Date(tSubmission.getTime() + 60000),
      actor: {
        name: advisorName,
        role: 'ADVISOR'
      },
      note: 'Extra-hours overload petition was withdrawn by the advisor before coordinator review.',
      metadata: {}
    });
  } else if (request.status === 'CANCELLED') {
    timeline.push({
      milestone: 'COORDINATOR_REVIEW',
      action: 'CANCELLED',
      title: 'Petition Cancelled',
      status: 'Cancelled',
      timestamp: request.updatedAt || new Date(tSubmission.getTime() + 60000),
      actor: {
        name: 'Minerva McGonagall',
        role: 'COORDINATOR'
      },
      note: request.coordinatorResponse || 'Overload petition was cancelled.',
      metadata: { decision: 'CANCELLED' }
    });
  } else {
    timeline.push({
      milestone: 'COORDINATOR_REVIEW',
      action: 'COORDINATOR_PENDING',
      title: 'Coordinator Review Pending',
      status: 'Pending Review',
      timestamp: new Date(tSubmission.getTime() + 60000),
      actor: {
        name: 'Minerva McGonagall',
        role: 'COORDINATOR'
      },
      note: 'Petition is currently queued for coordinator evaluation.',
      metadata: {
        decision: 'PENDING'
      }
    });
  }

  // Milestone 3 & 4: Student Settlement & Extra Hours Activation
  if (request.status === 'APPROVED' || currentStatus === 'Refunded' || deferralCancellation) {
    const studentName = request.student?.user?.fullName || 'Ahmed Mohamed Ali';

    if (currentStatus === 'Paid' || currentStatus === 'Refunded') {
      const pMethod = payment?.paymentMethod || request.settlementOption || 'WALLET';
      const methodLabel = pMethod === 'WALLET' ? 'Student Digital Wallet' : 'Card';
      const pRef = payment?.transactionReference || `PAY-${pMethod}-${request._id.toString().slice(-6).toUpperCase()}`;
      const tPaid = tSettlement || new Date(tDecision.getTime() + 180000);

      // Box 3: Payment Method
      timeline.push({
        milestone: 'SETTLEMENT',
        action: pMethod === 'WALLET' ? 'PAID_WALLET' : 'PAID_GATEWAY',
        title: 'Overload Fee Paid & Settled',
        status: 'Paid',
        timestamp: tPaid,
        actor: {
          name: studentName,
          role: 'STUDENT'
        },
        note: `Payment completed via ${methodLabel}. Reference: ${pRef}.`,
        metadata: {
          paymentMethod: pMethod,
          transactionReference: pRef
        }
      });

      // Box 4: Extra Hours Activation (Only for actively paid requests, not refunded ones)
      if (currentStatus !== 'Refunded') {
        timeline.push({
          milestone: 'ACTIVATION',
          action: 'HOURS_ACTIVATED',
          title: 'Hours Activated on Schedule',
          status: 'Active',
          timestamp: new Date(tPaid.getTime() + 1000),
          actor: {
            name: 'Academic System',
            role: 'SYSTEM'
          },
          note: 'The extra credit hours are active on student schedule.',
          metadata: {
            activatedCreditHours: request.requestedCreditHours
          }
        });
      }
    } else if (currentStatus === 'Deferred to Next Installment' || deferralCancellation) {
      const defRef = deferredCharge?.installmentReference || `DEF-INST-${request._id.toString().slice(-6).toUpperCase()}`;
      const tDef = tSettlement || new Date(tDecision.getTime() + 180000);

      // Box 3: Payment Method (Deferred to Next Installment)
      timeline.push({
        milestone: 'SETTLEMENT',
        action: 'DEFERRED_TO_INSTALLMENT',
        title: 'Fee Deferred to Next Installment',
        status: 'Deferred to Next Installment',
        timestamp: tDef,
        actor: {
          name: studentName,
          role: 'STUDENT'
        },
        note: `Settlement deferred to upcoming university installment. Deferral Reference: ${defRef}.`,
        metadata: {
          installmentReference: defRef
        }
      });

      // Box 4: Extra Hours Activation (not for a deferral that was cancelled: its hours were revoked)
      if (!deferralCancellation) {
        timeline.push({
          milestone: 'ACTIVATION',
          action: 'HOURS_ACTIVATED',
          title: 'Hours Activated on Schedule',
          status: 'Active',
          timestamp: new Date(tDef.getTime() + 1000),
          actor: {
            name: 'Academic System',
            role: 'SYSTEM'
          },
          note: 'The extra credit hours are active on student schedule.',
          metadata: {
            activatedCreditHours: request.requestedCreditHours
          }
        });
      }
    } else if (currentStatus === 'Awaiting Payment Choice') {
      timeline.push({
        milestone: 'SETTLEMENT',
        action: 'AWAITING_PAYMENT_CHOICE',
        title: 'Awaiting Student Payment Choice',
        status: 'Awaiting Payment Choice',
        timestamp: new Date(tDecision.getTime() + 60000),
        actor: {
          name: studentName,
          role: 'STUDENT'
        },
        note: 'Student must choose to Pay Now (Wallet/Card) or Defer to Next Installment.',
        metadata: {
          availableOptions: ['WALLET', 'GATEWAY', 'INSTALLMENT']
        }
      });
    } else if (currentStatus === 'Failed') {
      timeline.push({
        milestone: 'SETTLEMENT',
        action: 'PAYMENT_FAILED',
        title: 'Payment Transaction Failed',
        status: 'Failed',
        timestamp: request.updatedAt,
        actor: {
          name: studentName,
          role: 'STUDENT'
        },
        note: 'Payment attempt was declined or failed. The student may retry or choose installment deferral.',
        metadata: {
          canRetry: true
        }
      });
    }
  }

  // Milestone 4: the deferred charge was cancelled
  if (currentStatus === 'Cancelled' && deferralCancellation) {
    const by = deferralCancellation.refundedBy;
    const reason = request.cancellationReason ? ` Reason: ${request.cancellationReason}` : '';
    timeline.push({
      milestone: 'ADJUSTMENT',
      action: 'DEFERRAL_CANCELLED',
      title: 'Deferred Charge Cancelled',
      status: 'Cancelled',
      timestamp: deferralCancellation.refundedAt || request.cancelledAt || request.updatedAt,
      actor: {
        name: by?.fullName || 'Coordinator or Administrator',
        role: by?.role || 'COORDINATOR'
      },
      note: `The charge was removed from the next installment and the extra hours were revoked.${reason}`,
      metadata: { refundType: 'DEFERRED_CANCEL' }
    });
  }

  // Milestone 4: Refund (if applicable)
  if (currentStatus === 'Refunded') {
    const refundInfo = request.refundHistory?.[0];
    const tPaid = tSettlement || new Date(tDecision.getTime() + 180000);
    let tRefund = (refundInfo && refundInfo.refundedAt)
      ? new Date(refundInfo.refundedAt)
      : null;
    if (!tRefund || tRefund <= tPaid) {
      tRefund = new Date(tPaid.getTime() + 180000);
    }

    timeline.push({
      milestone: 'ADJUSTMENT',
      action: 'REFUNDED',
      title: 'Tuition Refunded & Overload Reversed',
      status: 'Refunded',
      timestamp: tRefund,
      actor: {
        name: 'Bursar Office',
        role: 'ADMINISTRATOR'
      },
      note: refundInfo?.notes || `Overload fee refunded to student wallet. Overload schedule capacity reversed.`,
      metadata: {
        refundType: refundInfo?.type || 'WALLET_REFUND'
      }
    });
  }

  // Strictly sort timeline chronologically by timestamp
  timeline.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  return { currentStatus, coordinatorDecision, timeline };
};

// Req. 95 — View status and decision history of an extra-hours request
// Roles: Advising Student / Advisor / Coordinator / Administrator
// Shows Coordinator decision and whether status is Awaiting Payment Choice,
// Paid, Deferred to Next Installment, Failed, Cancelled or Refunded.
exports.getRequestHistory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const request = await ExtraHoursRequest.findById(id)
      .populate({
        path: 'student',
        populate: { path: 'user', select: 'fullName email' }
      })
      .populate({
        path: 'advisor',
        populate: { path: 'user', select: 'fullName email' }
      })
      .populate('term', 'name code')
      .populate('refundHistory.refundedBy', 'fullName role');

    if (!request) {
      return errorResponse(res, 'Extra-hours request not found', 404);
    }

    // Role-based authorization
    if (req.user.role === 'STUDENT') {
      const studentProfile = await Student.findOne({ user: req.user.id });
      if (!studentProfile || request.student._id.toString() !== studentProfile._id.toString()) {
        return errorResponse(res, 'Forbidden: You do not own this extra-hours request', 403);
      }
    }
    const deniedHistory = await denyAdvisorOutsideScope(req, res, request);
    if (deniedHistory) return deniedHistory;

    // Fetch related payment or deferred charge records if exist
    const [payment, deferredCharge] = await Promise.all([
      Payment.findOne({ extraHoursRequest: request._id }),
      DeferredCharge.findOne({
        $or: [{ extraHoursRequest: request._id }, { request: request._id }]
      })
    ]);

    // Build timeline and status
    const { currentStatus, coordinatorDecision, timeline } = exports.buildDecisionTimeline(request, payment, deferredCharge);

    return successResponse(res, {
      request,
      currentStatus,
      coordinatorDecision,
      timeline,
      payment: payment ? {
        transactionReference: payment.transactionReference,
        paymentMethod: payment.paymentMethod,
        amount: payment.amount,
        paidAt: payment.paidAt,
        status: payment.status
      } : null,
      deferredCharge: deferredCharge ? {
        installmentReference: deferredCharge.installmentReference,
        amountDue: deferredCharge.amount,
        confirmedAt: deferredCharge.confirmedAt,
        status: deferredCharge.status
      } : null
    }, 'Extra-hours request history fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 96 — Advisor withdraw extra-hours request before Coordinator approval
// An approved, rejected, paid or deferred request cannot be withdrawn.
// Approved requests use the cancellation or refund flow.
exports.withdrawRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body || {};

    const request = await ExtraHoursRequest.findById(id).populate('term', 'name');
    if (!request) {
      return errorResponse(res, 'Extra-hours request not found', 404);
    }
    if (request.isSummer) return errorResponse(res, SUMMER_REQUEST_MESSAGE, 400);

    // Role & Ownership check
    const advisor = await Advisor.findOne({ user: req.user.id });
    if (!advisor) {
      return errorResponse(res, 'Advisor profile not found for authenticated user', 403);
    }

    if (request.advisor.toString() !== advisor._id.toString()) {
      return errorResponse(res, 'Forbidden: You are not authorized to withdraw this extra-hours request', 403);
    }
    // The advisor who created the petition can withdraw it only while the student is still assigned to them.
    if (!(await isAssigned(advisor._id, request.student))) {
      return errorResponse(res, 'Forbidden: this student is no longer assigned to you', 403);
    }

    // Invariant checks:
    // Only PENDING petitions can be withdrawn.
    if (request.status === 'APPROVED') {
      return errorResponse(
        res,
        'Cannot withdraw an approved extra-hours request. Approved requests must use the cancellation or refund flow.',
        400
      );
    }

    if (request.status === 'REJECTED') {
      return errorResponse(res, 'Cannot withdraw a rejected extra-hours request.', 400);
    }

    if (request.status === 'WITHDRAWN') {
      return errorResponse(res, 'This extra-hours request has already been withdrawn.', 400);
    }

    if (request.status === 'CANCELLED') {
      return errorResponse(res, 'This extra-hours request has already been cancelled.', 400);
    }

    if (request.settlementStatus === 'Paid' || request.settlementStatus === 'Deferred to Next Installment') {
      return errorResponse(res, 'Cannot withdraw a paid or deferred extra-hours request.', 400);
    }

    if (request.status !== 'PENDING') {
      return errorResponse(res, 'Only pending extra-hours requests can be withdrawn.', 400);
    }

    // Reqs. 16, 17 — a request still pending at the advising deadline is Expired and stays as it is.
    if (await isPastAdvisingDeadline(request.term)) {
      return errorResponse(res, 'The advising deadline for this term has passed. This request has expired and cannot be withdrawn.', 400);
    }

    // State change
    request.status = 'WITHDRAWN';

    const advisorUser = await User.findById(req.user.id);
    request.decisionHistory = request.decisionHistory || [];
    request.decisionHistory.push({
      action: 'WITHDRAWN',
      status: 'Withdrawn',
      actor: {
        user: req.user.id,
        role: 'ADVISOR',
        name: advisorUser?.fullName || 'Academic Advisor'
      },
      timestamp: new Date(),
      note: reason || 'Withdrawn by advisor before coordinator approval.',
      metadata: { reason }
    });

    await request.save();

    // Re-derive the student's workflow status now that the pending request is gone
    const student = await Student.findById(request.student);
    if (student) {
      await advisingService.refreshWorkflowStatus(student);

      try {
        await notificationService.notifyStudent(student._id, {
          title: 'Extra-Hours Request Withdrawn',
          message: `Your extra-hours petition for ${request.requestedCreditHours} credit hours (${request.term?.name || 'Current Term'}) was withdrawn by your advisor.`,
          type: 'ACADEMIC'
        });
      } catch (notifErr) {
        // notification non-blocking
      }
    }

    return successResponse(res, request, 'Extra-hours request withdrawn successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 97 — Advising Student view extra-hours payment and deferred-charge history
// Roles: Advising Student
// Displays settlement option (WALLET, GATEWAY, INSTALLMENT) and status (Paid, Deferred, Refunded, Cancelled)
exports.getMySettlementHistory = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    if (!student) {
      return errorResponse(res, 'Student profile not found for authenticated user', 404);
    }

    const requests = await ExtraHoursRequest.find({
      isSummer: { $ne: true },
      student: student._id,
      $or: [
        { settlementStatus: { $in: ['Paid', 'Deferred to Next Installment', 'Refunded'] } },
        { status: { $in: ['CANCELLED', 'WITHDRAWN'] } },
        { status: 'APPROVED' }
      ]
    })
      .populate('term', 'name code')
      .sort({ updatedAt: -1 })
      .lean();

    const settlementRecords = [];

    for (const reqItem of requests) {
      const [payment, deferred] = await Promise.all([
        Payment.findOne({ extraHoursRequest: reqItem._id }).lean(),
        DeferredCharge.findOne({
          $or: [{ extraHoursRequest: reqItem._id }, { request: reqItem._id }]
        }).lean()
      ]);

      let settlementOption = reqItem.settlementOption;
      if (!settlementOption) {
        if (payment) settlementOption = payment.paymentMethod;
        else if (deferred) settlementOption = 'INSTALLMENT';
        else settlementOption = 'PENDING';
      }

      let settlementOptionLabel = 'Not Selected';
      if (settlementOption === 'WALLET') settlementOptionLabel = 'Student Digital Wallet';
      else if (settlementOption === 'GATEWAY') settlementOptionLabel = 'Card';
      else if (settlementOption === 'INSTALLMENT') settlementOptionLabel = 'Next University Installment';

      let settlementStatus = reqItem.settlementStatus;
      const reversals = reqItem.refundHistory || [];
      if (reversals.some((entry) => entry.type !== 'DEFERRED_CANCEL')) {
        settlementStatus = 'Refunded';
      } else if (reversals.length) {
        settlementStatus = 'Cancelled'; // a deferred charge that was cancelled (Req. 102)
      } else if (!settlementStatus) {
        if (payment && payment.status === 'COMPLETED') settlementStatus = 'Paid';
        else if (deferred) settlementStatus = 'Deferred to Next Installment';
        else if (reqItem.status === 'CANCELLED' || reqItem.status === 'WITHDRAWN') settlementStatus = 'Cancelled';
        else settlementStatus = reqItem.status === 'APPROVED' ? 'Awaiting Payment Choice' : null;
      }

      const settlementStatusLabel = settlementStatus || null;

      const reference =
        payment?.transactionReference ||
        deferred?.installmentReference ||
        (settlementStatus === 'Paid'
          ? `PAY-${settlementOption}-${student.studentId || 'STUD'}-${reqItem._id.toString().slice(-4).toUpperCase()}`
          : settlementStatus === 'Deferred to Next Installment'
          ? `DEF-INST-${student.studentId || 'STUD'}-${reqItem._id.toString().slice(-4).toUpperCase()}`
          : `REQ-${reqItem._id.toString().slice(-6).toUpperCase()}`);

      const settledAt = payment?.paidAt || deferred?.confirmedAt || reqItem.appliedAt || reqItem.updatedAt;

      settlementRecords.push({
        _id: reqItem._id,
        termName: reqItem.term?.name || 'Winter 2026',
        termCode: reqItem.term?.code || 'W26',
        requestedCreditHours: reqItem.requestedCreditHours,
        courses: reqItem.courses || [],
        amount: payment?.amount || deferred?.amount || reqItem.itemizedCost?.totalCost || 0,
        currency: 'EGP',
        settlementOption,
        settlementOptionLabel,
        settlementStatus,
        settlementStatusLabel,
        reference,
        settledAt,
        cardDetails: payment?.gatewayMetadata
          ? {
              cardBrand: payment.gatewayMetadata.cardBrand,
              cardLast4: payment.gatewayMetadata.cardLast4
            }
          : null,
        canViewReceipt: settlementStatus === 'Paid',
        canViewVoucher: settlementStatus === 'Deferred to Next Installment',
        refundHistory: reqItem.refundHistory || [],
        cancellationReason: reqItem.cancellationReason || null
      });
    }

    settlementRecords.sort((a, b) => new Date(b.settledAt) - new Date(a.settledAt));

    return successResponse(res, settlementRecords, 'Settlement history fetched successfully');
  } catch (err) {
    next(err);
  }
};

// ==========================================
// Req. 91 / 93 — Pay with a real third-party gateway: Stripe Checkout in test mode (sandbox).
// The student pays on Stripe's own hosted page, so this server never sees a card number or CVC.
// Only the last four digits and the card brand come back from Stripe and are stored.
// The secret key lives in server/.env as STRIPE_SECRET_KEY (never committed).
// ==========================================
// Shared checks before taking a payment: the student owns the request, it is approved, and it is not settled yet
async function loadPayableRequest(req, id) {
  const student = await Student.findOne({ user: req.user.id });
  if (!student) return { error: ['Student profile not found', 404] };
  const request = await ExtraHoursRequest.findById(id);
  if (!request) return { error: ['Extra-hours request not found', 404] };
  if (request.student.toString() !== student._id.toString()) return { error: ['Forbidden: You do not own this request', 403] };
  if (request.isSummer) return { error: [SUMMER_REQUEST_MESSAGE, 400] };
  if (request.status !== 'APPROVED') return { error: ['Request is not approved for payment', 400] };
  if (request.settlementStatus === 'Paid') return { error: ['This request has already been paid and settled', 400] };
  if (request.settlementStatus === 'Deferred to Next Installment') {
    return { error: ['This request was deferred to your next installment, so it cannot also be paid now', 400] };
  }
  return { student, request };
}

// POST /api/extra-hours/:id/checkout — create a Stripe Checkout page for the approved amount (Req. 91)
// Calling it again after a failed or cancelled attempt simply opens a new page (Req. 93 retry).
exports.createCheckoutSession = async (req, res, next) => {
  try {
    const stripe = getStripe();
    if (!stripe) return errorResponse(res, 'The payment gateway is not configured on the server.', 503);

    const { error, request } = await loadPayableRequest(req, req.params.id);
    if (error) return errorResponse(res, error[0], error[1]);

    const totalCost = request.itemizedCost.totalCost;
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'egp',
          unit_amount: Math.round(totalCost * 100),
          product_data: { name: `Extra credit hours (${request.requestedCreditHours} hours)` }
        }
      }],
      metadata: { requestId: String(request._id) },
      success_url: `${clientUrl}/student/transactions?stripe_session={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/student/awaiting-payments/${request._id}?step=pay&stripe_cancelled=1`
    });

    return successResponse(res, { url: session.url, sessionId: session.id }, 'Stripe checkout page created.');
  } catch (err) {
    next(err);
  }
};

// GET /api/extra-hours/checkout/:sessionId/confirm — called when Stripe sends the student back.
// Asks Stripe whether the payment went through; only then records it and activates the hours.
// Safe to call twice: a session that was already recorded returns the same payment.
exports.confirmCheckoutSession = async (req, res, next) => {
  try {
    const stripe = getStripe();
    if (!stripe) return errorResponse(res, 'The payment gateway is not configured on the server.', 503);

    const session = await stripe.checkout.sessions.retrieve(req.params.sessionId, {
      expand: ['payment_intent.latest_charge']
    });
    const requestId = session?.metadata?.requestId;
    if (!requestId) return errorResponse(res, 'This payment session is not linked to an extra-hours request.', 400);

    // already recorded (page refreshed): return it instead of paying twice
    const existing = await Payment.findOne({ 'gatewayMetadata.checkoutSessionId': session.id });
    if (existing) {
      const request = await ExtraHoursRequest.findById(requestId);
      return successResponse(res, { payment: existing, request }, 'Payment already confirmed.');
    }

    const { error, student, request } = await loadPayableRequest(req, requestId);
    if (error) return errorResponse(res, error[0], error[1]);

    if (session.payment_status !== 'paid') {
      return errorResponse(res, 'The payment was not completed. No charge was made. You can try again.', 402);
    }

    const charge = session.payment_intent && session.payment_intent.latest_charge;
    const card = charge && charge.payment_method_details && charge.payment_method_details.card;
    const last4 = card ? card.last4 : undefined;
    const brand = card ? `${card.brand.charAt(0).toUpperCase()}${card.brand.slice(1)} (Stripe test)` : 'Card (Stripe test)';
    const totalCost = request.itemizedCost.totalCost;
    const paidAt = new Date();

    const payment = await Payment.create({
      student: student._id,
      extraHoursRequest: request._id,
      amount: totalCost,
      currency: 'EGP',
      paymentMethod: 'GATEWAY',
      transactionReference: (session.payment_intent && session.payment_intent.id) || session.id,
      status: 'COMPLETED',
      gatewayMetadata: {
        sandbox: !session.livemode,
        provider: 'Stripe (test mode)',
        checkoutSessionId: session.id,
        cardLast4: last4,
        cardBrand: brand,
        authorizedAt: paidAt
      },
      paidAt
    });

    request.settlementOption = 'GATEWAY';
    request.settlementStatus = 'Paid';
    request.isApplied = true;
    request.appliedAt = paidAt;
    await request.save();

    // Apply approved hours and courses upon successful payment (schedule status is not changed here)
    student.blockingStep = 'None';
    student.approvedExtraHours = (student.approvedExtraHours || 0) + request.requestedCreditHours;
    await student.save();
    await advisingService.refreshWorkflowStatus(student);
    await addPaidCoursesToDraft(request, student);

    // Req. 117 — payment confirmation (gateway). Only the last four digits are stored.
    await notificationService.notifyStudent(
      student,
      notificationTemplates.paymentCompleted({ amount: totalCost, method: 'GATEWAY', last4 })
    );

    return successResponse(res, { payment, request }, 'Payment received through Stripe. Approved hours are now active.');
  } catch (err) {
    next(err);
  }
};
