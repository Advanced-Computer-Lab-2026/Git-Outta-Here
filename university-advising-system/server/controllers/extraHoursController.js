const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const AcademicTerm = require('../models/AcademicTerm');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const Payment = require('../models/Payment');
const DeferredCharge = require('../models/DeferredCharge');
const { successResponse, errorResponse } = require('../utils/responseUtils');
const mongoose = require('mongoose');
const DraftSchedule = require('../models/DraftSchedule');
const ProcessedSchedule = require('../models/ProcessedSchedule');
// Req. 117 — extra-hours, payment, deferral and refund notifications
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');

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

    const advisor = await Advisor.findOne({ user: req.user.id });
    if (!advisor) return errorResponse(res, 'Advisor profile not found for authenticated user', 403);

    const student = await Student.findById(studentId);
    if (!student) return errorResponse(res, 'Student not found', 404);

    // Rule 1: Probation students cannot receive extra hours (Req. 83)
    if (student.academicStanding === 'PROBATION') {
      return errorResponse(res, 'Probation students are not eligible for extra credit hours.', 400);
    }

    let totalRequestedHours = 0;
    const itemizedSubtotals = [];

    for (const item of requestedCourses) {
      const course = await Course.findById(item.courseId);
      if (!course) return errorResponse(res, `Course not found: ${item.courseId}`, 404);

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
    }

    // Rule 2: Absolute 34-hour ceiling & graduating within one year rules (Req. 83)
    const sem = student.currentSemester || 5;
    let standardAllowance = 30;
    if (sem <= 4) standardAllowance = 34;
    else if (sem <= 6) standardAllowance = 30;
    else if (sem === 7) standardAllowance = 28;
    else standardAllowance = 24;

    const isGraduatingWithinOneYear = sem >= 7 || student.advisingReason === 'Graduation';
    const maxAllowedHours = isGraduatingWithinOneYear ? 34 : Math.min(34, standardAllowance + 3);

    if (totalRequestedHours > maxAllowedHours) {
      return errorResponse(
        res,
        isGraduatingWithinOneYear
          ? `Students graduating within one year cannot exceed the absolute 34 total credit hours limit (requested: ${totalRequestedHours}).`
          : `Students not graduating within one year may add at most 3 hours above their standard allowance of ${standardAllowance} hours (maximum allowed: ${standardAllowance + 3} hours, requested: ${totalRequestedHours}).`,
        400
      );
    }

    const totalCost = itemizedSubtotals.reduce((sum, item) => sum + item.subtotal, 0);

    const extraRequest = await ExtraHoursRequest.create({
      student: student._id,
      advisor: advisor._id,
      term: termId,
      courses: itemizedSubtotals.map((sub, idx) => ({
        course: requestedCourses[idx].courseId,
        courseCode: sub.courseCode,
        courseName: sub.courseCode,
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

// ==========================================
// Req. 96 / Req. 102 / Req. 120 — cancel or withdraw an extra-hours request.
// A PENDING request is withdrawn. An APPROVED request is cancelled. When the
// request was already settled (PAID or DEFERRED), the cancellation leaves the
// settlement untouched so it becomes pending coordinator reversal work; the
// coordinator notification is sent here and the money/schedule changes stay in
// refundOrCancel.
// ==========================================
exports.cancelRequest = async (req, res, next) => {
  try {
    const { id } = req.params;
    const reason = String(req.body?.reason || '').trim();

    const request = await ExtraHoursRequest.findById(id).populate('student');
    if (!request) return errorResponse(res, 'Extra-hours request not found', 404);

    const role = String(req.user?.role || '').toUpperCase();

    if (role === 'ADVISOR') {
      const advisor = await Advisor.findOne({ user: req.user.id });
      if (!advisor || String(request.advisor) !== String(advisor._id)) {
        return errorResponse(res, 'Only the requesting advisor can cancel this request', 403);
      }
    } else if (role === 'STUDENT') {
      const student = await Student.findOne({ user: req.user.id });
      if (!student || String(request.student?._id || request.student) !== String(student._id)) {
        return errorResponse(res, 'You can only cancel your own extra-hours request', 403);
      }
    }

    if (['CANCELLED', 'WITHDRAWN', 'REJECTED'].includes(request.status)) {
      return errorResponse(res, 'This extra-hours request is already closed', 400);
    }
    if (['REFUNDED', 'CANCELLED'].includes(request.settlementStatus)) {
      return errorResponse(res, 'This extra-hours request has already been reversed', 400);
    }

    const settled = ['PAID', 'DEFERRED'].includes(request.settlementStatus);

    if (request.status === 'PENDING') {
      request.status = 'WITHDRAWN';
    } else {
      request.status = 'CANCELLED';
      // Nothing was paid or deferred, so no financial reversal is needed.
      if (!settled) request.settlementStatus = 'CANCELLED';
    }

    request.cancellationReason = reason || null;
    request.cancelledBy = req.user.id;
    request.cancelledAt = new Date();
    await request.save();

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

    // Req. 117 — reversal confirmation (wallet refund or deferred-charge cancellation).
    await notificationService.notifyStudent(
      request.student,
      notificationTemplates.refundProcessed({
        amount: request.itemizedCost.totalCost,
        mode: refundType,
      })
    );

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

// ==========================================
// Req. 88 / Req. 90: Advising Student view their own extra-hours requests
// ==========================================
exports.getMyRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    if (!student) {
      return errorResponse(res, 'Student profile not found for authenticated user', 404);
    }

    const requests = await ExtraHoursRequest.find({ student: student._id })
      .populate('advisor', 'name email')
      .populate('term', 'name')
      .sort({ createdAt: -1 });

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

// ==========================================
// Req. 90 — Choose settlement option (Advising Student)
// Options: 'INSTALLMENT' (deferred to next installment) or 'PAY_NOW'
// The request remains Awaiting Payment Choice until one option is confirmed.
// ==========================================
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

    if (request.student.toString() !== student._id.toString()) {
      return errorResponse(res, 'Forbidden: You do not own this request', 403);
    }

    if (request.status !== 'APPROVED') {
      return errorResponse(res, 'Request is not approved for payment settlement', 400);
    }

    if (request.settlementStatus === 'PAID') {
      return errorResponse(res, 'This request has already been paid and settled', 400);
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
      request.settlementStatus = 'DEFERRED';
      request.isApplied = true;
      request.appliedAt = new Date();
      await request.save();

      // Update student workflow status and activate approved extra hours
      student.workflowStatus = 'Deferred to Next Installment';
      student.blockingStep = 'None';
      student.approvedExtraHours = (student.approvedExtraHours || 0) + request.requestedCreditHours;
      await student.save();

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
    }, 'Settlement choice set to Pay Now. Please select Wallet or Payment Gateway.');
  } catch (err) {
    next(err);
  }
};

// ==========================================
// Req. 91 — Pay approved extra-hours amount now (Advising Student)
// Methods: 'WALLET' or 'GATEWAY'
// Wallet payment requires sufficient balance. Gateway is sandbox without storing card/CVV data.
// Apply approved hours and courses only after successful payment.
// ==========================================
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

    if (request.student.toString() !== student._id.toString()) {
      return errorResponse(res, 'Forbidden: You do not own this request', 403);
    }

    if (request.status !== 'APPROVED') {
      return errorResponse(res, 'Request is not approved for payment', 400);
    }

    if (request.settlementStatus === 'PAID') {
      return errorResponse(res, 'This request has already been paid and settled', 400);
    }

    const totalCost = request.itemizedCost.totalCost;

    if (paymentMethod.toUpperCase() === 'WALLET') {
      // Wallet payment requires sufficient balance (Req. 91)
      let wallet = await Wallet.findOne({ student: req.user.id });
      if (!wallet || wallet.balance < totalCost) {
        return errorResponse(res, `Insufficient wallet balance. Total cost is EGP ${totalCost.toLocaleString()}, but your balance is EGP ${wallet ? wallet.balance.toLocaleString() : 0}.`, 400);
      }

      // Deduct balance and record transaction
      wallet.balance -= totalCost;
      await wallet.save();

      await WalletTransaction.create({
        wallet: wallet._id,
        amount: totalCost,
        type: 'debit',
        relatedRequest: `Extra Hours Payment: Request #${request._id}`,
        resultingBalance: wallet.balance
      });

      const payment = await Payment.create({
        student: student._id,
        extraHoursRequest: request._id,
        amount: totalCost,
        currency: 'EGP',
        paymentMethod: 'WALLET',
        transactionReference: `PAY-WALLET-${Date.now()}`,
        status: 'COMPLETED',
        paidAt: new Date()
      });

      request.settlementOption = 'WALLET';
      request.settlementStatus = 'PAID';
      request.isApplied = true;
      request.appliedAt = new Date();
      await request.save();

      // Apply approved hours and courses upon successful payment
      student.workflowStatus = 'Ready to Process';
      student.blockingStep = 'None';
      student.approvedExtraHours = (student.approvedExtraHours || 0) + request.requestedCreditHours;
      await student.save();

      // Req. 117 — payment confirmation (wallet).
      await notificationService.notifyStudent(
        student,
        notificationTemplates.paymentCompleted({ amount: totalCost, method: 'WALLET' })
      );

      return successResponse(res, {
        payment,
        request,
        walletBalance: wallet.balance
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

      // Stripe Test Mode card decline simulations (Req. 93)
      if (rawCard === '4000000000000002' || safeLast4 === '0002') {
        return errorResponse(res, 'Your card was declined by the payment gateway. Please try another card or choose installment deferral.', 402);
      }
      if (rawCard === '4000000000000115' || safeLast4 === '0115') {
        return errorResponse(res, 'Your card has insufficient funds.', 402);
      }
      if (rawCard === '4000000000000069' || safeLast4 === '0069') {
        return errorResponse(res, "Your card's security code (CVC) is incorrect.", 402);
      }
      if (rawCard === '4000000000000010' || safeLast4 === '0010') {
        return errorResponse(res, 'Your card has expired.', 402);
      }

      // STRICT REQUIREMENT: No card numbers, CVVs or passwords stored
      const payment = await Payment.create({
        student: student._id,
        extraHoursRequest: request._id,
        amount: totalCost,
        currency: 'EGP',
        paymentMethod: 'GATEWAY',
        transactionReference: `PAY-GW-SANDBOX-${Date.now()}`,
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
      request.settlementStatus = 'PAID';
      request.isApplied = true;
      request.appliedAt = new Date();
      await request.save();

      // Apply approved hours and courses upon successful payment
      student.workflowStatus = 'Ready to Process';
      student.blockingStep = 'None';
      student.approvedExtraHours = (student.approvedExtraHours || 0) + request.requestedCreditHours;
      await student.save();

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
