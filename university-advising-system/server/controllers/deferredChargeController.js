// Requirements: 92, 94, 97, 98 — deferred extra-hours charges

const DeferredCharge = require('../models/DeferredCharge');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const Student = require('../models/Student');
const User = require('../models/User');
const { createDeferredConfirmationPDF } = require('../utils/receiptPdf');
const { successResponse, errorResponse } = require('../utils/response');
// Req. 117 — deferral notification
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');
const advisingService = require('../services/advisingService');

// Create a Deferred Charge (Called when student chooses "Defer to Installment")
// Req. 92
exports.createDeferredCharge = async (req, res, next) => {
  try {
    const { requestId } = req.body;

    // 1. Verify the request exists, is approved, and is unsettled
    const request = await ExtraHoursRequest.findById(requestId);
    if (!request) return errorResponse(res, 'Request not found', 404);
    
    if (request.status !== 'APPROVED') {
      return errorResponse(res, 'Only approved requests can be deferred', 400);
    }
    if (request.settlementStatus && !['Awaiting Payment Choice', 'Failed'].includes(request.settlementStatus)) {
      return errorResponse(res, 'This request has already been settled', 400);
    }

    // 2. Create the Deferred Charge
    const deferredCharge = await DeferredCharge.create({
      student: request.student,
      request: request._id,
      amount: request.itemizedCost.totalCost,
      status: 'OUTSTANDING'
    });

    // 3. Update the ExtraHoursRequest to reflect the deferral
    request.settlementOption = 'INSTALLMENT';
    request.settlementStatus = 'Deferred to Next Installment';
    await request.save();
    await advisingService.refreshWorkflowStatus(request.student);

    // Req. 117 — the student is told their fee moved to the next installment.
    await notificationService.notifyStudent(
      request.student,
      notificationTemplates.deferredChargeCreated({
        amount: request.itemizedCost.totalCost,
        reference: deferredCharge.installmentReference,
      })
    );

    return successResponse(res, deferredCharge, 'Deferred charge created successfully', 201);
  } catch (err) {
    next(err);
  }
};

// Get all outstanding deferred charges for a student
// Req. 97
exports.getMyDeferredCharges = async (req, res, next) => {
  try {
    // req.user.id is the User ID. We need to find the Student profile.
    const student = await Student.findOne({ user: req.user.id });
    if (!student) return errorResponse(res, 'Student profile not found', 404);

    const charges = await DeferredCharge.find({ 
      student: student._id, 
      status: 'OUTSTANDING' 
    }).populate('request', 'requestedCreditHours itemizedCost');

    return successResponse(res, charges, 'Deferred charges fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 98
exports.getAllDeferredCharges = async (req, res, next) => {
  try {
    const charges = await DeferredCharge.find({ status: 'OUTSTANDING' })
      .populate({
        path: 'student',
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName email' }
      })
      .populate('request', 'requestedCreditHours')
      .sort({ createdAt: -1 });

    return successResponse(res, charges, 'All deferred charges fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 94: Download official deferred-payment confirmation PDF (STRICTLY NOT A PAID RECEIPT)
exports.downloadConfirmationPDF = async (req, res, next) => {
  try {
    const { id } = req.params;
    const charge = await DeferredCharge.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { installmentReference: id }]
    }).populate('student').populate('request');

    if (!charge) {
      return errorResponse(res, 'Deferred charge not found', 404);
    }

    if (req.user.role === 'STUDENT') {
      const studentProfile = await Student.findOne({ user: req.user.id });
      if (!studentProfile || charge.student._id.toString() !== studentProfile._id.toString()) {
        return errorResponse(res, 'Forbidden: You do not own this deferred charge', 403);
      }
    }

    const student = charge.student;
    const userDoc = await User.findById(student.user).select('fullName email');
    const extraHoursReq = charge.request || {};

    const pdfData = {
      student: {
        studentName: userDoc ? userDoc.fullName : 'Student',
        studentId: student.studentId || 'N/A',
        email: userDoc ? userDoc.email : '',
        major: student.major || 'Computer Science'
      },
      term: 'Winter 2026',
      requestedCreditHours: extraHoursReq.requestedCreditHours || 4,
      courses: extraHoursReq.courses || [],
      itemizedCost: extraHoursReq.itemizedCost || {
        totalHours: extraHoursReq.requestedCreditHours || 4,
        totalCost: charge.amount
      },
      deferredCharge: {
        installmentReference: charge.installmentReference || `DEF-INST-${student.studentId}`,
        amount: charge.amount,
        confirmedAt: charge.confirmedAt,
        status: charge.status,
        relatedInstallment: 'Next University Installment'
      }
    };

    const filename = `Deferred_Confirmation_${charge.installmentReference || 'VOUCHER'}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    createDeferredConfirmationPDF(pdfData, res);
  } catch (err) {
    next(err);
  }
};