// Requirements: 1, 2 — login and password reset schemas

const { isGucStaffEmail, isGucStudentEmail } = require('../utils/emailValidator');

// Single source of truth for the password rule (Req 2.0 uses the same rule as Req 1.0).
const MIN_PASSWORD_LENGTH = 6;

function isGucEmail(email) {
  return isGucStaffEmail(email) || isGucStudentEmail(email);
}

/**
 * Shared password check. Returns an error message string, or null if valid.
 * Keeping this in one place avoids drift between login and reset.
 */
function passwordError(password) {
  if (typeof password !== 'string' || password.length === 0) {
    return 'Password is required';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  return null;
}

function loginSchema(body = {}) {
  const errors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (!email) {
    errors.email = 'Email is required';
  } else if (!isGucEmail(email)) {
    errors.email = 'Email must be a valid GUC email (@guc.edu.eg or @student.guc.edu.eg)';
  }

  const pwErr = passwordError(body.password);
  if (pwErr) errors.password = pwErr;

  return { isValid: Object.keys(errors).length === 0, errors };
}

function forgotPasswordSchema(body = {}) {
  const errors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

  if (!email) {
    errors.email = 'Email is required';
  } else if (!isGucEmail(email)) {
    errors.email = 'Email must be a valid GUC email (@guc.edu.eg or @student.guc.edu.eg)';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

function resetPasswordSchema(body = {}) {
  const errors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const token = typeof body.token === 'string' ? body.token.trim() : '';

  if (!email) {
    errors.email = 'Email is required';
  } else if (!isGucEmail(email)) {
    errors.email = 'Email must be a valid GUC email (@guc.edu.eg or @student.guc.edu.eg)';
  }

  if (!token) {
    errors.token = 'Reset code is required';
  } else if (!/^\d{6}$/.test(token)) {
    errors.token = 'Reset code must be 6 digits';
  }

  const pwErr = passwordError(body.newPassword);
  if (pwErr) errors.newPassword = pwErr;

  return { isValid: Object.keys(errors).length === 0, errors };
}

module.exports = {
  MIN_PASSWORD_LENGTH,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema
};