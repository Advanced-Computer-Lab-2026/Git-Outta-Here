// Requirements: 4, 15 — profile building

const User = require('../models/User');
const Student = require('../models/Student');
const ProcessedSchedule = require('../models/ProcessedSchedule');
// Required so the `populate({ path: 'advisor' })` below can resolve the
// Advisor schema. Without this import the model is never registered and
// every STUDENT login throws "Schema hasn't been registered for model Advisor".
const Advisor = require('../models/Advisor'); // eslint-disable-line no-unused-vars

class UserProfileService {
  /**
   * Build a role-conditional profile for the given user id.
   * This is the single source of truth used by:
   *   - authService.login          (so login already carries the profile)
   *   - authController.getCurrentUser  (so /auth/me stays consistent)
   *   - profileController.getMyProfile (so the profile page can refresh independently)
   *
   * Returns null if the user does not exist.
   */
  async buildProfile(userId) {
    const user = await User.findById(userId).select('fullName email role status createdAt');
    if (!user) return null;

    // Lowercase role — the frontend (RoleRoute) compares against lowercase.
    const base = {
      id: user._id.toString(),
      name: user.fullName,
      email: user.email,
      role: user.role.toLowerCase(),
      accountStatus: user.status,
      memberSince: user.createdAt || null,
    };

    // Non-students have no extra profile fields (Req 4 spec).
    if (user.role !== 'STUDENT') return base;

    const student = await Student.findOne({ user: user._id }).populate({
      path: 'advisor',
      populate: { path: 'user', select: 'fullName email' },
    });

    // User exists but has no Student record — return base so the page still renders.
    if (!student) return base;

    const advisor =
      student.advisor && student.advisor.user
        ? {
            name: student.advisor.user.fullName,
            email: student.advisor.user.email,
          }
        : null;

    return {
      ...base,
      studentId: student.studentId,
      studentType: student.studentType,        // 'NORMAL' | 'ADVISING'
      major: student.major,                    // 'CS' | 'DMET'
      currentSemester: student.currentSemester,
      studyGroup: student.studyGroup,
      academicStanding: student.academicStanding, // 'PROBATION' | 'GOOD_ACADEMIC_STANDING'
      advisor,
      advisorAssignedAt: advisor ? (student.currentAdvisorAssignedAt || null) : null,
      scheduleStatus: await this.computeScheduleStatus(student._id),
    };
  }

  /**
   * Req 6 concern — replaced by the real workflow-status machine when it lands.
   * For now: read the latest ProcessedSchedule's scheduleStatus, or 'Not Assigned'.
   *
   * TODO(Req 6): replace with the full workflow-status computation
   *              (draft / pending approval / awaiting payment / etc.).
   */
  async computeScheduleStatus(studentId) {
    const latest = await ProcessedSchedule
      .findOne({ student: studentId })
      .sort({ updatedAt: -1 })
      .select('scheduleStatus');

    return latest?.scheduleStatus || 'Not Assigned';
  }
}

module.exports = new UserProfileService();