// Advisor scope: an Advisor sees and acts on requests from advising students currently assigned to them;
// a Coordinator sees every advising-student request. Shared by the extra hours, exit exam and graduation
// plan controllers (the slot change service applies the same rule in assertActorMayAccess).

const Advisor = require('../models/Advisor');
const Student = require('../models/Student');

class AdvisorScopeError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

/** The logged-in advisor's profile, or a 403 when the account has no linked advisor profile. */
async function requireAdvisor(user) {
  const advisor = await Advisor.findOne({ user: user.id || user._id }).select('_id').lean();
  if (!advisor) throw new AdvisorScopeError(403, 'Advisor profile not found for this account.');
  return advisor;
}

/** Ids of the students currently assigned to this advisor. */
async function assignedStudentIds(advisorId) {
  const students = await Student.find({ advisor: advisorId }).select('_id').lean();
  return students.map((s) => s._id);
}

/** True when the student (id or document) is currently assigned to the advisor. */
async function isAssigned(advisorId, student) {
  if (!student) return false;
  if (student.advisor !== undefined) return Boolean(student.advisor) && String(student.advisor) === String(advisorId);
  const id = student._id || student;
  const doc = await Student.findById(id).select('advisor').lean();
  return Boolean(doc?.advisor) && String(doc.advisor) === String(advisorId);
}

/** Throws 403 unless the student is currently assigned to the advisor. */
async function assertAssigned(advisorId, student, message = 'This student is not assigned to you.') {
  if (!(await isAssigned(advisorId, student))) throw new AdvisorScopeError(403, message);
}

module.exports = { AdvisorScopeError, requireAdvisor, assignedStudentIds, isAssigned, assertAssigned };
