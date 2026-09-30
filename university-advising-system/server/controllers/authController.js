const { successResponse, errorResponse } = require('../utils/responseUtils');

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await authService.login(email, password);
    return successResponse(res, result, 'Login successful');
  } catch (err) {
    // Let the global errorHandler format the response consistently.
    next(err);
  }
};

// Controller: User authentication, login, refresh, logout, password recovery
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
