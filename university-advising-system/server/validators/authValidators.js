const { isGucStaffEmail, isGucStudentEmail } = require('../utils/emailValidator');

function loginSchema(body = {}) {
  const errors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  // Email presence + format
  if (!email) {
    errors.email = 'Email is required';
  } else if (!isGucStaffEmail(email) && !isGucStudentEmail(email)) {
    errors.email = 'Email must be a valid GUC email (@guc.edu.eg or @student.guc.edu.eg)';
  }

  // Password presence + minimum length (do not reveal hashing rules)
  if (!password) {
    errors.password = 'Password is required';
  } else if (password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

module.exports = { loginSchema };