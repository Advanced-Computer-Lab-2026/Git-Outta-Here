const { successResponse, errorResponse } = require('../utils/responseUtils');
const Student = require('../models/Student');
const SwapRequest = require('../models/SwapRequest');
const AcademicTerm = require('../models/AcademicTerm');

// Controller: Course swap requests workflow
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
// Req. 38 ... view my submitted requests
exports.getMySwapRequests = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id });
    
    // ONLY NORMLA STUDENTTSSS
    if (student.studentType !== 'NORMAL') {
      return errorResponse(res, 'Whole-schedule swaps are for normal students only', 403);
    }

    const requests = await SwapRequest.find({ requester: student._id }).sort({ createdAt: -1 });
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
    
    return successResponse(res, {}, 'Swap request withdrawn');
  } catch (e) { next(e); }
};