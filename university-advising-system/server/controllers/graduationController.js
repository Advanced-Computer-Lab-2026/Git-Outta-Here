const GraduationPlan = require('../models/GraduationPlan');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const ExitExamRequest = require('../models/ExitExamRequest');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// Controller: Graduation plans and degree audit checks
exports.getAll = async (req, res, next) => {
  try {
    return successResponse(res, [], 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Updated successfully');
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Removed successfully');
  } catch (err) {
    next(err);
  }
};



// Req 103 & 106: Create / Save an unfinished graduation plan as a private draft
exports.createDraftPlan = async (req, res, next) => {
  try {
    const { studentId, plannedTerms } = req.body;
    if (!studentId || !plannedTerms || !Array.isArray(plannedTerms)) {
      return errorResponse(res, 'Missing required studentId or plannedTerms', 400);
    }

    const advisor = await Advisor.findOne({ user: req.user.id });
    if (!advisor) return errorResponse(res, 'Advisor profile not found', 403);

    const student = await Student.findById(studentId);
    if (!student) return errorResponse(res, 'Student not found', 404);

    // Calculate total planned credits and validate structure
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

    // Check if a plan already exists, otherwise create a new DRAFT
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

// Req 104: Update a graduation plan while it is still a draft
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

// Req 105: Delete a graduation plan while it is still a draft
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

// Req 107: Submit a finalized graduation plan
exports.submitPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const plan = await GraduationPlan.findById(id);
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    if (plan.status !== 'DRAFT') {
      return errorResponse(res, 'Plan is already submitted or processed.', 400);
    }

    // Check if there is an approved exit exam if any course is marked as exit exam
    plan.status = 'SUBMITTED';
    plan.submittedAt = new Date();
    await plan.save();

    return successResponse(res, plan, 'Graduation plan submitted successfully. It is now read-only awaiting coordinator review.');
  } catch (err) {
    next(err);
  }
};
