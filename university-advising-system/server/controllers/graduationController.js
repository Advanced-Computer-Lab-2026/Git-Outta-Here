const GraduationPlan = require('../models/GraduationPlan');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const ExitExamRequest = require('../models/ExitExamRequest');
const AcademicRecord = require('../models/AcademicRecord');
const { successResponse, errorResponse } = require('../utils/responseUtils');
// Req. 117 — graduation-plan decision notification (see decidePlan below)
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');

// Get graduation plans
exports.getAll = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status.toUpperCase();
    if (req.query.studentId) filter.student = req.query.studentId;

    const role = (req.user?.role || '').toUpperCase();
    const userId = req.user?.id || req.user?._id;

    if (role === 'ADVISOR') {
      const advisor = await Advisor.findOne({ user: userId });
      if (advisor) {
        const advisingStudents = await Student.find({ advisor: advisor._id }).select('_id');
        const studentIds = advisingStudents.map(s => s._id);

        filter.$or = [
          { advisor: advisor._id },
          { advisor: userId },
          { student: { $in: studentIds } },
          { status: { $ne: 'DRAFT' } }
        ];
      } else {
        filter.$or = [
          { advisor: userId },
          { status: { $ne: 'DRAFT' } }
        ];
      }
    }

    const plans = await GraduationPlan.find(filter)
      .populate({ path: 'student', populate: { path: 'user', select: 'fullName email' } })
      .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } })
      .sort({ updatedAt: -1 });

    return successResponse(res, plans, 'Graduation plans fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const plan = await GraduationPlan.findById(req.params.id)
      .populate({ path: 'student', populate: { path: 'user', select: 'fullName email' } })
      .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } });
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);
    return successResponse(res, plan, 'Graduation plan fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req 103 & 106: Create / Save draft
exports.createDraftPlan = async (req, res, next) => {
  try {
    const { studentId, plannedTerms } = req.body;
    if (!studentId || !plannedTerms || !Array.isArray(plannedTerms)) {
      return errorResponse(res, 'Missing required studentId or plannedTerms', 400);
    }

    const userId = req.user?.id || req.user?._id;
    const advisor = await Advisor.findOne({ user: userId });
    if (!advisor) return errorResponse(res, 'Advisor profile not found', 403);

    const student = await Student.findById(studentId);
    if (!student) return errorResponse(res, 'Student not found', 404);

    let totalCredits = 0;
    const formattedTerms = [];

    for (const term of plannedTerms) {
      let termCredits = 0;
      const formattedCourses = [];
      for (const item of term.courses) {
        const course = await Course.findById(item.courseId);
        if (!course) return errorResponse(res, `Course not found: ${item.courseId}`, 404);
        termCredits += course.creditHours;
        formattedCourses.push({
          course: course._id,
          courseCode: course.courseCode,
          creditHours: course.creditHours,
          isExitExam: item.isExitExam || false
        });
      }
      totalCredits += termCredits;
      formattedTerms.push({
        termName: term.termName,
        termSeason: term.termSeason,
        academicYear: term.academicYear,
        courses: formattedCourses,
        totalCredits: termCredits
      });
    }

    let plan = await GraduationPlan.findOne({ student: student._id, advisor: advisor._id, status: 'DRAFT' });
    if (plan) {
      plan.plannedTerms = formattedTerms;
      plan.totalRemainingCredits = totalCredits;
      await plan.save();
    } else {
      plan = await GraduationPlan.create({
        student: student._id,
        advisor: advisor._id,
        status: 'DRAFT',
        plannedTerms: formattedTerms,
        totalRemainingCredits: totalCredits
      });
    }

    return successResponse(res, plan, 'Graduation plan draft saved successfully', 201);
  } catch (err) {
    next(err);
  }
};

// Req 104: Update draft
exports.updateDraftPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { plannedTerms } = req.body;

    const plan = await GraduationPlan.findById(id);
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    if (plan.status !== 'DRAFT') {
      return errorResponse(res, 'A submitted or finalized plan cannot be updated.', 400);
    }

    let totalCredits = 0;
    const formattedTerms = [];

    if (plannedTerms && Array.isArray(plannedTerms)) {
      for (const term of plannedTerms) {
        let termCredits = 0;
        const formattedCourses = [];
        for (const item of term.courses) {
          const course = await Course.findById(item.courseId);
          if (!course) return errorResponse(res, `Course not found: ${item.courseId}`, 404);
          termCredits += course.creditHours;
          formattedCourses.push({
            course: course._id,
            courseCode: course.courseCode,
            creditHours: course.creditHours,
            isExitExam: item.isExitExam || false
          });
        }
        totalCredits += termCredits;
        formattedTerms.push({
          termName: term.termName,
          termSeason: term.termSeason,
          academicYear: term.academicYear,
          courses: formattedCourses,
          totalCredits: termCredits
        });
      }
      plan.plannedTerms = formattedTerms;
      plan.totalRemainingCredits = totalCredits;
    }

    await plan.save();
    return successResponse(res, plan, 'Graduation plan updated successfully');
  } catch (err) {
    next(err);
  }
};

// Req 105: Delete draft
exports.deleteDraftPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const plan = await GraduationPlan.findById(id);
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    if (plan.status !== 'DRAFT') {
      return errorResponse(res, 'A submitted or finalized plan cannot be deleted.', 400);
    }

    await plan.deleteOne();
    return successResponse(res, { id }, 'Graduation plan deleted successfully');
  } catch (err) {
    next(err);
  }
};

