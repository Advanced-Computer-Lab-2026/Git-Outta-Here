// Requirements: 1, 2, 3, 4 — login, password reset, logout, current user

const { successResponse, errorResponse } = require('../utils/response');
const User = require('../models/User');
const { hashPassword } = require('../utils/password');
const authService = require('../services/authService');
const userProfileService = require('../services/userProfileService');
const Advisor = require('../models/Advisor');
const RegisteredStaff = require('../models/RegisteredStaff');
const crypto = require('crypto');
const { MIN_PASSWORD_LENGTH } = require('../validators/authValidator');

// Req. 1
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await authService.login(email, password);
    return successResponse(res, result, 'Login successful');
  } catch (err) {
    next(err);
  }
};

// Req. 2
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

// Req. 2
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
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const { token, newPassword } = req.body;

    if (!email || typeof token !== 'string' || typeof newPassword !== 'string') {
      return errorResponse(res, 'Email, token, and new password are required', 400);
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return errorResponse(res, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`, 400);
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const staff = await RegisteredStaff.findOne({
      email,
      setupInvitationTokenHash: tokenHash
    }).select('+setupInvitationTokenHash +setupInvitationExpiresAt');
    if (!staff) {
      const legacyUser = await User.findOne({ email, setupToken: token })
        .select('+setupToken +setupTokenExpires');
      if (legacyUser) {
        if (!legacyUser.setupTokenExpires || new Date() > legacyUser.setupTokenExpires) {
          return errorResponse(res, 'Activation token has expired', 400);
        }
        legacyUser.password = await hashPassword(newPassword);
        legacyUser.status = 'ACTIVE';
        legacyUser.setupToken = undefined;
        legacyUser.setupTokenExpires = undefined;
        await legacyUser.save();
        return successResponse(res, { email: legacyUser.email }, 'Password set successfully. Your account is now active.');
      }
      return errorResponse(res, 'Invalid email or activation token', 400);
    }

    if (!staff.setupInvitationExpiresAt || new Date() > staff.setupInvitationExpiresAt) {
      return errorResponse(res, 'Activation token has expired', 400);
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return errorResponse(res, 'An account with this email already exists', 409);
    }

    const hashedPassword = await hashPassword(newPassword);
    let user;
    let advisor;

    try {
      user = await User.create({
        fullName: staff.fullName,
        email: staff.email,
        password: hashedPassword,
        role: 'ADVISOR',
        status: 'ACTIVE',
        registeredStaff: staff._id
      });
      advisor = await Advisor.create({ user: user._id, status: 'ACTIVE' });
      staff.setupInvitationTokenHash = undefined;
      staff.setupInvitationExpiresAt = undefined;
      await staff.save();
    } catch (creationError) {
      if (advisor) await Advisor.deleteOne({ _id: advisor._id });
      if (user) await User.deleteOne({ _id: user._id });
      if (creationError.code === 11000) {
        return errorResponse(res, 'An account with this email already exists', 409);
      }
      throw creationError;
    }

    return successResponse(res, { email: user.email }, 'Password set successfully. Your account is now active.');
  } catch (err) {
    next(err);
  }
};

// Req. 4
exports.getCurrentUser = async (req, res, next) => {
  try {
    const profile = await userProfileService.buildProfile(req.user.id);
    if (!profile) {
      return errorResponse(res, 'User not found', 404);
    }
    return successResponse(res, { user: profile }, 'Current user fetched');
  } catch (err) {
    next(err);
  }
};

// Stateless JWT: the server has nothing to invalidate. This endpoint exists
// for semantic clarity, audit hooks, and future token-blacklist support.
// Req. 3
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
