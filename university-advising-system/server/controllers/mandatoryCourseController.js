const { successResponse, errorResponse } = require('../utils/responseUtils');
const advisingService = require('../services/advisingService');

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

exports.respondToRequest = async (req, res, next) => {
  try {
    const { status, note } = req.body;
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return errorResponse(res, 'Invalid status. Must be APPROVED or REJECTED', 400);
    }

    const updatedRequest = await advisingService.processRemovalRequest(
      req.params.id,
      status,
      note
    );

    return successResponse(res, updatedRequest, `Request ${status.toLowerCase()} successfully`);
  } catch (err) {
    next(err);
  }
};


