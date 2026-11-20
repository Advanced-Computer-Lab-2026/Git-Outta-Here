// Requirements: 10 — activate/deactivate user accounts

const User = require('../models/User');
const { successResponse, errorResponse } = require('../utils/response');

// Controller: User account CRUD and role updates
exports.getAll = async (req, res, next) => {
  try {
    const users = await User.find().select('fullName email role status');
    return successResponse(res, users, 'Users fetched successfully');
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

// Req. 10
exports.updateStatus = async (req, res, next) => {
  try {
     if (!req.body.id || !req.body.status) {
      return errorResponse(res, 'Missing required fields: id and status', 400);
    }
    if (!['ACTIVE', 'INACTIVE'].includes(req.body.status)) {
      return errorResponse(res, 'Invalid status value. Must be either ACTIVE or INACTIVE', 400);
    }
    
    const updatedUser = await User.findByIdAndUpdate(req.body.id, { status: req.body.status }, { new: true });
    return successResponse(res, updatedUser, 'Status updated successfully');
  } catch (err) {
    next(err);
  }
};
