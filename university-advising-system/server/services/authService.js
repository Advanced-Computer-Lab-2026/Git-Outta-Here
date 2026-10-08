const jwt = require('jsonwebtoken');

const User = require('../models/User');
const Student = require('../models/Student');
const emailService = require('./emailService');
const { hashPassword, comparePassword } = require('../utils/passwordUtils');
const generateOtp = require('../utils/generateOtp');
const {
  isGucStaffEmail,
  isGucStudentEmail
} = require('../utils/emailValidator');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../config/env');
const userProfileService = require('./userProfileService');

// Req 2.0 — password reset via OTP.
const RESET_OTP_LENGTH = 6;
const RESET_OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Build a 4xx error the global errorHandler can render consistently.
 */
function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

class AuthService {
  /* ------------------------------------------------------------------ */
  /*  Req 1.0 — login (unchanged)                                        */
  /* ------------------------------------------------------------------ */

  async login(rawEmail, password) {
    if (typeof rawEmail !== 'string' || typeof password !== 'string') {
      throw httpError(400, 'Email and password are required');
    }

    const email = rawEmail.trim().toLowerCase();

    const isStaffDomain = isGucStaffEmail(email);
    const isStudentDomain = isGucStudentEmail(email);
    if (!isStaffDomain && !isStudentDomain) {
      throw httpError(401, 'Invalid email or password');
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      throw httpError(401, 'Invalid email or password');
    }

    const passwordMatches = await comparePassword(password, user.password);
    if (!passwordMatches) {
      throw httpError(401, 'Invalid email or password');
    }

    if (user.role === 'STUDENT' && !isStudentDomain) {
      throw httpError(401, 'Invalid email or password');
    }
    if (user.role !== 'STUDENT' && !isStaffDomain) {
      throw httpError(401, 'Invalid email or password');
    }

    if (user.status !== 'ACTIVE') {
      throw httpError(403, 'Account is deactivated. Please contact the administration.');
    }

    if (user.role === 'STUDENT') {
      const student = await Student.findOne({ user: user._id }).select('enrollmentStatus');
      if (!student) {
        throw httpError(401, 'Invalid email or password');
      }
      if (student.enrollmentStatus !== 'ACTIVE') {
        throw httpError(403, 'Account is deactivated. Please contact the administration.');
      }
    }

    const profile = await userProfileService.buildProfile(user._id);
    const token = jwt.sign(
      { id: user._id.toString(), email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
    return { token, user: profile };
  }

  /* ------------------------------------------------------------------ */
  /*  Req 2.0 — forgot / reset password                                  */
  /* ------------------------------------------------------------------ */

  async forgotPassword(rawEmail) {
    if (typeof rawEmail !== 'string') {
      // Validator would normally catch this; service stays defensive.
      return { sent: false };
    }

    const email = rawEmail.trim().toLowerCase();

    // Silent exit for unknown / inactive accounts — same external behaviour.
    const user = await User.findOne({ email });
    if (!user || user.status !== 'ACTIVE') {
      console.log(`Forgot password request for unknown or inactive email: ${email}`);
      return { sent: false };
    }

    const otp = generateOtp(RESET_OTP_LENGTH);
    const hashedOtp = await hashPassword(otp);

    user.passwordResetToken = hashedOtp;
    user.passwordResetExpires = new Date(Date.now() + RESET_OTP_TTL_MS);
    await user.save();

    const emailResult = await emailService.execute({
      template: 'PASSWORD_RESET_OTP',
      email: user.email,
      name: user.fullName,
      token: otp
    });

    if (!emailResult.success) {
      console.error(`[forgotPassword] Email delivery failed for ${email}:`, emailResult.error);
      // Still return { sent: true } silently to the client for security,
      // but at least YOU know it failed.
    }

    return { sent: true };
  }

  async resetPassword({ email: rawEmail, token, newPassword }) {
    if (
      typeof rawEmail !== 'string' ||
      typeof token !== 'string' ||
      typeof newPassword !== 'string'
    ) {
      throw httpError(400, 'Invalid or expired reset code');
    }

    const email = rawEmail.trim().toLowerCase();
    const otp = token.trim();

    const user = await User.findOne({ email })
      .select('+passwordResetToken +passwordResetExpires');

    // No user, or no pending reset at all.
    if (!user || !user.passwordResetToken || !user.passwordResetExpires) {
      throw httpError(400, 'Invalid or expired reset code');
    }

    // Expired OTP.
    if (user.passwordResetExpires.getTime() < Date.now()) {
      throw httpError(400, 'Reset code has expired. Please request a new one.');
    }

    // Wrong OTP for this email → 401 per spec.
    const otpMatches = await comparePassword(otp, user.passwordResetToken);
    if (!otpMatches) {
      throw httpError(401, 'Incorrect reset code. Please check your email and try again.');
    }

    user.password = await hashPassword(newPassword);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    return { email: user.email };
  }
}

module.exports = new AuthService();