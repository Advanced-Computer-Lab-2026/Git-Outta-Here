const { successResponse, errorResponse } = require('../utils/responseUtils');
const User = require('../models/User');
const { hashPassword } = require('../utils/passwordUtils');
const authService = require('../services/authService');

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await authService.login(email, password);
    return successResponse(res, result, 'Login successful');
  } catch (err) {
    next(err);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const result = await authService.forgotPassword(email);
    return successResponse(
      res,
      {}, // deliberately empty — do not leak `sent` to real clients
      'If an account with that email exists, a password reset code has been sent.'
    );
  } catch (err) {
    next(err);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { email, token, newPassword } = req.body;
    const result = await authService.resetPassword({ email, token, newPassword });
    return successResponse(res, result, 'Password reset successfully');
  } catch (err) {
    next(err);
  }
};

// Salma
exports.setupPassword = async (req, res, next) => {
  try {
    const { email, token, newPassword } = req.body;

    if (!email || !token || !newPassword) {
      return errorResponse(res, 'Email, token, and new password are required', 400);
    }

    const user = await User.findOne({ email, setupToken: token });

    if (!user) {
      return errorResponse(res, 'Invalid email or activation token', 400);
    }

    if (user.setupTokenExpires && new Date() > user.setupTokenExpires) {
      return errorResponse(res, 'Activation token has expired', 400);
    }

    const hashedPassword = await hashPassword(newPassword);

    user.password = hashedPassword;
    user.status = 'ACTIVE';
    user.setupToken = undefined;
    user.setupTokenExpires = undefined;
    await user.save();

    return successResponse(res, { email: user.email }, 'Password set successfully. Your account is now active.');
  } catch (err) {
    next(err);
  }
};

exports.getCurrentUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('fullName email role');
    if (!user) {
      return errorResponse(res, 'User not found', 404);
    }
    return successResponse(
      res,
      { user: { id: user._id, name: user.fullName, email: user.email, role: user.role.toLowerCase() } },
      'Current user fetched'
    );
  } catch (err) {
    next(err);
  }
};

// Stateless JWT: the server has nothing to invalidate. This endpoint exists
// for semantic clarity, audit hooks, and future token-blacklist support.
exports.logout = async (req, res) => {
  return successResponse(res, {}, 'Logged out successfully');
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
