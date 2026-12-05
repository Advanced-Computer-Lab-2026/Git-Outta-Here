// Requirements: 103–107, 110–114 — graduation plans

const mongoose = require('mongoose');
const GraduationPlan = require('../models/GraduationPlan');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const Course = require('../models/Course');
const ExitExamRequest = require('../models/ExitExamRequest');
const AcademicRecord = require('../models/AcademicRecord');
const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const { currentScheduleFilter } = require('../utils/currentSchedule');
const advisingService = require('../services/advisingService');
const { successResponse, errorResponse } = require('../utils/response');
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');
const planQuery = require('../services/graduationPlanQueryService');
const { isAssigned } = require('../utils/advisorScope');

// Req. 103 — a planned term may hold the student's credit-hour allowance for their semester
// (Req. 59: 34 / 30 / 28 / 24, reduced on probation) plus the extra hours approved for them.
function getCreditLimit(student) {
  const allowance = advisingService.calculateCreditHourAllowance(student || {});
  return Math.min(34, allowance + (student?.approvedExtraHours || 0));
}

const SEASON_ORDER = { WINTER: 0, SPRING: 1, SUMMER: 2 };

// Position of a term name such as "Winter 2026" / "Spring 2027" in the academic calendar
// (Winter starts an academic year; Spring and Summer belong to the year that began the autumn before).
function termOrder(termName) {
  const match = String(termName || '').trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
  if (!match) return null;
  const season = match[1].toUpperCase();
  const year = Number(match[2]);
  return (season === 'WINTER' ? year : year - 1) * 3 + SEASON_ORDER[season];
}

// The term the plan starts from: the one in progress, otherwise the active one.
async function currentTermOrder() {
  const terms = await AcademicTerm.find().lean();
  const now = new Date();
  const current = terms.find((t) => t.termStart && t.termEnd && now >= new Date(t.termStart) && now <= new Date(t.termEnd))
    || terms.find((t) => t.status === 'ACTIVE');
  return current ? termOrder(current.name) : null;
}

// Req. 107 — the courses the student is taking now: the course codes of their latest processed schedule (the same
// source as the "Current courses" of the advisor's academic history). A course in progress is not a remaining course.
async function currentCourseCodes(studentId) {
  const latest = await ProcessedSchedule.findOne(await currentScheduleFilter(studentId))
    .sort({ updatedAt: -1, createdAt: -1 })
    .select('slots.courseCode')
    .lean();
  return new Set((latest?.slots || []).map((slot) => String(slot.courseCode || '').trim().toUpperCase()).filter(Boolean));
}

// Reqs. 75, 103, 133 — the offerings a plan may use: published ones, and for a Summer term also the courses on its
// voting list (draft), because Summer courses are published only after voting. A cancelled offering never counts.
async function plannableOfferings() {
  const offerings = await CourseOffering.find({ publicationStatus: { $in: ['published', 'draft'] } })
    .select('course term publicationStatus')
    .populate('term', 'name')
    .lean();
  return offerings.filter((o) => o.publicationStatus === 'published' || /^summer\s/i.test(String(o.term?.name || '').trim()));
}

// The plannable courses of each term, keyed by the term's name in lower case.
async function plannableCoursesByTerm() {
  const offerings = await plannableOfferings();
  const byTerm = new Map();
  for (const offering of offerings) {
    const key = String(offering.term?.name || '').trim().toLowerCase();
    if (!key || !offering.course) continue;
    if (!byTerm.has(key)) byTerm.set(key, new Set());
    byTerm.get(key).add(String(offering.course));
  }
  return byTerm;
}

