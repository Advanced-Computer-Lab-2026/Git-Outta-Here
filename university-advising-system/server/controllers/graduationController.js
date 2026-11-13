const GraduationPlan = require('../models/GraduationPlan');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const ExitExamRequest = require('../models/ExitExamRequest');
const AcademicRecord = require('../models/AcademicRecord');
const { successResponse, errorResponse } = require('../utils/responseUtils');
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');

function getCreditLimit(student) {
  const sem = student?.currentSemester ;
  const standing = student?.academicStanding || 'GOOD_ACADEMIC_STANDING';
  let limit = sem >= 8 ? 24 : 28;
  if (standing === 'PROBATION') {
    limit = Math.ceil(limit * 0.75);
  }
  return limit;
}

async function validatePlannedTerms(student, plannedTerms) {
  const studentRecords = await AcademicRecord.find({ student: student._id }).populate('course');
  const passedCourseCodes = new Set(
    studentRecords
      .filter(r => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF'].includes(r.grade?.toUpperCase()))
      .map(r => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))
      .filter(Boolean)
  );

  const studentCreditLimit = getCreditLimit(student);
  const scheduledCourseCodesByTermIndex = {};

  for (let termIdx = 0; termIdx < plannedTerms.length; termIdx++) {
    const term = plannedTerms[termIdx];
    let termCredits = 0;
    scheduledCourseCodesByTermIndex[termIdx] = new Set();

    for (const item of term.courses) {
      const course = await Course.findById(item.course || item.courseId);
      if (!course) {
        throw new Error(`Course not found: ${item.course || item.courseId}`);
      }

      termCredits += course.creditHours;
      scheduledCourseCodesByTermIndex[termIdx].add(course.courseCode);

      // 1. Offering Season check
      const allowedSeasons = (course.offeringSeason || []).map(s => s.toUpperCase());
      const termSeason = (term.termSeason || '').toUpperCase();
      if (allowedSeasons.length > 0 && !allowedSeasons.includes(termSeason)) {
        throw new Error(`Course ${course.courseCode} cannot be assigned to term season ${termSeason}. Allowed: ${course.offeringSeason.join(', ')}`);
      }

      // 2. Prerequisite check
      const prereqs = course.prerequisites || [];
      for (const prereqCode of prereqs) {
        let isSatisfied = passedCourseCodes.has(prereqCode);
        if (!isSatisfied) {
          for (let prevIdx = 0; prevIdx < termIdx; prevIdx++) {
            if (scheduledCourseCodesByTermIndex[prevIdx].has(prereqCode)) {
              isSatisfied = true;
              break;
            }
          }
        }
        if (!isSatisfied) {
          throw new Error(`Prerequisite "${prereqCode}" for course ${course.courseCode} is not completed or scheduled in an earlier term.`);
        }
      }
    }

    if (termCredits > studentCreditLimit) {
      throw new Error(`Term "${term.termName}" total credits (${termCredits}) exceeds student's maximum allowance of ${studentCreditLimit}.`);
    }
  }

  return true;
}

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

    try {
      await validatePlannedTerms(student, plannedTerms);
    } catch (validationErr) {
      return errorResponse(res, validationErr.message, 400);
    }

    let totalCredits = 0;
    const formattedTerms = [];

    for (const term of plannedTerms) {
      let termCredits = 0;
      const formattedCourses = [];
      for (const item of term.courses) {
        const course = await Course.findById(item.course || item.courseId);
        if (!course) return errorResponse(res, `Course not found: ${item.course || item.courseId}`, 404);
        termCredits += course.creditHours;
        formattedCourses.push({
          course: course._id,
          courseCode: course.courseCode,
          creditHours: course.creditHours,
          isExitExam: false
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

exports.updateDraftPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { plannedTerms } = req.body;

    const plan = await GraduationPlan.findById(id);
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    if (plan.status !== 'DRAFT') {
      return errorResponse(res, 'A submitted or finalized plan cannot be updated.', 400);
    }

    const student = await Student.findById(plan.student);
    if (!student) return errorResponse(res, 'Student profile not found', 404);

    if (plannedTerms && Array.isArray(plannedTerms)) {
      try {
        await validatePlannedTerms(student, plannedTerms);
      } catch (validationErr) {
        return errorResponse(res, validationErr.message, 400);
      }

      let totalCredits = 0;
      const formattedTerms = [];

      for (const term of plannedTerms) {
        let termCredits = 0;
        const formattedCourses = [];
        for (const item of term.courses) {
          const course = await Course.findById(item.course || item.courseId);
          if (!course) return errorResponse(res, `Course not found: ${item.course || item.courseId}`, 404);
          termCredits += course.creditHours;
          formattedCourses.push({
            course: course._id,
            courseCode: course.courseCode,
            creditHours: course.creditHours,
            isExitExam: false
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

    const studentRecords = await AcademicRecord.find({ student: plan.student }).populate('course');
    const passedCourseIds = new Set(
      studentRecords
        .filter(r => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF'].includes(r.grade?.toUpperCase()))
        .map(r => (r.course?._id ? r.course._id.toString() : r.course?.toString()))
    );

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

    const assignedCourseIds = new Set();
    for (const term of plan.plannedTerms) {
      for (const item of term.courses) {
        assignedCourseIds.add(item.course.toString());
      }
    }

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
          return errorResponse(res, `Submission blocked: Remaining course ${remCourse.courseCode} is neither assigned to a term nor covered by an approved exit exam request.`, 400);
        }
      }
    }

    plan.status = 'SUBMITTED';
    plan.submittedAt = new Date();
    await plan.save();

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

    return successResponse(res, plan, 'Graduation plan submitted successfully.');
  } catch (err) {
    next(err);
  }
};

exports.decidePlan = async (req, res, next) => {
  try {
    return errorResponse(res, 'Graduation plan decisions are not implemented yet.', 501);
  } catch (err) {
    next(err);
  }
};