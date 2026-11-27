// Requirements: 1, 11 — GUC email validation

const GUC_STAFF_PATTERN = /^[a-zA-Z0-9._%+-]+@guc\.edu\.eg$/;
const GUC_STUDENT_PATTERN = /^[a-zA-Z0-9._%+-]+@student\.guc\.edu\.eg$/;

function isGucStaffEmail(email) {
  if (typeof email !== 'string') return false;
  return GUC_STAFF_PATTERN.test(email.trim());
}

function isGucStudentEmail(email) {
  if (typeof email !== 'string') return false;
  return GUC_STUDENT_PATTERN.test(email.trim());
}

function isValidUniversityEmail(email) {
  return isGucStaffEmail(email) || isGucStudentEmail(email);
}

module.exports = isValidUniversityEmail;
module.exports.isValidUniversityEmail = isValidUniversityEmail;
module.exports.isGucStaffEmail = isGucStaffEmail;
module.exports.isGucStudentEmail = isGucStudentEmail;