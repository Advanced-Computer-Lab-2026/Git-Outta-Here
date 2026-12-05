// Requirements: 131, 133, 138–142 — Summer term notices (in-app and email)

const Student = require('../models/Student');
const User = require('../models/User');
const notificationService = require('./notificationService');
const emailService = require('./emailService');

/**
 * Sends one notice to one student: in-app always, plus an email when `email` is true. Like every notification, a
 * failure is logged and never undoes the action that caused it.
 */
async function toStudent(studentRef, payload, { email = false } = {}) {
  try {
    const student = await Student.findById(studentRef?._id || studentRef).select('user studentType').lean();
    if (!student) return;
    await notificationService.notifyStudent(student, payload);
    if (!email) return;
    const user = await User.findById(student.user).select('email fullName').lean();
    if (!user?.email) return;
    await emailService.execute({
      template: 'SUMMER_NOTICE',
      email: user.email,
      name: user.fullName,
      extra: { subject: payload.title, message: payload.message },
    });
  } catch (err) {
    console.error('[summer] Student notice failed:', err.message);
  }
}

/** Reqs. 139, 140 — every active advising student, in-app and by email. */
async function toAllAdvisingStudents(payload) {
  const students = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' }).select('_id').lean();
  for (const student of students) {
    // One at a time, so a large cohort does not open a burst of mail connections.
    // eslint-disable-next-line no-await-in-loop
    await toStudent(student._id, payload, { email: true });
  }
}

/** Every active user of a staff role (COORDINATOR or ADMINISTRATOR), in-app. */
async function toRole(role, payload) {
  try {
    const users = await User.find({ role, status: 'ACTIVE' }).select('_id').lean();
    await notificationService.notifyMany({ ...payload, userIds: users.map((u) => u._id) });
  } catch (err) {
    console.error(`[summer] ${role} notice failed:`, err.message);
  }
}

module.exports = { toStudent, toAllAdvisingStudents, toRole };
