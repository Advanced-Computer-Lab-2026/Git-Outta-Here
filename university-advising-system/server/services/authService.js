const jwt = require('jsonwebtoken');

const User = require('../models/User');
const Student = require('../models/Student');
const { comparePassword } = require('../utils/passwordUtils');
const {
  isGucStaffEmail,
  isGucStudentEmail
} = require('../utils/emailValidator');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../config/env');

/**
 * Build a 4xx error the global errorHandler can render consistently.
 */
function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

class AuthService {
  async login(rawEmail, password) {
    if (typeof rawEmail !== 'string' || typeof password !== 'string') {
      throw httpError(400, 'Email and password are required');
    }

    const email = rawEmail.trim().toLowerCase();

    // 1) Domain must be a GUC domain at all (defense-in-depth; validator already checks).
    const isStaffDomain = isGucStaffEmail(email);
    const isStudentDomain = isGucStudentEmail(email);
    if (!isStaffDomain && !isStudentDomain) {
      // Do not reveal which part failed.
      throw httpError(401, 'Invalid email or password');
    }

    // 2) Look up the user WITH the password field (select:false in schema).
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      throw httpError(401, 'Invalid email or password');
    }

    // 3) Verify password.
    const passwordMatches = await comparePassword(password, user.password);
    if (!passwordMatches) {
      throw httpError(401, 'Invalid email or password');
    }

    // 4) Domain ↔ role cross-check.
    //    STUDENT must use @student.guc.edu.eg; everyone else must use @guc.edu.eg.
    if (user.role === 'STUDENT' && !isStudentDomain) {
      throw httpError(401, 'Invalid email or password');
    }
    if (user.role !== 'STUDENT' && !isStaffDomain) {
      throw httpError(401, 'Invalid email or password');
    }

    // 5) Account status on the base user.
    if (user.status !== 'ACTIVE') {
      throw httpError(403, 'Account is deactivated. Please contact the administration.');
    }

    // 6) Students must also have an ACTIVE Student profile.
    if (user.role === 'STUDENT') {
      const student = await Student.findOne({ user: user._id }).select('enrollmentStatus');
      if (!student) {
        // User exists with role STUDENT but no profile → treat as invalid login.
        throw httpError(401, 'Invalid email or password');
      }
      if (student.enrollmentStatus !== 'ACTIVE') {
        throw httpError(403, 'Account is deactivated. Please contact the administration.');
      }
    }

    // 7) Issue the JWT.
    const token = jwt.sign(
      {
        id: user._id.toString(),
        email: user.email,
        role: user.role
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // 8) Return only what the client needs for Req 1.0.
    //    Profile data is served by dedicated endpoints.
    return {
      token,
      user: {
        id: user._id.toString(),
        name: user.fullName,
        email: user.email,
        role: user.role
      }
    };
  }

  /**
   * Placeholder kept for symmetry with the previous stub.
   * Replace with real logic when other auth features are implemented.
   */
  async execute(params) {
    return { success: true, timestamp: new Date().toISOString() };
  }
}

module.exports = new AuthService();