// Reqs. 103, 133 — the same list for the plan builder, since advisors do not see draft offerings elsewhere.
exports.getPlannableOfferings = async (req, res, next) => {
  try {
    return successResponse(res, await plannableOfferings(), 'Fetched plannable offerings successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 60, 103 — the term of the bachelor project does not use the credit allowance. Beside the project it holds what
// the schedule builder allows with it: at most two core and two humanities courses and no electives. Those courses are
// extra hours, which a student on probation cannot receive (Req. 83).
async function checkCoursesWithProject(student, termName, courses) {
  if (courses.length === 0) return;
  if (student.academicStanding === 'PROBATION') {
    throw new Error(`Term "${termName}": a student on probation cannot take courses with the bachelor project, because they would be extra hours.`);
  }
  try {
    await advisingService.assertBachelorLimits([], courses);
  } catch (limitError) {
    throw new Error(`Term "${termName}": ${limitError.message}.`);
  }
}

// The electives a student has with a plan: passed, in progress this term, or placed in a term (each once).
async function planElectives(studentId, plannedTerms) {
  const [records, current] = await Promise.all([
    AcademicRecord.find({ student: studentId }).populate('course', 'courseCode').lean(),
    currentScheduleFilter(studentId).then((filter) => ProcessedSchedule.findOne(filter).sort({ updatedAt: -1, createdAt: -1 }).select('slots.courseCode').lean()),
  ]);
  const ids = (plannedTerms || []).flatMap((t) => t.courses.filter((c) => !c.isExitExam).map((c) => c.course || c.courseId));
  const planned = await Course.find({ _id: { $in: ids }, courseType: 'elective' }).select('courseCode').lean();
  const held = await advisingService.electivesAmong([
    ...advisingService.passedCourseCodesOf(records),
    ...(current?.slots || []).map((s) => s.courseCode),
  ]);
  return { all: [...new Set([...held, ...planned.map((c) => c.courseCode)])], planned: planned.length };
}

async function validatePlannedTerms(student, plannedTerms) {
  const studentRecords = await AcademicRecord.find({ student: student._id }).populate('course');
  const passedCourseCodes = new Set(
    studentRecords
      .filter(r => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF', 'FA'].includes(r.grade?.toUpperCase()))
      .map(r => (r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))?.trim().toUpperCase())
      .filter(Boolean)
  );

  const studentCreditLimit = getCreditLimit(student);
  const scheduledCourseCodesByTermIndex = {};
  const startOrder = await currentTermOrder();
  const plannableByTerm = await plannableCoursesByTerm();

  // Req. 103, 107 — planned terms are real Winter / Spring / Summer terms, not in the past.
  for (const term of plannedTerms) {
    const order = termOrder(term.termName);
    if (order === null) {
      throw new Error(`Term "${term.termName}" is not valid. Use Winter, Spring or Summer followed by the year, e.g. Winter 2026.`);
    }
    if (term.termSeason && String(term.termSeason).toUpperCase() !== String(term.termName).trim().split(/\s+/)[0].toUpperCase()) {
      throw new Error(`Term "${term.termName}" does not match the season ${term.termSeason}.`);
    }
    if (startOrder !== null && order < startOrder) {
      throw new Error(`Term "${term.termName}" is in the past. Courses must be assigned to the current or a future term.`);
    }
  }

  let projectPlanned = false;
  for (let termIdx = 0; termIdx < plannedTerms.length; termIdx++) {
    const term = plannedTerms[termIdx];
    let termCredits = 0;
    let holdsProject = false;
    const coursesWithProject = [];
    scheduledCourseCodesByTermIndex[termIdx] = new Set();

    for (const item of term.courses) {
      const course = await Course.findById(item.course || item.courseId);
      if (!course) {
        throw new Error(`Course not found: ${item.course || item.courseId}`);
      }

      // A plan holds only courses of the student's own major, or shared by both majors.
      if (course.major && course.major !== 'BOTH' && course.major !== student.major) {
        throw new Error(`Course ${course.courseCode} belongs to the ${course.major} major and cannot be planned for a ${student.major} student.`);
      }

      termCredits += course.creditHours;
      const codeUpper = course.courseCode.trim().toUpperCase();
      scheduledCourseCodesByTermIndex[termIdx].add(codeUpper);

      // 1. Offering check: the course is published in this exact term, or on its voting list when it is a Summer. The
      // bachelor project has no offering (Req. 60): it is planned once, in a Winter or Spring term.
      if (codeUpper === advisingService.BACHELOR_PROJECT_CODE) {
        if (!/^(Winter|Spring)\s/i.test(String(term.termName).trim())) {
          throw new Error('The bachelor project can only be planned in a Winter or Spring term.');
        }
        if (projectPlanned) throw new Error('The bachelor project can only be planned once.');
        projectPlanned = true;
        holdsProject = true;
      } else {
        if (!plannableByTerm.get(String(term.termName).trim().toLowerCase())?.has(String(course._id))) {
          throw new Error(`Course ${course.courseCode} has no published offering in ${term.termName}.`);
        }
        if (!item.isExitExam) coursesWithProject.push({ courseCode: course.courseCode, courseName: course.courseName });
      }

      // 2. Offering Season check
      const allowedSeasons = (course.offeringSeason || []).map(s => s.toUpperCase());
      const termSeason = (term.termSeason || '').toUpperCase();
      if (allowedSeasons.length > 0 && !allowedSeasons.includes(termSeason)) {
        throw new Error(`Course ${course.courseCode} cannot be assigned to term season ${termSeason}. Allowed: ${course.offeringSeason.join(', ')}`);
      }

      // 3. Prerequisite check
      const prereqs = course.prerequisites || [];
      for (const prereqCode of prereqs) {
        const prereqUpper = prereqCode.trim().toUpperCase();
        let isSatisfied = passedCourseCodes.has(prereqUpper);
        if (!isSatisfied) {
          for (let prevIdx = 0; prevIdx < termIdx; prevIdx++) {
            if (scheduledCourseCodesByTermIndex[prevIdx].has(prereqUpper)) {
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

    if (holdsProject) {
      await checkCoursesWithProject(student, term.termName, coursesWithProject);
    } else if (termCredits > studentCreditLimit) {
      throw new Error(`Term "${term.termName}" total credits (${termCredits}) exceeds student's maximum allowance of ${studentCreditLimit}.`);
    }
  }

  const electives = await planElectives(student._id, plannedTerms);
  if (electives.planned > 0 && electives.all.length > advisingService.REQUIRED_ELECTIVES) {
    throw new Error(`A student takes exactly ${advisingService.REQUIRED_ELECTIVES} electives. This plan makes ${electives.all.length}: ${electives.all.join(', ')}.`);
  }

  return true;
}

// Req. 104, 105 — only the advisor who created a plan can change, delete or submit it
// (anyone else gets "not found", as for reading a private draft, Req. 106).
async function isCreatingAdvisor(req, plan) {
  const advisor = await Advisor.findOne({ user: req.user?.id || req.user?._id }).select('_id').lean();
  return Boolean(advisor && String(plan.advisor) === String(advisor._id));
}

// A draft is edited, deleted or submitted only by the advisor who wrote it, and only while its student is still
// assigned to them. Returns an error response, or null when allowed.
async function denyDraftWrite(req, res, plan) {
  if (!(await isCreatingAdvisor(req, plan))) return errorResponse(res, 'Graduation plan not found', 404);
  const advisor = await Advisor.findOne({ user: req.user?.id || req.user?._id }).select('_id').lean();
  if (!(await isAssigned(advisor._id, plan.student))) {
    return errorResponse(res, 'Forbidden: this student is no longer assigned to you.', 403);
  }
  return null;
}

function handleQueryError(res, err, next) {
  if (err instanceof planQuery.QueryError) return errorResponse(res, err.message, err.statusCode);
  return next(err);
}

// Req. 110: the plans I may see.
//  - Advisor: the plans of the advising students currently assigned to them; drafts only their own (Req. 106).
//  - Coordinator: every submitted plan; private drafts are never included.
// Req. 111 / 112: optional ?status=&advisorId=&from=&to=&q= (see graduationPlanQueryService).
exports.getAll = async (req, res, next) => {
  try {
    const { filter, empty } = await planQuery.buildListFilter(req.user, req.query, 'mine');
    if (empty) return successResponse(res, [], 'Graduation plans fetched successfully');

    if (req.query.studentId && mongoose.isValidObjectId(req.query.studentId)) {
      filter.$and.push({ student: new mongoose.Types.ObjectId(String(req.query.studentId)) });
    }

    const plans = await planQuery.findPlans(filter);
    return successResponse(res, plans, 'Graduation plans fetched successfully');
  } catch (err) {
    return handleQueryError(res, err, next);
  }
};

// Req. 110 / 111 / 112: submitted plans with filters, search, status counts and paging.
//  Advisor: the plans they created (drafts included when viewing advisor plans or filtering by DRAFT).
//  Coordinator: all submitted plans (never drafts), plus the Advisors to filter by.
exports.getSubmitted = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);

    const allowDrafts = req.user?.role === 'ADVISOR' && (req.query.includeDrafts === 'true' || req.query.scope === 'mine' || req.query.status === 'DRAFT');
    const scope = allowDrafts ? 'mine' : 'submitted';

    const { viewer, filter, baseFilter, empty } = await planQuery.buildListFilter(req.user, req.query, scope);

    const [counts, total, items, advisors] = await Promise.all([
      planQuery.countByStatus(baseFilter),
      empty ? 0 : GraduationPlan.countDocuments(filter),
      empty ? [] : planQuery.findPlans(filter, { skip: (page - 1) * limit, limit }),
      viewer.role === 'COORDINATOR' ? planQuery.advisorsWithPlans() : []
    ]);

    return successResponse(res, {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
      counts,
      advisors
    }, 'Submitted graduation plans fetched successfully');
  } catch (err) {
    return handleQueryError(res, err, next);
  }
};

// One plan, with its courses. Private drafts are visible only to the Advisor who created them (Req. 106),
// a Coordinator sees submitted plans only, and a student sees only their own accepted plan (Req. 114).
exports.getById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return errorResponse(res, 'Graduation plan not found', 404);

    const plan = await GraduationPlan.findById(req.params.id)
      .populate(planQuery.PLAN_POPULATE)
      .populate('plannedTerms.courses.course', 'courseCode courseName creditHours');
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    const denied = await planQuery.denyPlanAccess(req.user, plan);
    if (denied) return errorResponse(res, denied.message, denied.statusCode);

    return successResponse(res, plan, 'Graduation plan fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 103, 106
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
    if (!(await isAssigned(advisor._id, student))) {
      return errorResponse(res, 'You can only create a graduation plan for students assigned to you', 403);
    }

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
          isExitExam: Boolean(item.isExitExam)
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

// Req. 104
exports.updateDraftPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { plannedTerms } = req.body;

    const plan = await GraduationPlan.findById(id);
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    const deniedWrite = await denyDraftWrite(req, res, plan);
    if (deniedWrite) return deniedWrite;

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
            isExitExam: Boolean(item.isExitExam)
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

// Req. 105
exports.deleteDraftPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const plan = await GraduationPlan.findById(id);
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    const deniedWrite = await denyDraftWrite(req, res, plan);
    if (deniedWrite) return deniedWrite;

    if (plan.status !== 'DRAFT') {
      return errorResponse(res, 'A submitted or finalized plan cannot be deleted.', 400);
    }

    await plan.deleteOne();
    return successResponse(res, { id }, 'Graduation plan deleted successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 107
exports.submitPlan = async (req, res, next) => {
  try {
    const { id } = req.params;
    const plan = await GraduationPlan.findById(id);
    if (!plan) return errorResponse(res, 'Graduation plan not found', 404);

    const deniedWrite = await denyDraftWrite(req, res, plan);
    if (deniedWrite) return deniedWrite;

    if (plan.status !== 'DRAFT') {
      return errorResponse(res, 'Plan is already submitted or processed.', 400);
    }

    const student = await Student.findById(plan.student);
    if (!student) return errorResponse(res, 'Student profile not found', 404);

    {
      const studentRecords = await AcademicRecord.find({ student: plan.student }).populate('course');
      const passedCourseIds = new Set(
        studentRecords
          .filter(r => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF', 'FA'].includes(r.grade?.toUpperCase()))
          .map(r => (r.course?._id ? r.course._id.toString() : r.course?.toString()))
      );

      const allCatalogCourses = await Course.find({
        status: 'ACTIVE',
        courseType: 'core',
        $or: [
          { major: student.major },
          { major: 'BOTH' },
          { major: { $exists: false } },
          { major: null }
        ]
      });

      // A core course the student is taking this term is in progress, so the plan does not have to place it.
      const inProgress = await currentCourseCodes(plan.student);
      const remainingCourses = allCatalogCourses.filter(c =>
        !passedCourseIds.has(c._id.toString()) && !inProgress.has(String(c.courseCode || '').trim().toUpperCase()));

      const assignedCourseIds = new Set();
      for (const term of plan.plannedTerms) {
        for (const item of term.courses) {
          if (!item.isExitExam) {
            assignedCourseIds.add(item.course.toString());
          } else {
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
            return errorResponse(res, `Submission blocked: Remaining core course ${remCourse.courseCode} is neither assigned to a term nor covered by an approved exit exam request.`, 400);
          }
        }
      }
    }

    const electives = await planElectives(plan.student, plan.plannedTerms);
    if (electives.all.length !== advisingService.REQUIRED_ELECTIVES) {
      return errorResponse(
        res,
        `Submission blocked: a student takes exactly ${advisingService.REQUIRED_ELECTIVES} electives, and this plan gives ${electives.all.length}${electives.all.length ? `: ${electives.all.join(', ')}` : ''} (passed, in progress and planned).`,
        400
      );
    }

    plan.status = 'SUBMITTED';
    plan.submittedAt = new Date();
    plan.coordinatorResponse = undefined; // the previous decision stays in decisionHistory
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

const MAX_NOTE_LENGTH = 1000;

// Req. 113: the Coordinator accepts or rejects a SUBMITTED plan and must leave a response note.
//  - ACCEPTED: the student can finish the remaining requirements within one year; the plan becomes visible to the student (Req. 114).
//  - REJECTED: the plan goes back to its creating Advisor as a private DRAFT that can be corrected and resubmitted.
exports.decidePlan = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return errorResponse(res, 'Graduation plan not found', 404);

    const decision = String(req.body.decision || req.body.status || '').trim().toUpperCase();
    if (!['ACCEPTED', 'REJECTED'].includes(decision)) {
      return errorResponse(res, 'A decision of ACCEPTED or REJECTED is required.', 400);
    }
    const note = String(req.body.note ?? req.body.coordinatorResponse ?? '').trim();
    if (!note) return errorResponse(res, 'A response note is required to accept or reject a graduation plan.', 400);
    if (note.length > MAX_NOTE_LENGTH) {
      return errorResponse(res, `The response note must be ${MAX_NOTE_LENGTH} characters or fewer.`, 400);
    }

    const plan = await GraduationPlan.findById(req.params.id);
    // Private drafts are not the Coordinator's to see, so they are reported as missing
    if (!plan || plan.status === 'DRAFT') return errorResponse(res, 'Graduation plan not found', 404);
    if (plan.status !== 'SUBMITTED') {
      return errorResponse(res, `This plan was already decided (${plan.status.toLowerCase()}).`, 409);
    }

    const decidedAt = new Date();
    // A rejection keeps a frozen copy of what was submitted (with course names) for the Coordinator's record.
    let snapshot;
    if (decision === 'REJECTED') {
      const withCourses = await GraduationPlan.findById(plan._id)
        .populate('plannedTerms.courses.course', 'courseName')
        .lean();
      snapshot = {
        submittedAt: plan.submittedAt || null,
        totalRemainingCredits: plan.totalRemainingCredits,
        plannedTerms: (withCourses?.plannedTerms || []).map((term) => ({
          termName: term.termName,
          termSeason: term.termSeason,
          academicYear: term.academicYear,
          totalCredits: term.totalCredits,
          courses: (term.courses || []).map((item) => ({
            courseCode: item.courseCode,
            creditHours: item.creditHours,
            isExitExam: Boolean(item.isExitExam),
            course: { courseName: item.course?.courseName || null }
          }))
        }))
      };
    }
    plan.coordinatorResponse = note;
    plan.decidedAt = decidedAt;
    plan.decisionHistory.push({ decision, note, decidedAt, ...(snapshot ? { snapshot } : {}) });
    if (decision === 'ACCEPTED') {
      plan.status = 'ACCEPTED';
    } else {
      plan.status = 'DRAFT';
      plan.submittedAt = undefined;
    }
    await plan.save();

    // Req. 117: tell the student. A failed notification must never undo the decision.
    try {
      await notificationService.notifyStudent(
        plan.student,
        notificationTemplates.graduationPlanDecision({ status: decision, note })
      );
    } catch (notificationError) {
      console.error('[notifications] Graduation plan decision dispatch failed:', notificationError.message);
    }

    const saved = await GraduationPlan.findById(plan._id)
      .populate(planQuery.PLAN_POPULATE)
      .populate('plannedTerms.courses.course', 'courseCode courseName creditHours');
    return successResponse(
      res,
      saved,
      decision === 'ACCEPTED'
        ? 'Graduation plan accepted.'
        : 'Graduation plan rejected and returned to the advisor as a draft.'
    );
  } catch (err) {
    next(err);
  }
};

// A rejection is shown to the Coordinator as a read-only record of the plan as it was rejected (the snapshot saved with the
// decision), shaped like a plan so the same list and details screens can show it. The plan itself is the Advisor's private
// draft again (Req. 106, 113) and stays hidden; if the Advisor resubmits it, it is a new Submitted plan beside this record.
// The record id is "<planId>-r<index of the decision in decisionHistory>".
function buildRejectionRecord(plan, entry, index) {
  const snapshot = entry.snapshot || {};
  return {
    _id: `${plan._id}-r${index}`,
    planId: String(plan._id),
    isDecisionRecord: true,
    status: 'REJECTED',
    student: plan.student,
    advisor: plan.advisor,
    plannedTerms: snapshot.plannedTerms || [],
    // A rejection made before snapshots existed has no saved copy: its courses, credits and submission date are
    // unknown (the plan has been edited since), so they are left empty rather than showing the plan's current values.
    hasSnapshot: Boolean(entry.snapshot),
    totalRemainingCredits: snapshot.totalRemainingCredits ?? null,
    submittedAt: snapshot.submittedAt || null,
    submittedOn: snapshot.submittedAt || null,
    updatedAt: entry.decidedAt,
    decidedAt: entry.decidedAt,
    coordinatorResponse: entry.note,
    decisionHistory: [{ decision: 'REJECTED', note: entry.note, decidedAt: entry.decidedAt }]
  };
}

// GET /graduation/rejected: every rejection, newest first (Coordinator only).
exports.getRejectedRecords = async (req, res, next) => {
  try {
    const plans = await GraduationPlan.find({ 'decisionHistory.decision': 'REJECTED' })
      .populate(planQuery.PLAN_POPULATE)
      .lean();
    const records = [];
    plans.forEach((plan) => {
      (plan.decisionHistory || []).forEach((entry, index) => {
        if (entry.decision === 'REJECTED') records.push(buildRejectionRecord(plan, entry, index));
      });
    });
    records.sort((a, b) => new Date(b.decidedAt || 0) - new Date(a.decidedAt || 0));
    return successResponse(res, { items: records, total: records.length }, 'Rejected graduation plans fetched successfully');
  } catch (err) {
    next(err);
  }
};

// GET /graduation/rejected/:id: one rejection record (Coordinator only).
exports.getRejectedRecord = async (req, res, next) => {
  try {
    const match = /^([a-f0-9]{24})-r(\d+)$/i.exec(String(req.params.id || ''));
    if (!match) return errorResponse(res, 'Graduation plan not found', 404);
    const plan = await GraduationPlan.findById(match[1]).populate(planQuery.PLAN_POPULATE).lean();
    const entry = plan?.decisionHistory?.[Number(match[2])];
    if (!plan || !entry || entry.decision !== 'REJECTED') return errorResponse(res, 'Graduation plan not found', 404);
    return successResponse(res, buildRejectionRecord(plan, entry, Number(match[2])), 'Rejected graduation plan fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 114: the signed-in student's own accepted graduation plan, or null until the Coordinator accepts one.
exports.getMyPlan = async (req, res, next) => {
  try {
    const student = await Student.findOne({ user: req.user.id || req.user._id }).select('_id').lean();
    if (!student) return errorResponse(res, 'Student profile not found', 403);

    const plan = await GraduationPlan.findOne({ student: student._id, status: 'ACCEPTED' })
      .sort({ decidedAt: -1, updatedAt: -1 })
      .select('-decisionHistory')
      .populate({ path: 'advisor', select: 'user', populate: { path: 'user', select: 'fullName email' } })
      .populate('plannedTerms.courses.course', 'courseCode courseName creditHours');
    return successResponse(res, plan || null, plan ? 'Graduation plan fetched successfully' : 'No accepted graduation plan yet');
  } catch (err) {
    next(err);
  }
};