// Req 107: Submit finalized graduation plan with strict 100% remaining course validation
exports.submitPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const plan = await GraduationPlan.findById(id);
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    if (plan.status !== 'DRAFT') {
      return errorResponse(res, 'Plan is already submitted or processed.', 400);
    }

    const student = await Student.findById(plan.student);
    if (!student) return errorResponse(res, 'Student profile not found', 404);

    // 1. Fetch student's academic records to determine passed courses
    const studentRecords = await AcademicRecord.find({ student: plan.student }).populate('course');
    const passedCourseIds = new Set(
      studentRecords
        .filter(r => r.status === 'COMPLETED' && r.grade && ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D'].includes(r.grade.toUpperCase()))
        .map(r => (r.course?._id ? r.course._id.toString() : r.course?.toString()))
    );

    // 2. Get all catalog courses matching the student's major or 'BOTH'
    const allCatalogCourses = await Course.find({
      status: 'ACTIVE',
      $or: [
        { major: student.major },
        { major: 'BOTH' },
        { major: { $exists: false } },
        { major: null }
      ]
    });

    const remainingCourses = allCatalogCourses.filter(c => !passedCourseIds.has(c._id.toString()));

    // 3. Collect all course IDs assigned across all planned terms in this plan
    const assignedCourseIds = new Set();
    for (const term of plan.plannedTerms) {
      for (const item of term.courses) {
        if (!item.isExitExam) {
          assignedCourseIds.add(item.course.toString());
        } else {
          // Verify exit exam request approval
          const approvedExitExam = await ExitExamRequest.findOne({
            student: plan.student,
            course: item.course,
            status: 'APPROVED'
          });
          if (!approvedExitExam) {
            return errorResponse(
              res,
              `Submission blocked: Course ${item.courseCode} marked as exit exam lacks an approved exit-exam request.`,
              400
            );
          }
        }
      }
    }

    // 4. Strictly verify that EVERY remaining course is either assigned or covered by an approved exit exam
    for (const remCourse of remainingCourses) {
      const cId = remCourse._id.toString();
      const isAssigned = assignedCourseIds.has(cId);
      
      if (!isAssigned) {
        const approvedExit = await ExitExamRequest.findOne({
          student: plan.student,
          course: remCourse._id,
          status: 'APPROVED'
        });
        if (!approvedExit) {
          return errorResponse(
            res,
            `Submission blocked: Remaining course ${remCourse.courseCode} is neither assigned to a term nor covered by an approved exit exam request.`,
            400
          );
        }
      }
    }

    plan.status = 'SUBMITTED';
    plan.submittedAt = new Date();
    await plan.save();

    // Req. 120 — every submitted plan is coordinator work. Notification
    // failures must never roll back the submission.
    try {
      const planAdvisor = await Advisor.findById(plan.advisor).populate('user', 'fullName').lean();
      await notificationService.notifyCoordinators(
        notificationTemplates.coordinatorGraduationPlanSubmitted({
          studentId: student.studentId,
          advisorName: planAdvisor?.user?.fullName || null,
          termCount: plan.plannedTerms?.length || 0,
        })
      );
    } catch (notificationError) {
      console.error('[notifications] Coordinator plan dispatch failed:', notificationError.message);
    }

    return successResponse(res, plan, 'Graduation plan submitted successfully. It is now read-only awaiting coordinator review.');
  } catch (err) {
    next(err);
  }
};

/**
 * Req. 117 — graduation-plan decisions (ACCEPTED / REJECTED).
 *
 * ⚠️ HANDOFF — owned by the graduation-plan developer, not the notifications
 * work. This endpoint is declared so the route, contract and notification are
 * fixed; the decision logic itself is still to be written.
 *
 * Contract to implement:
 *   1. Load the plan: GraduationPlan.findById(req.params.id)
 *        → 404 when missing.
 *   2. Require plan.status === 'SUBMITTED'
 *        → 400 otherwise (already decided / still a draft).
 *   3. Validate req.body.status ∈ { 'ACCEPTED', 'REJECTED' }
 *        → 400 otherwise.
 *   4. A rejection requires a non-empty req.body.coordinatorResponse
 *        → 400 otherwise.
 *   5. plan.status = status; plan.coordinatorResponse = note; await plan.save();
 *   6. Uncomment the notification call below (it is complete and tested).
 *
 * The notification must stay AFTER the successful save so a failed write never
 * tells the student about a decision that did not happen.
 */
exports.decidePlan = async (req, res, next) => {
  try {
    // TODO(graduation-plan owner): implement the contract above, then remove
    // the 501 below and uncomment the notification call.

    // ── Req. 117 notification (ready to enable) ────────────────────────────
    // await notificationService.notifyStudent(
    //   plan.student,
    //   notificationTemplates.graduationPlanDecision({
    //     status: plan.status,
    //     note: plan.coordinatorResponse,
    //   })
    // );
    // ───────────────────────────────────────────────────────────────────────

    return errorResponse(
      res,
      'Graduation plan decisions are not implemented yet. The notification hook is already in place for the graduation-plan developer.',
      501
    );
  } catch (err) {
    next(err);
  }
};