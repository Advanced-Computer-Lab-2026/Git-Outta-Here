const DeferredCharge = require('../models/DeferredCharge');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const Student = require('../models/Student');
const { successResponse, errorResponse } = require('../utils/responseUtils');
// Req. 117 — deferral notification
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');

// ==========================================
// Create a Deferred Charge (Called when student chooses "Defer to Installment")
// ==========================================
exports.createDeferredCharge = async (req, res, next) => {
  try {
    const { requestId } = req.body;

    // 1. Verify the request exists, is approved, and is unsettled
    const request = await ExtraHoursRequest.findById(requestId);
    if (!request) return errorResponse(res, 'Request not found', 404);
    
    if (request.status !== 'APPROVED') {
      return errorResponse(res, 'Only approved requests can be deferred', 400);
    }
    if (request.settlementStatus !== 'UNSETTLED') {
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
    request.settlementStatus = 'DEFERRED';
    await request.save();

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

// ==========================================
// Get all outstanding deferred charges for a student
// ==========================================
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