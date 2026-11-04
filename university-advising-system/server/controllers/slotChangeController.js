const { successResponse, errorResponse } = require('../utils/responseUtils');

// Controller: Course slot change requests
exports.getAll = async (req, res, next) => {
  try {
    const requests = await SlotChangeRequest.find({ status: 'Pending' })
      .populate({
        path: 'student',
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
