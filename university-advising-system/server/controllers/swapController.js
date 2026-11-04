const { successResponse, errorResponse } = require('../utils/responseUtils');
const Student = require('../models/Student');
const SwapRequest = require('../models/SwapRequest');
const AcademicTerm = require('../models/AcademicTerm');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const ProcessedSchedule = require('../models/ProcessedSchedule');

// Controller: Course swap requests workflow
exports.getAll = async (req, res, next) => {
  try {
    const requests = await SwapRequest.find({ status: 'Open' })
      .populate({
        path: 'requester', // <--- This is what the SwapRequest model uses
        select: 'studentId user',
        populate: { path: 'user', select: 'fullName email' }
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
// Req. 38 ... view my submitted requests
exports.getMySwapRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    
    // ONLY NORMLA STUDENTTSSS
    if (student.studentType !== 'NORMAL') {
      return errorResponse(res, 'Whole-schedule swaps are for normal students only', 403);
    }

    const requests = await SwapRequest.find({ requester: student._id }).sort({ createdAt: -1 });
    for (let reqObj of requests) {
      if (reqObj.status === 'Open') {
        const term = await AcademicTerm.findOne({ name: reqObj.term });
        if (term && new Date() > new Date(term.scheduleSwapDeadline)) {
          reqObj.status = 'Expired';
          await reqObj.save();
        }
      }
    } //for the expire 
    return successResponse(res, requests, 'My swap requests fetched');
  } catch (e) { next(e); }
};//natalie


// Req. 39 — Withdraw my open swap request
exports.withdrawSwapRequest = async (req, res, next) => {
  try {
    const request = await SwapRequest.findById(req.params.id);
    
    if (!request || request.status !== 'Open') {
      return errorResponse(res, 'Only open requests can be withdrawn', 400);
    }

    const term = await AcademicTerm.findOne({ name: request.term });
    if (term && new Date() > new Date(term.scheduleSwapDeadline)) {
      return errorResponse(res, 'The schedule swap deadline has passed. You cannot withdraw.', 400);
    }

    request.status = 'Withdrawn';
    await request.save();
    const student = await Student.findById(request.requester);
    if (student) {
      student.workflowStatus = 'Schedule Assigned';
      student.blockingStep = 'None';
      await student.save();
    }
    
    return successResponse(res, {}, 'Swap request withdrawn');
  } catch (e) { next(e); }
};
// Req. 40 — Submit a slot change request
exports.submitSlotChange = async (req, res, next) => {
  try {
    const { courseCode, componentType, currentGroup, preferenceNote } = req.body;
    
    // 1. Find the student
    const student = await Student.findOne({ user: req.user.id });
    if (!student) return errorResponse(res, 'Student not found', 404);

    // 2. Check their schedule status
    const sched = await ProcessedSchedule.findOne({ student: student._id });
    if (!sched || sched.scheduleStatus !== 'Ready for Student Review') {
      return errorResponse(res, 'Can only request changes during Review phase', 400);
    }

    // 👇 NEW: Check the advising deadline (Req. 40 Note)
    const term = await AcademicTerm.findOne({ name: sched.term });
    if (term && new Date() > new Date(term.advisingDeadline)) {
      return errorResponse(res, 'The advising deadline has passed. You cannot request changes.', 400);
    }

    // 3. Save the request
    const request = await SlotChangeRequest.create({
      student: student._id,
      courseCode,
      componentType,
      currentGroup,
      preferenceNote,
      status: 'Pending' // Default
    });
     student.workflowStatus = 'Change Request Pending';
    student.blockingStep = 'Slot-change request awaiting advisor or coordinator decision';
    await student.save();

    return successResponse(res, request, 'Slot change requested', 201);
  } catch (e) { next(e); }
};
// Req. 41 — View my slot-change requests
exports.getMySlotRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    if (!student) return errorResponse(res, 'Student not found', 404);

    const requests = await SlotChangeRequest.find({ student: student._id }).sort({ createdAt: -1 });
    return successResponse(res, requests, 'My slot requests fetched');
  } catch (e) { next(e); }
};
// Req. 42 — Withdraw a pending slot-change request
exports.withdrawSlotRequest = async (req, res, next) => {
  try {
    const request = await SlotChangeRequest.findById(req.params.id);
    
    // Requirement: Only a Pending request may be withdrawn.
    if (!request || request.status !== 'Pending') {
      return errorResponse(res, 'Only pending requests can be withdrawn', 400);
    }

    request.status = 'Withdrawn';
    await request.save();
     const student = await Student.findById(request.student);
    if (student) {
      student.workflowStatus = 'Ready for Student Review';
      student.blockingStep = 'Waiting on student review';
      await student.save();
    }
    
    return successResponse(res, {}, 'Slot request withdrawn');
  } catch (e) { next(e); }
};