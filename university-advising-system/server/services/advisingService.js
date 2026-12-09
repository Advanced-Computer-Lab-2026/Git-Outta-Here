// Requirements: 59–64, 70–82, 123 — advising schedule building, validation and processing


const mongoose = require('mongoose');
const Student = require('../models/Student');
const AcademicRecord = require('../models/AcademicRecord');
const Course = require('../models/Course');
const CourseOffering = require('../models/CourseOffering');
const AcademicTerm = require('../models/AcademicTerm');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const SwapRequest = require('../models/SwapRequest');
const MandatoryCourseRemovalRequest = require('../models/MandatoryCourseRemovalRequest');
const DraftSchedule = require('../models/DraftSchedule');
const CourseSlot = require('../models/CourseSlot');
const { requiredSlotCounts } = require('../utils/slotRequirements');
// Reqs 80, 81, 82 — ProcessedSchedule and ScheduleActivityLog are required to synchronize student schedules and record audit logs
const ProcessedSchedule = require('../models/ProcessedSchedule');
const { regularScheduleFilter } = require('../utils/currentSchedule');
const ScheduleActivityLog = require('../models/ActivityLog');
// Req. 117 — student notifications for schedule lifecycle events
const notificationService = require('./notificationService');
const notificationTemplates = require('./notificationTemplates');
const { setWorkflowStatus } = require('../utils/workflowStatus');

const ENGLISH_COURSES = ['AS 102', 'SM 101', 'CPS 402', 'RPW 401'];
const HUMANITIES_COURSE_CODES = ['DE 101', 'DE 202', 'DE 303', 'DE 404', 'HUMA 1001', 'MNGT 601'];

// Reqs. 61, 63 — course types whose unattended courses (up to the student's semester) are mandatory.
// Humanities courses are treated like core courses: failed or unattended, they are mandatory.
const MANDATORY_COURSE_TYPES = ['core', 'huma'];

// Reqs. 76-78 — gives back one seat of a CourseSlot. The count never goes below zero, so releasing a
// seat that was never counted (or counted wrongly) cannot leave the slot with a negative count.
const releaseSeat = (slotId) => CourseSlot.updateOne(
  { _id: slotId, assignedCount: { $gt: 0 } },
  { $inc: { assignedCount: -1 } }
);

/**
 * Requirements 59 & 73:
 * "view an advising student's advising reason, system-calculated credit-hour allowance, schedule status..."
 * "view the selected, allowed, extra and remaining credit hours while building an advising student's schedule"
 *
 * Why this is needed:
 * Implements the official credit hour allowance scale based on student's semester progression:
 * - Semesters 1-2: 34 credit hours (freshman standard load)
 * - Semesters 3-4: 34 credit hours
 * - Semesters 5-6: 30 credit hours
 * - Semester 7: 28 credit hours
 * - Semester 8+: 24 credit hours
 *
 * Probation rule (GUC scale):
 * Probation is defined as GPA >= 3.70 (or academicStanding === 'PROBATION').
 * Probation students receive 25% fewer hours than standard allowance (decimals rounded up).
 */
const calculateCreditHourAllowance = (student) => {
  let allowance = 0;
  const sem = student.currentSemester;

  // Standard Allowances by semester progression
  if (sem >= 3 && sem <= 4) allowance = 34;
  else if (sem >= 5 && sem <= 6) allowance = 30;
  else if (sem === 7) allowance = 28;
  else if (sem >= 8) allowance = 24;
  else allowance = 34; // Default for semesters 1-2 (standard freshman load)

  // Probation Adjustment: GPA 3.70 or above receives 25% reduction rounded up
  if (student.academicStanding === 'PROBATION' || (student.gpa && student.gpa >= 3.70)) {
    allowance = Math.ceil(allowance * 0.75);
  }

  return allowance;
};

/**
 * Requirement 59:
 * "Bachelor-project eligibility requires completion of all courses from semesters 1-6
 *  and all English courses including RPW. A student with only one or two failed courses
 *  from semesters 1-6 remains eligible if all English courses including RPW are complete."
 *
 * Why this is needed:
 * The advisor/coordinator must know whether a student is currently eligible to add
 * BACH801. The check is two-pronged:
 *
 *   1. All English courses (AS 102, SM 101, CPS 402, RPW 401) must be COMPLETED.
 *   2. For the student's curriculum (core courses in the student's faculty+major
 *      whose recommendedSemester intersects 1..6):
 *        - every such course must have been ATTEMPTED (in the transcript as either
 *          COMPLETED or FAILED — no "never taken" gaps), AND
 *        - at most 2 of them may be in the FAILED state.
 *
 *  A student who has never attempted a sem-1–6 course is NOT eligible (this is the
 *  difference from the previous implementation, which only counted failures).
 */
const PASSING_GRADES = new Set([
  'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'P', 'PASS',
]);
const FAILING_GRADES = new Set(['F', 'FF', 'FAIL']);

// Req. 59 — returns { eligible, reasons } so the builder can say why a student is not eligible.
// Curriculum (Elective I and II in semester 9 and again in semester 10): a student takes exactly four electives. A
// passed elective counts together with the ones chosen now, and each course counts once.
const REQUIRED_ELECTIVES = 4;

const passedCourseCodesOf = (records) => (records || [])
  .filter((r) => r.course && (r.status === 'COMPLETED' || PASSING_GRADES.has(r.grade)))
  .map((r) => r.course.courseCode);

/** The elective codes among the given course codes. */
const electivesAmong = async (courseCodes) => {
  const codes = [...new Set(courseCodes.filter(Boolean))];
  if (codes.length === 0) return [];
  return (await Course.find({ courseCode: { $in: codes }, courseType: 'elective' }).select('courseCode').lean()).map((c) => c.courseCode);
};

/** The courses the term's extra-hours requests hold for a student: pending, or approved and not reversed. */
const requestedCourseCodes = async (studentId, termDoc, excludeRequestId) => {
  if (!termDoc) return [];
  // Required here: extraHoursLimitService itself requires this service.
  const { HOLDING } = require('./extraHoursLimitService');
  const filter = { student: studentId, term: termDoc._id, $or: HOLDING };
  if (excludeRequestId) filter._id = { $ne: excludeRequestId };
  const requests = await ExtraHoursRequest.find(filter).select('courses.courseCode').lean();
  return requests.flatMap((r) => r.courses.map((c) => c.courseCode));
};

/** The electives a student already has besides the draft: passed ones and those held by extra-hours requests. */
const electivesBesideDraft = async (studentId, records, termDoc, excludeRequestId) => electivesAmong([
  ...passedCourseCodesOf(records),
  ...await requestedCourseCodes(studentId, termDoc, excludeRequestId),
]);

/**
 * Refuses a change that takes a student above the required electives: passed ones, those held by the term's
 * extra-hours requests and those in the draft, each counted once.
 */
const assertElectiveLimit = async (student, beforeCodes, afterCodes, termDoc, excludeRequestId) => {
  const records = await AcademicRecord.find({ student: student._id }).populate('course', 'courseCode').lean();
  const held = await electivesBesideDraft(student._id, records, termDoc, excludeRequestId);
  const [before, after] = await Promise.all([electivesAmong([...held, ...beforeCodes]), electivesAmong([...held, ...afterCodes])]);
  if (after.length > REQUIRED_ELECTIVES && after.length > before.length) {
    throw Object.assign(
      new Error(`A student takes exactly ${REQUIRED_ELECTIVES} electives. This would make ${after.length}: ${after.join(', ')}.`),
      { statusCode: 400 }
    );
  }
};

const getBachelorProjectEligibility = async (student) => {
  const reasons = [];
  // 1. Fetch the student's full academic record once, with course populated.
  const records = await AcademicRecord.find({ student: student._id })
    .populate('course')
    .lean();

  const completedCodes = new Set();
  const failedCodes = new Set();
  const attemptedCodes = new Set();

  for (const r of records) {
    if (!r.course || !r.course.courseCode) continue;
    const code = r.course.courseCode.trim().toUpperCase();
    attemptedCodes.add(code);
    if (r.status === 'COMPLETED' || PASSING_GRADES.has(r.grade)) {
      completedCodes.add(code);
    }
    if (r.status === 'FAILED' || FAILING_GRADES.has(r.grade)) {
      failedCodes.add(code);
    }
  }

  // 2. All English courses must be completed (including RPW 401).
  const allEnglishCompleted = ENGLISH_COURSES.every((code) =>
    completedCodes.has(code.trim().toUpperCase())
  );
  if (!allEnglishCompleted) {
    const missing = ENGLISH_COURSES.filter((code) => !completedCodes.has(code.trim().toUpperCase()));
    reasons.push(`English courses not completed: ${missing.join(', ')}`);
  }

  // 3. Determine the student's semester-1–6 core curriculum for their faculty+major.
  //    This mirrors the scope used by getEligibleOtherCourses / getUnresolvedMandatoryCourses.
  const curriculumCourses = await Course.find({
    status: 'ACTIVE',
    faculty: student.faculty,
    major: { $in: [student.major, 'BOTH'] },
    courseType: 'core',
    recommendedSemester: { $elemMatch: { $gte: 1, $lte: 6 } },
  })
    .select('courseCode')
    .lean();

  const requiredSem1to6Codes = new Set(
    curriculumCourses
      .map((c) => c.courseCode?.trim().toUpperCase())
      .filter(Boolean)
  );

  // 4. Every required sem-1–6 course must have been ATTEMPTED (completed or failed).
  //    If even one is missing from the transcript, the student is not eligible.
  const attemptedSem1to6Codes = new Set(
    [...attemptedCodes].filter((code) => requiredSem1to6Codes.has(code))
  );
  if (attemptedSem1to6Codes.size < requiredSem1to6Codes.size) {
    const notTaken = [...requiredSem1to6Codes].filter((code) => !attemptedCodes.has(code)).sort();
    reasons.push(`Semester 1-6 courses not taken: ${notTaken.join(', ')}`);
  }

  // 5. Of the sem-1–6 courses, at most 2 may be failed.
  const failedSem1to6 = [...failedCodes].filter((code) =>
    requiredSem1to6Codes.has(code)
  );
  if (failedSem1to6.length > 2) {
    reasons.push(`More than two failed semester 1-6 courses (${failedSem1to6.length})`);
  }
  
  // 6. If the student has already COMPLETED BACH801 in their transcript,
  //    they are NOT eligible to ADD it again. "Eligible" means "currently
  //    able to add the project", not "was once eligible".
  const hasCompletedBach = records.some(
    (r) =>
      r.course?.courseCode?.trim().toUpperCase() === 'BACH801' &&
      (r.status === 'COMPLETED' || PASSING_GRADES.has(r.grade))
  );
  if (hasCompletedBach) {
    reasons.push('Bachelor project already completed');
  }

  return { eligible: reasons.length === 0, reasons };
};

const checkBachelorProjectEligibility = async (student) =>
  (await getBachelorProjectEligibility(student)).eligible;

const validateBachelorProjectConstraints = async (allSlots = []) => {
  // One course can have several slots (lecture, tutorial, lab): count each course once.
  const seenCodes = new Set();
  const slots = allSlots.filter((slot) => {
    const key = slot.courseCode || String(slot._id);
    if (seenCodes.has(key)) return false;
    seenCodes.add(key);
    return true;
  });
  if (slots.length > 4) {
    return { valid: false, message: "A student may take up to four courses total including the project. The schedule is already full." };
  }

  let coreCount = 0;
  let humanitiesCount = 0;

  // Draft slots carry no course type, so core courses are counted from the catalogue (Req. 60).
  const codes = [...new Set(slots.map((slot) => slot.courseCode).filter(Boolean))];
  const catalogue = codes.length
    ? await Course.find({ courseCode: { $in: codes } }).select('courseCode courseType').lean()
    : [];
  const typeByCode = new Map(catalogue.map((c) => [c.courseCode, c.courseType]));

  slots.forEach(slot => {
    const type = slot.courseType || typeByCode.get(slot.courseCode);
    if (type === 'core') coreCount++;

    const isHumanities = HUMANITIES_COURSE_CODES.includes(slot.courseCode) ||
                         (slot.courseName && slot.courseName.toLowerCase().includes('seminar'));

    if (isHumanities) humanitiesCount++;
  });

  if (coreCount > 2) {
    return { valid: false, message: "Maximum of two core courses allowed with the bachelor project." };
  }
  if (humanitiesCount > 2) {
    return { valid: false, message: "Maximum of two humanities courses allowed with the bachelor project." };
  }

  return { valid: true };
};

// ---------------------------------------------------------------- Req. 60: bachelor project and hours
const BACHELOR_PROJECT_CODE = 'BACH801';
// Catalogue hours of BACH801, used when the catalogue entry is missing.
const BACHELOR_PROJECT_HOURS = 8;

// The term after a given one: Winter Y -> Spring Y+1, Spring Y (and Summer Y) -> Winter Y.
const nextTermName = (termName) => {
  const match = String(termName || '').trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
  if (!match) return null;
  const year = Number(match[2]);
  return match[1].toLowerCase() === 'winter' ? `Spring ${year + 1}` : `Winter ${year}`;
};

// Req. 60: the project is taken in the term being advised or in the one after it (Winter or Spring only).
const bachelorTermOptions = (termName) => [termName, nextTermName(termName)]
  .filter((name) => name && /^(Winter|Spring)\s+\d{4}$/i.test(String(name).trim()));

// The project is planned for this draft's own term (not for the next one).
const isBachelorPlannedFor = (draft, termName) => Boolean(
  draft?.bachelorDecision?.takeProject && termName && draft.bachelorDecision.projectTerm === termName
);

const getBachelorProjectHours = async () => {
  const course = await Course.findOne({ courseCode: BACHELOR_PROJECT_CODE }).select('creditHours').lean();
  return course?.creditHours || BACHELOR_PROJECT_HOURS;
};

// Req. 60: the bachelor switch puts BACH801 in the draft when the project is planned for the draft's own
// term, and takes it out when the project is dropped or moved to the next term. Changes `draft` in memory
// (the caller saves it) and returns true when something changed.
const placeBachelorProjectInDraft = async (draft, include) => {
  const isProject = (code) => String(code || '').trim().toUpperCase() === BACHELOR_PROJECT_CODE;
  const inCourses = (draft.courses || []).some((c) => isProject(c.courseCode));
  const inSlots = (draft.slots || []).some((s) => isProject(s.courseCode));

  if (!include) {
    if (!inCourses && !inSlots) return false;
    draft.courses = (draft.courses || []).filter((c) => !isProject(c.courseCode));
    draft.slots = (draft.slots || []).filter((s) => !isProject(s.courseCode));
    return true;
  }

  let changed = false;
  if (!inCourses) {
    const course = await Course.findOne({ courseCode: BACHELOR_PROJECT_CODE }).select('courseCode courseName creditHours').lean();
    if (course) {
      draft.courses.push({
        course: course._id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        creditHours: course.creditHours || BACHELOR_PROJECT_HOURS,
        isMandatory: true,
      });
      changed = true;
    }
  }
  if (!inSlots) {
    // The project has no timetable slot; this entry only marks it on the schedule.
    draft.slots.push({
      courseCode: BACHELOR_PROJECT_CODE,
      courseName: 'Bachelor Project',
      componentType: 'bachelor project',
      groupNumber: 'N/A',
      day: 'N/A',
      startTime: 'N/A',
      endTime: 'N/A',
      room: 'N/A',
      instructor: 'TBA',
    });
    changed = true;
  }
  return changed;
};

const EXTRA_HOUR_PRICE = { NEW: 800, REPEATED: 1000 }; // EGP per credit hour (Req. 83)

// Req. 60 limits with the project: at most four other courses, at most two core and two humanities.
// Only core and humanities courses can be taken with the project: no electives.
const BACHELOR_LIMITS = { total: 4, core: 2, humanities: 2, electives: 0 };

// Humanities: German courses, seminars, Introduction to Management and Project Management (same rule as
// the builder's courseRules.isHumanitiesCourse).
const isHumanitiesCourse = (course) => {
  const code = String(course?.courseCode || '').toUpperCase();
  const name = String(course?.courseName || '').toLowerCase();
  return HUMANITIES_COURSE_CODES.includes(code)
    || ['seminar', 'introduction to management', 'project management', 'german'].some((word) => name.includes(word));
};

// Courses other than the project: total, core (mandatory or catalogue type core, never humanities), humanities
// and electives (catalogue type elective, neither mandatory nor humanities). Each course is counted once.
const countBachelorCourses = async (courses = []) => {
  const byCode = new Map();
  courses.forEach((c) => {
    const code = String(c?.courseCode || '').trim();
    if (code && code.toUpperCase() !== BACHELOR_PROJECT_CODE && !byCode.has(code)) byCode.set(code, c);
  });
  const list = [...byCode.values()];
  const catalogue = list.length
    ? await Course.find({ courseCode: { $in: [...byCode.keys()] } }).select('courseCode courseName courseType').lean()
    : [];
  const info = new Map(catalogue.map((c) => [c.courseCode, c]));
  const named = list.map((c) => ({ ...c, courseName: c.courseName || info.get(c.courseCode)?.courseName }));
  return {
    total: named.length,
    core: named.filter((c) => !isHumanitiesCourse(c) && (c.isMandatory || info.get(c.courseCode)?.courseType === 'core')).length,
    humanities: named.filter(isHumanitiesCourse).length,
    electives: named.filter((c) => !isHumanitiesCourse(c) && !c.isMandatory && info.get(c.courseCode)?.courseType === 'elective').length,
  };
};

/**
 * Req. 60: refuses a change that takes the courses with the project above a limit. A limit that was
 * already exceeded before the change (for example the project was planned after the courses were chosen)
 * only blocks changes that raise that count further, so courses can still be removed.
 */
const assertBachelorLimits = async (beforeCourses, afterCourses) => {
  const [before, after] = await Promise.all([countBachelorCourses(beforeCourses), countBachelorCourses(afterCourses)]);
  const checks = [
    ['electives', 'Electives cannot be taken with the bachelor project: only core and humanities courses can'],
    ['total', 'At most four courses can be taken with the bachelor project'],
    ['core', 'At most two core courses can be taken with the bachelor project'],
    ['humanities', 'At most two humanities courses can be taken with the bachelor project'],
  ];
  for (const [key, message] of checks) {
    if (after[key] > BACHELOR_LIMITS[key] && after[key] > before[key]) {
      throw Object.assign(new Error(message), { statusCode: 400 });
    }
  }
};

/**
 * Req. 60: "These courses are treated as extra hours and follow the extra-hours approval and payment flow."
 * With the project planned for the draft's term, the student's allowance is the project alone, and every
 * other course in the draft is extra hours.
 * - An advisor requests those hours on the Extra Hours page before adding the courses (Req. 83).
 * - When a coordinator adds courses (`canRaise`), they cannot request extra hours themselves, so one
 *   PENDING request (marked `bachelorCourses`) is kept in the assigned advisor's name, listing the draft's
 *   courses that no approved request and no pending advisor request already cover.
 * The automatic request also follows removals: a course that leaves the draft leaves the request, whoever
 * removes it, and the request is withdrawn when it is empty or the project is no longer planned for this
 * term. Requests the advisor sent and approved requests are never changed here.
 */
const syncBachelorExtraHours = async (student, draft, preloadedTermDoc, { canRaise = false } = {}) => {
  if (!student || !draft || student.studentType === 'NORMAL') return null;
  const termDoc = preloadedTermDoc || await resolveAcademicTerm(draft.term);
  if (!termDoc) return null;

  const base = { student: student._id, term: termDoc._id };
  const [autoPending, otherRequests] = await Promise.all([
    ExtraHoursRequest.find({ ...base, bachelorCourses: true, status: 'PENDING' }).sort({ createdAt: 1 }),
    ExtraHoursRequest.find({
      ...base,
      isSummer: { $ne: true },
      $or: [{ status: 'APPROVED' }, { status: 'PENDING', bachelorCourses: { $ne: true } }],
    }).select('courses').lean(),
  ]);
  if (!canRaise && autoPending.length === 0) return null;

  const covered = new Set(otherRequests.flatMap((r) => (r.courses || []).map((c) => c.courseCode)));
  let target = isBachelorPlannedFor(draft, termDoc.name)
    ? (draft.courses || []).filter((c) => c.course && c.courseCode
      && c.courseCode.toUpperCase() !== BACHELOR_PROJECT_CODE
      && !covered.has(c.courseCode)
      && (Number(c.creditHours) || 0) > 0)
    : [];
  // An advisor's change can only take courses off the automatic request, never put new ones on it.
  if (!canRaise) {
    const requested = new Set(autoPending.flatMap((r) => r.courses.map((c) => c.courseCode)));
    target = target.filter((c) => requested.has(c.courseCode));
  }

  const withdraw = async (requests) => {
    for (const request of requests) {
      request.status = 'WITHDRAWN';
      request.coordinatorResponse = 'Withdrawn automatically: the courses with the bachelor project changed.';
      await request.save();
    }
  };

  if (target.length === 0) {
    if (autoPending.length) {
      await withdraw(autoPending);
      await refreshWorkflowStatus(student);
    }
    return null;
  }

  // A course the student failed before is a repeated course (higher price per hour).
  const failedRecords = await AcademicRecord.find({
    student: student._id,
    course: { $in: target.map((c) => c.course) },
    $or: [{ status: 'FAILED' }, { grade: { $in: [...FAILING_GRADES] } }],
  }).select('course').lean();
  const repeatedIds = new Set(failedRecords.map((r) => String(r.course)));

  const courses = target.map((c) => ({
    course: c.course,
    courseCode: c.courseCode,
    courseName: c.courseName || c.courseCode,
    creditHours: Number(c.creditHours),
    isRepeated: repeatedIds.has(String(c.course)),
  }));
  const subtotals = courses.map((c) => {
    const pricePerHour = c.isRepeated ? EXTRA_HOUR_PRICE.REPEATED : EXTRA_HOUR_PRICE.NEW;
    return { courseCode: c.courseCode, creditHours: c.creditHours, pricePerHour, subtotal: c.creditHours * pricePerHour };
  });
  const totalHours = courses.reduce((sum, c) => sum + c.creditHours, 0);
  const fields = {
    courses,
    requestedCreditHours: totalHours,
    itemizedCost: { totalHours, subtotals, totalCost: subtotals.reduce((sum, x) => sum + x.subtotal, 0) },
  };

  const [current, ...duplicates] = autoPending;
  let request = current;
  if (request) {
    request.set(fields);
    await request.save();
  } else {
    if (!student.advisor) return null;
    request = await ExtraHoursRequest.create({
      ...base, bachelorCourses: true, advisor: student.advisor, ...fields, status: 'PENDING',
    });
  }
  if (duplicates.length) await withdraw(duplicates);
  await refreshWorkflowStatus(student);
  return request;
};

const WORKFLOW_BLOCKING_STEPS = {
  'Pending Approval': 'Waiting on Coordinator approval',
  'Awaiting Payment Choice': 'Waiting on student payment choice',
  'Deferred to Next Installment': 'None',
  'Change Request Pending': 'Slot-change request pending',
};

const REQUEST_BLOCKING_STEPS = new Set([
  ...Object.values(WORKFLOW_BLOCKING_STEPS),
  'Extra-hours request awaiting coordinator decision',
  'Slot-change request awaiting advisor or coordinator decision',
]);

// Req. 6, 59, 122 — workflow status of an advising student, derived from completed actions.
// Precedence: Processed, Change Request Pending, Pending Approval, Awaiting Payment Choice,
// Ready to Process, Ready for Student Review, Deferred to Next Installment, Reopened, Draft, Not Started.
const calculateScheduleStatus = async (student) => {
  if (student.studentType === 'NORMAL') return student.workflowStatus || null;

  const [
    pendingSlotChange,
    pendingExtraHours,
    pendingRemoval,
    approvedExtraHours,
    latestProcessed,
    latestDraft,
  ] = await Promise.all([
    SlotChangeRequest.findOne({ student: student._id, status: 'Pending' }).lean(),
    ExtraHoursRequest.findOne({ student: student._id, status: 'PENDING', isSummer: { $ne: true } }).lean(),
    MandatoryCourseRemovalRequest.findOne({ student: student._id, status: 'PENDING' }).lean(),
    ExtraHoursRequest.find({
      student: student._id,
      status: 'APPROVED',
      settlementStatus: { $in: ['Awaiting Payment Choice', 'Failed', 'Deferred to Next Installment'] },
    }).select('settlementStatus').lean(),
    ProcessedSchedule.findOne(regularScheduleFilter(student._id))
      .sort({ updatedAt: -1 })
      .select('scheduleStatus')
      .lean(),
    DraftSchedule.findOne({ student: student._id })
      .sort({ updatedAt: -1 })
      .select('status courses slots')
      .lean(),
  ]);

  const processedStatus = latestProcessed && latestProcessed.scheduleStatus;
  if (processedStatus === 'Processed') return 'Processed';
  if (pendingSlotChange) return 'Change Request Pending';
  if (pendingExtraHours || pendingRemoval) return 'Pending Approval';
  if (approvedExtraHours.some((r) => ['Awaiting Payment Choice', 'Failed'].includes(r.settlementStatus))) {
    return 'Awaiting Payment Choice';
  }
  if (processedStatus === 'Ready to Process') return 'Ready to Process';
  if (processedStatus === 'Ready for Student Review') return 'Ready for Student Review';
  if (approvedExtraHours.some((r) => r.settlementStatus === 'Deferred to Next Installment')) {
    return 'Deferred to Next Installment';
  }
  if (student.workflowStatus === 'Reopened') return 'Reopened';

  if (latestDraft) {
    const hasDraftContent =
      (latestDraft.courses?.length || 0) > 0 || (latestDraft.slots?.length || 0) > 0;
    const workflowNotStarted = !student.workflowStatus || student.workflowStatus === 'Not Started';

    if (hasDraftContent || !workflowNotStarted) {
      if (latestDraft.status === 'Processed') return 'Processed';
      if (latestDraft.status === 'Ready for Student Review') return 'Ready for Student Review';
      return 'Draft';
    }
  }

  // A stored status that only existed because of a request (now resolved) must not linger.
  const requestDerived = [
    'Change Request Pending',
    'Pending Approval',
    'Awaiting Payment Choice',
    'Deferred to Next Installment',
  ];
  if (student.workflowStatus && !requestDerived.includes(student.workflowStatus)) {
    return student.workflowStatus;
  }
  return latestDraft || processedStatus === 'Draft' ? 'Draft' : 'Not Started';
};

// Req. 6, 122 — recalculate an advising student's workflow status and persist it through the validated setter.
const refreshWorkflowStatus = async (studentOrId) => {
  let student = studentOrId;
  if (!student || typeof student.save !== 'function') {
    student = await Student.findById(student && student._id ? student._id : student);
  }
  if (!student || student.studentType === 'NORMAL') return student ? student.workflowStatus : null;

  const status = await calculateScheduleStatus(student);
  if (student.workflowStatus !== status) {
    setWorkflowStatus(student, status);
    if (WORKFLOW_BLOCKING_STEPS[status]) {
      student.blockingStep = WORKFLOW_BLOCKING_STEPS[status];
    } else if (REQUEST_BLOCKING_STEPS.has(student.blockingStep)) {
      student.blockingStep = 'None';
    }
    await student.save();
  }
  return status;
};

// Req. 64 — a removal is only valid for first makeup eligibility, second makeup eligibility
// (one or two failed courses), or deferral (more than 157 completed hours, or a restricted pair).
const DEFERRAL_HOURS_THRESHOLD = 157;
const validateRemovalReason = async (student, reason) => {
  const text = String(reason || '').toLowerCase();
  if (/first\s+makeup/.test(text)) return { valid: true };

  const records = await AcademicRecord.find({ student: student._id }).populate('course', 'courseCode creditHours').lean();

  if (/second\s+makeup/.test(text)) {
    const failed = new Set(records.filter((r) => r.status === 'FAILED' && r.course).map((r) => r.course.courseCode));
    if (failed.size < 1 || failed.size > 2) {
      return { valid: false, message: 'Second makeup eligibility requires one or two failed courses' };
    }
    return { valid: true };
  }

  if (/restricted\s+pair/.test(text)) return { valid: true };

  if (/deferral|157/.test(text)) {
    const done = new Map();
    records.forEach((r) => {
      if (r.status === 'COMPLETED' && r.course) done.set(r.course.courseCode, r.course.creditHours || 0);
    });
    const hours = [...done.values()].reduce((a, b) => a + b, 0);
    if (hours <= DEFERRAL_HOURS_THRESHOLD) {
      return { valid: false, message: `A deferral needs more than ${DEFERRAL_HOURS_THRESHOLD} completed credit hours (student has ${hours})` };
    }
    return { valid: true };
  }

  return { valid: false, message: 'The reason must be first makeup, second makeup, or a deferral (more than 157 completed hours or a restricted pair)' };
};

const processRemovalRequest = async (requestId, status, note, respondedById) => {
  const request = await MandatoryCourseRemovalRequest.findById(requestId);
  if (!request) throw new Error('Request not found');
  // Req. 69 — a request is decided once.
  if (request.status !== 'PENDING') {
    const error = new Error(`Request is already ${String(request.status).toLowerCase()}`);
    error.statusCode = 400;
    throw error;
  }

  request.status = status;
  request.responseNote = note;
  request.respondedAt = new Date();
  if (respondedById) request.respondedBy = respondedById;
  await request.save();
  await refreshWorkflowStatus(request.student);

  if (status === 'APPROVED') {
    const course = await Course.findById(request.course);
    if (!course) throw new Error('Course not found');

    const targetCode = (course.courseCode || '').trim().toUpperCase();
    const targetIdStr = course._id ? String(course._id) : '';

    // 1. Find ALL active drafts for this student (there can be more than one term)
    const drafts = await DraftSchedule.find({ student: request.student });

    for (const draft of drafts) {
      // 1a. Identify slots to release (match by courseCode case-insensitively)
      const slotsToRelease = (draft.slots || []).filter((s) => {
        const sCode = (s.courseCode || '').trim().toUpperCase();
        return targetCode && sCode === targetCode && s.slotId;
      });

      // 1b. Decrement seat counts atomically, guarding against going below zero
      for (const slot of slotsToRelease) {
        await releaseSeat(slot.slotId);
      }

      // 1c. Remove the course from draft.courses AND its slots from draft.slots
      const beforeCourses = (draft.courses || []).length;
      const beforeSlots = (draft.slots || []).length;

      draft.courses = (draft.courses || []).filter((c) => {
        const cCode = (c.courseCode || c.course?.courseCode || '').trim().toUpperCase();
        const cId = String(c.course?._id || c.course || '');
        if (targetCode && cCode === targetCode) return false;
        if (targetIdStr && cId === targetIdStr) return false;
        return true;
      });

      draft.slots = (draft.slots || []).filter((s) => {
        const sCode = (s.courseCode || '').trim().toUpperCase();
        return !targetCode || sCode !== targetCode;
      });

      if (draft.courses.length !== beforeCourses || draft.slots.length !== beforeSlots) {
        draft.markModified('courses');
        draft.markModified('slots');
        await draft.save();
        // Req. 60: a removed course leaves the bachelor extra-hours request too.
        await syncBachelorExtraHours(await Student.findById(request.student), draft);
      }
    }
  }

  return request;
};

const httpError = (message, statusCode) => Object.assign(new Error(message), { statusCode });

// Reqs. 64, 69 — the removal that currently applies to a course: an approved removal that was not restored.
const findActiveApprovedRemoval = (studentId, courseId) =>
  MandatoryCourseRemovalRequest.findOne({
    student: studentId,
    course: courseId,
    status: 'APPROVED',
    restoredAt: null,
  });

/**
 * Req. 69 — a coordinator removes a mandatory course directly, without an advisor request.
 * Stored as a removal request decided by the coordinator, so it appears in the removal-request
 * history and reuses processRemovalRequest (course and its slots leave every draft).
 * An advisor request still PENDING for the same course is approved instead of creating a second one.
 */
const removeMandatoryCourseDirectly = async (student, courseId, coordinatorUserId, note) => {
  if (!mongoose.Types.ObjectId.isValid(courseId)) throw httpError('A valid course ID is required', 400);
  const course = await Course.findById(courseId).select('_id courseCode').lean();
  if (!course) throw httpError('Course not found', 404);
  if (await findActiveApprovedRemoval(student._id, course._id)) {
    throw httpError(`${course.courseCode} is already removed from the mandatory courses`, 409);
  }

  const responseNote = (note && String(note).trim()) || 'Removed directly by the coordinator';
  let request = await MandatoryCourseRemovalRequest.findOne({
    student: student._id,
    course: course._id,
    status: 'PENDING',
  });
  if (!request) {
    request = await MandatoryCourseRemovalRequest.create({
      student: student._id,
      course: course._id,
      advisor: student.advisor || undefined,
      reason: responseNote,
      status: 'PENDING',
      metadata: { source: 'COORDINATOR_DIRECT' },
    });
  }
  return processRemovalRequest(request._id, 'APPROVED', responseNote, coordinatorUserId);
};

/**
 * Reqs. 63, 69 — put a removed course back on the student's mandatory list.
 * The approved request keeps its status for history; restoredAt/restoredBy mark that it no longer applies.
 * The course is not added to the draft here: it becomes an unresolved mandatory course again.
 */
const restoreRemovedMandatoryCourse = async (student, courseId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(courseId)) throw httpError('A valid course ID is required', 400);
  const removal = await findActiveApprovedRemoval(student._id, courseId);
  if (!removal) throw httpError('This course has no approved removal to undo', 404);
  removal.restoredAt = new Date();
  if (userId) removal.restoredBy = userId;
  await removal.save();
  await refreshWorkflowStatus(student._id);
  return removal;
};

/**
 * Reqs. 61, 64, 69 — latest removal state per course for the builder's mandatory list:
 * PENDING, APPROVED (removed), REJECTED, or RESTORED (an approved removal that was undone).
 * Returns Map<courseIdString, { requestId, status, reason, responseNote, submittedAt, respondedAt, restoredAt }>.
 */
const getRemovalStatusByCourse = async (studentId) => {
  const requests = await MandatoryCourseRemovalRequest.find({ student: studentId })
    .sort({ submittedAt: 1, createdAt: 1 })
    .lean();
  const byCourse = new Map();
  requests.forEach((r) => {
    if (!r.course) return;
    byCourse.set(String(r.course), {
      requestId: r._id,
      status: r.status === 'APPROVED' && r.restoredAt ? 'RESTORED' : r.status,
      reason: r.reason || null,
      responseNote: r.responseNote || null,
      submittedAt: r.submittedAt || r.createdAt || null,
      respondedAt: r.respondedAt || null,
      restoredAt: r.restoredAt || null,
    });
  });
  return byCourse;
};

const resolveAcademicTerm = async (termIdentifier) => {
  if (!termIdentifier) {
    return await AcademicTerm.findOne({ status: 'ACTIVE' }).sort({ termStart: -1 });
  }
  const isObjectId = mongoose.Types.ObjectId.isValid(termIdentifier);
  if (isObjectId) {
    const term = await AcademicTerm.findById(termIdentifier);
    if (term) return term;
  }
  return await AcademicTerm.findOne({ name: termIdentifier });
};

// A prerequisite counts only when the student has completed it: a course taken or planned in the same term does not
// (German II cannot be taken with German I when I is its prerequisite). Used by the mandatory list, the eligible
// courses and the draft save.
const completedCodesOf = (records) => new Set(
  (records || [])
    .filter((r) => r.course && (r.status === 'COMPLETED' || PASSING_GRADES.has(r.grade)))
    .map((r) => String(r.course.courseCode || '').trim().toUpperCase())
);
const unmetPrerequisitesOf = (course, completedCodes) =>
  (course?.prerequisites || [])
    .map((p) => String(p || '').trim())
    .filter((p) => p && !completedCodes.has(p.toUpperCase()));

/**
 * Requirements 69 & 71:
 * "getUnresolvedMandatoryCourses(student, termIdentifier)"
 *
 * Why this is needed:
 * Determines which mandatory courses for the student (failed core courses or unattended core
 * curriculum courses up to the student's current semester that are offered in the active term)
 * have NOT yet been scheduled into the student's draft schedule and do NOT have an approved
 * MandatoryCourseRemovalRequest.
 * Enforces that an advisor cannot add non-mandatory courses until mandatory requirements are satisfied.
 */
const getUnresolvedMandatoryCourses = async (student, termIdentifier, preloaded = {}) => {
  const termDoc = preloaded.termDoc !== undefined ? preloaded.termDoc : await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  const offeringQuery = { publicationStatus: 'published' };
  if (termDoc) {
    offeringQuery.term = termDoc._id;
  }

  // Run all queries in parallel for fast response
  const [records, approvedRemovals, draft, publishedOfferings, curriculumCoreCourses] = await Promise.all([
    preloaded.records || AcademicRecord.find({ student: student._id }).populate('course').lean(),
    MandatoryCourseRemovalRequest.find({
      student: student._id,
      status: 'APPROVED',
      restoredAt: null,
    })
      .populate('course', 'courseCode')
      .lean(),
    preloaded.draft !== undefined
      ? Promise.resolve(preloaded.draft)
      : DraftSchedule.findOne({
          student: student._id,
          term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
        }).lean(),
    CourseOffering.find(offeringQuery).populate('course').lean(),
    Course.find({
      status: 'ACTIVE',
      faculty: student.faculty,
      major: { $in: [student.major, 'BOTH'] },
      courseType: { $in: MANDATORY_COURSE_TYPES },
    }).lean(),
  ]);

  // 1. Student Academic Records
  const attemptedCourseIds = new Set();
  const failedCourses = [];

  records.forEach((r) => {
    if (!r.course) return;
    const idStr = r.course._id.toString();
    // Req. 61: a course recorded as UNATTENDED was not attended, so it stays a mandatory candidate.
    if (r.status !== 'UNATTENDED') attemptedCourseIds.add(idStr);

    const isFailed = r.status === 'FAILED' || ['F', 'FF', 'FAIL'].includes(r.grade);
    if (isFailed) {
      failedCourses.push({
        courseId: r.course._id,
        courseCode: r.course.courseCode,
        courseName: r.course.courseName,
        creditHours: r.course.creditHours || 0,
        reason: 'Failed in previous semester',
      });
    }
  });

  // 2. Approved Course Removal Requests
  const approvedRemovalCourseCodes = new Set();
  for (const rem of approvedRemovals) {
    if (rem.course?.courseCode) {
      approvedRemovalCourseCodes.add(rem.course.courseCode);
    }
  }

  // 3. Courses already in Draft Schedule
  const coursesInDraft = new Set();
  if (draft) {
    (draft.courses || []).forEach((c) => coursesInDraft.add(c.courseCode));
    (draft.slots || []).forEach((s) => coursesInDraft.add(s.courseCode));
  }

  // 4. Published Offerings in current term (mandatory courses must be offered in this term)
  const offeredCourseMap = new Map();
  for (const off of publishedOfferings) {
    if (off.course && off.course.status !== 'INACTIVE') {
      offeredCourseMap.set(off.course.courseCode, off.course);
    }
  }

  // 5. Unresolved failed courses (must be offered, not waived, and not in draft)
  const unresolvedFailed = failedCourses.filter(
    (c) =>
      offeredCourseMap.has(c.courseCode) &&
      !approvedRemovalCourseCodes.has(c.courseCode) &&
      !coursesInDraft.has(c.courseCode)
  );

  // 6. Unattended core courses (recommendedSemester <= currentSemester, offered, not attempted, not waived, not in draft)
  const unattendedCourses = [];
  curriculumCoreCourses.forEach((c) => {
    const idStr = c._id.toString();
    const notAttempted = !attemptedCourseIds.has(idStr);
    const notRemoved = !approvedRemovalCourseCodes.has(c.courseCode);
    const notInDraft = !coursesInDraft.has(c.courseCode);
    const isOffered = offeredCourseMap.has(c.courseCode);
    const semMatch = (c.recommendedSemester || []).some((sem) => sem <= student.currentSemester);

    if (notAttempted && notRemoved && notInDraft && isOffered && semMatch) {
      unattendedCourses.push({
        courseId: c._id,
        courseCode: c.courseCode,
        courseName: c.courseName,
        creditHours: c.creditHours || 0,
        reason: 'Required core course not yet attended',
      });
    }
  });

  // A mandatory course whose prerequisite is not completed cannot be taken this term, so it is not required yet:
  // it neither blocks the schedule nor can it be added.
  const completedCodes = completedCodesOf(records);
  const prerequisitesByCode = new Map();
  records.forEach((r) => { if (r.course) prerequisitesByCode.set(r.course.courseCode, r.course.prerequisites || []); });
  curriculumCoreCourses.forEach((c) => prerequisitesByCode.set(c.courseCode, c.prerequisites || []));
  const takeable = (c) => unmetPrerequisitesOf({ prerequisites: prerequisitesByCode.get(c.courseCode) }, completedCodes).length === 0;

  return [...unresolvedFailed, ...unattendedCourses].filter(takeable);
};

/**
 * Requirement 70:
 * "view the other courses an advising student is eligible to take in the selected term"
 *
 * Why this is needed:
 * During schedule building, the advisor/coordinator needs to identify all non-mandatory courses
 * that the student can legally register for in the given term.
 *
 * Business Rules & Filters enforced:
 * 1. Exclude Completed Courses: Retrieved from AcademicRecord (status COMPLETED or passing grade).
 * 2. Exclude Unmet Prerequisites: All prerequisite course codes must exist in student's completed courses.
 * 3. Exclude Courses Not Offered in Season: Course offeringSeason must contain the active term season (Winter/Spring/Summer).
 * 4. Published Offerings Only: The course must have an active CourseOffering marked as 'published' for the term.
 * 5. Semester Progression & Major: Course major must align with student's major/faculty and recommended semester must follow progression.
 * 6. Exclude Already Selected Courses: Omit courses already added to the student's DraftSchedule.
 * 7. Exclude Mandatory Courses: Failed courses and unattended core courses are handled as mandatory candidates (Req 61),
 *    so they are omitted here to keep "other eligible courses" strictly non-mandatory.
 */
const getEligibleOtherCourses = async (student, termIdentifier) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');
  const seasonMatch = (termDoc?.name || termName).match(/^(Winter|Spring|Summer)/i);
  const season = seasonMatch
    ? `${seasonMatch[1][0].toUpperCase()}${seasonMatch[1].slice(1).toLowerCase()}`
    : 'Winter';

  // 5. Query Published Offerings for the selected term
  const offeringQuery = { publicationStatus: 'published' };
  if (termDoc) {
    offeringQuery.term = termDoc._id;
  }

  // Run all primary queries in parallel for high throughput
  const [records, approvedRemovals, draft, curriculumCoreCourses, publishedOfferings] = await Promise.all([
    AcademicRecord.find({ student: student._id }).populate('course').lean(),
    MandatoryCourseRemovalRequest.find({
      student: student._id,
      status: 'APPROVED',
      restoredAt: null,
    }).lean(),
    DraftSchedule.findOne({
      student: student._id,
      term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
    }).lean(),
    Course.find({
      status: 'ACTIVE',
      faculty: student.faculty,
      major: { $in: [student.major, 'BOTH'] },
      courseType: { $in: MANDATORY_COURSE_TYPES },
    }).lean(),
    CourseOffering.find(offeringQuery).populate('course').lean(),
  ]);

  const completedCourseCodes = new Set();
  const attemptedCourseIds = new Set();
  const failedCourseCodes = new Set();

  records.forEach((r) => {
    if (!r.course) return;
    const code = r.course.courseCode;
    const idStr = r.course._id.toString();
    // Req. 61: an UNATTENDED course is mandatory, so it is not offered as an "other" course.
    if (r.status !== 'UNATTENDED') attemptedCourseIds.add(idStr);

    const isCompleted =
      r.status === 'COMPLETED' ||
      ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'P', 'PASS'].includes(r.grade);
    const isFailed = r.status === 'FAILED' || ['F', 'FF', 'FAIL'].includes(r.grade);

    if (isCompleted) completedCourseCodes.add(code);
    if (isFailed) failedCourseCodes.add(code);
  });

  // Batch query for removal courses (eliminates N+1 query loop)
  const approvedRemovalCourseCodes = new Set();
  const removalCourseIds = approvedRemovals
    .map((rem) => rem.course || rem.metadata?.courseId)
    .filter(Boolean);
  if (removalCourseIds.length > 0) {
    const remCourses = await Course.find({ _id: { $in: removalCourseIds } }).select('courseCode').lean();
    remCourses.forEach((c) => approvedRemovalCourseCodes.add(c.courseCode));
  }

  const coursesInDraft = new Set();
  if (draft) {
    (draft.courses || []).forEach((c) => coursesInDraft.add(c.courseCode));
    (draft.slots || []).forEach((s) => coursesInDraft.add(s.courseCode));
  }

  const unattendedMandatoryCodes = new Set();
  curriculumCoreCourses.forEach((c) => {
    const idStr = c._id.toString();
    const notAttempted = !attemptedCourseIds.has(idStr);
    const notRemoved = !approvedRemovalCourseCodes.has(c.courseCode);
    const semMatch = (c.recommendedSemester || []).some((sem) => sem <= student.currentSemester);
    if (notAttempted && notRemoved && semMatch) {
      unattendedMandatoryCodes.add(c.courseCode);
    }
  });

  const eligibleCourses = [];
  const seenCourseCodes = new Set();

  for (const offering of publishedOfferings) {
    const course = offering.course;
    if (!course || course.status === 'INACTIVE') continue;
    if (seenCourseCodes.has(course.courseCode)) continue;

    // Exclude completed courses
    if (completedCourseCodes.has(course.courseCode)) continue;

    // Exclude courses already added to current draft
    // Retain courses in list with In Draft indicator instead of vanishing

    // Exclude mandatory course candidates (failed or unattended core, unless removal approved)
    const isFailedMandatory =
      failedCourseCodes.has(course.courseCode) && !approvedRemovalCourseCodes.has(course.courseCode);
    const isUnattendedMandatory = unattendedMandatoryCodes.has(course.courseCode);
    if (isFailedMandatory || isUnattendedMandatory) continue;

    // Exclude courses not offered in the selected season
    if (course.offeringSeason && course.offeringSeason.length > 0 && !course.offeringSeason.includes(season)) {
      continue;
    }

    // Exclude courses with unmet prerequisites
    const unmetPrereqs = (course.prerequisites || []).filter(
      (prereq) => !completedCourseCodes.has(prereq)
    );
    if (unmetPrereqs.length > 0) continue;

    // Check semester progression and offering eligibility
    const matchesGroup = offering.eligibleGroups?.some(
      (g) => (g.major === student.major || g.major === 'BOTH') && g.semester === student.currentSemester
    );
    const matchesProgression = (course.recommendedSemester || []).some(
      (sem) => sem <= student.currentSemester
    );
    const matchesMajor = ['BOTH', student.major].includes(course.major);

    if (!matchesGroup && !(matchesProgression && matchesMajor)) {
      continue;
    }

    seenCourseCodes.add(course.courseCode);
    eligibleCourses.push({
      courseId: course._id,
      offeringId: offering._id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      creditHours: course.creditHours,
      courseType: course.courseType,
      lectureHours: course.lectureHours || 0,
      tutorialHours: course.tutorialHours || 0,
      labHours: course.labHours || 0,
      offeringSeason: course.offeringSeason || [],
      prerequisites: course.prerequisites || [],
      recommendedSemester: course.recommendedSemester || [],
      instructors: offering.instructors || [],
    });
  }

  const unresolvedMandatory = await getUnresolvedMandatoryCourses(student, termIdentifier);

  // Counted besides the draft: passed electives and those the term's extra-hours requests hold.
  const passedElectives = await electivesBesideDraft(student._id, records, termDoc);

  return {
    term: termName,
    season,
    requiredElectives: REQUIRED_ELECTIVES,
    passedElectives,
    totalEligibleCourses: eligibleCourses.length,
    eligibleCourses,
    unresolvedMandatoryCourses: unresolvedMandatory,
    hasUnresolvedMandatory: unresolvedMandatory.length > 0,
    canAddNonMandatory: unresolvedMandatory.length === 0,
  };
};

// ---------------------------------------------------------------- purchased extra hours
// Extra hours count only once the student has paid for them or deferred them to the next installment,
// and they are only for the courses of those requests. A cancelled request is no longer APPROVED, so
// it stops counting at once (its refund then takes the courses out of the schedules).
const PURCHASED_SETTLEMENTS = ['Paid', 'Deferred to Next Installment'];
const normalizeCode = (code) => String(code || '').trim().toUpperCase();

const getPurchasedExtraHours = async (studentId, termDoc) => {
  const query = { student: studentId, status: 'APPROVED', settlementStatus: { $in: PURCHASED_SETTLEMENTS } };
  if (termDoc) query.term = termDoc._id;
  const requests = await ExtraHoursRequest.find(query).select('requestedCreditHours courses').lean();
  const courses = [];
  const seen = new Set();
  for (const request of requests) {
    for (const c of request.courses || []) {
      const code = normalizeCode(c.courseCode);
      if (!code || seen.has(code)) continue;
      seen.add(code);
      courses.push(c);
    }
  }
  return {
    hours: requests.reduce((sum, r) => sum + (r.requestedCreditHours || 0), 0),
    courses,
    codes: seen,
  };
};

// Hours of the selected courses that were not paid for as extra hours. They must fit within the
// normal allowance (the planned bachelor project counts here too).
const ownSelectedHours = (creditSummary, purchasedCodes) =>
  (creditSummary.selectedCourses || [])
    .filter((c) => !purchasedCodes.has(normalizeCode(c.courseCode)))
    .reduce((sum, c) => sum + (c.creditHours || 0), 0) + (creditSummary.plannedProjectHours || 0);

// Puts every purchased course in the draft's course list (marked fromExtraHours) and marks a purchased
// course that is already there. Changes the document in memory; returns the codes that were added.
const applyPurchasedCourses = (draft, purchasedCourses) => {
  const added = [];
  let changed = false;
  if (!Array.isArray(draft.courses)) draft.courses = [];
  for (const c of purchasedCourses) {
    const code = normalizeCode(c.courseCode);
    const entry = draft.courses.find((d) => normalizeCode(d.courseCode) === code);
    if (entry) {
      if (!entry.fromExtraHours) { entry.fromExtraHours = true; changed = true; }
      continue;
    }
    if (!c.course) continue;
    draft.courses.push({
      course: c.course,
      courseCode: c.courseCode,
      courseName: c.courseName,
      creditHours: c.creditHours || 0,
      isMandatory: false,
      fromExtraHours: true,
    });
    added.push(c.courseCode);
    changed = true;
  }
  return { added, changed };
};

/**
 * Adds the student's purchased extra-hours courses to the draft of a term, if that draft exists (a draft
 * created later gets them when it is created). Only the courses are added: slots are still picked in the
 * builder. A processed schedule is not touched; the draft behind it gets the courses, so they appear when
 * the schedule is reopened. Returns { added, draft }.
 */
const syncPurchasedCourses = async (studentId, termIdentifier) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  if (!termDoc) return { added: [], draft: null };
  const [draft, purchased] = await Promise.all([
    DraftSchedule.findOne({ student: studentId, term: { $in: [termDoc.name, termDoc._id.toString()] } }),
    getPurchasedExtraHours(studentId, termDoc),
  ]);
  if (!draft || purchased.courses.length === 0) return { added: [], draft, termName: termDoc.name };
  const { added, changed } = applyPurchasedCourses(draft, purchased.courses);
  if (changed) {
    draft.markModified('courses');
    await draft.save();
  }
  return { added, draft, termName: termDoc.name };
};

/**
 * Requirement 73:
 * "view the selected, allowed, extra and remaining credit hours while building an advising student's schedule"
 *
 * Why this is needed:
 * While creating or updating a draft schedule, advisors and coordinators must have live visibility into:
 * 1. Allowed credit hours: The student's semester allowance (34 for sem 3-4, 30 for sem 5-6, 28 for sem 7, 24 for sem 8+),
 *    with a 25% reduction (rounded up) applied if the student is on probation (GPA >= 3.70 on the GUC scale).
 * 2. Extra credit hours: Sum of the hours of this term's approved ExtraHoursRequests that are paid or deferred.
 *    They are only for those requests' courses (see ownSelectedHours).
 * 3. Total allowed: allowed hours + approved extra hours.
 * 4. Selected credit hours: Sum of credit hours of courses currently included in the student's DraftSchedule.
 * 5. Remaining credit hours: totalAllowedHours - selectedCreditHours (and flag if over limit).
 */
// preloadedTermDoc: the caller's already resolved term (undefined = resolve it here), saving a query.
const getCreditHoursSummary = async (student, termIdentifier, preloadedTermDoc) => {
  const termDoc = preloadedTermDoc !== undefined ? preloadedTermDoc : await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Allowed credit hours (with the bachelor project planned for this term, the project alone; Req. 60)
  let allowedCreditHours = calculateCreditHourAllowance(student);

  // 2. Extra credit hours: approved requests the student has paid for or deferred (not merely approved)
  const [purchased, draft] = await Promise.all([
    getPurchasedExtraHours(student._id, termDoc),
    DraftSchedule.findOne({
      student: student._id,
      term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
    }).lean(),
  ]);
  const extraCreditHours = purchased.hours;

  // Req. 60: the courses taken with the project are extra hours, so the allowance is the project's hours.
  const bachelorPlanned = isBachelorPlannedFor(draft, termName);
  const projectHours = bachelorPlanned ? await getBachelorProjectHours() : 0;
  if (bachelorPlanned) allowedCreditHours = projectHours;

  const totalAllowedHours = allowedCreditHours + extraCreditHours;

  // 3. Current selected hours in draft schedule

  let selectedCreditHours = 0;
  const selectedCourses = [];

  if (draft) {
    if (draft.courses && draft.courses.length > 0) {
      for (const c of draft.courses) {
        selectedCreditHours += c.creditHours || 0;
        selectedCourses.push({
          courseId: c.course,
          courseCode: c.courseCode,
          courseName: c.courseName,
          creditHours: c.creditHours || 0,
          isMandatory: Boolean(c.isMandatory),
        });
      }
    } else if (draft.slots && draft.slots.length > 0) {
      const uniqueCodes = [...new Set(draft.slots.map((s) => s.courseCode).filter(Boolean))];
      const catalogCourses = await Course.find({ courseCode: { $in: uniqueCodes } }).lean();
      const catalogMap = new Map(catalogCourses.map((c) => [c.courseCode, c]));

      for (const code of uniqueCodes) {
        const cat = catalogMap.get(code);
        const hours = cat?.creditHours || 0;
        selectedCreditHours += hours;
        selectedCourses.push({
          courseId: cat?._id,
          courseCode: code,
          courseName: cat?.courseName || code,
          creditHours: hours,
          isMandatory: false,
        });
      }
    }
  }

  // Req. 60: once the project is planned for this term its hours are used straight away, even before
  // BACH801 is added to the draft (it is counted once: not again when it is in the draft).
  const projectInDraft = selectedCourses.some((c) => String(c.courseCode || '').toUpperCase() === BACHELOR_PROJECT_CODE);
  const plannedProjectHours = bachelorPlanned && !projectInDraft ? projectHours : 0;
  selectedCreditHours += plannedProjectHours;

  const remainingCreditHours = totalAllowedHours - selectedCreditHours;

  return {
    studentId: student.studentId,
    term: termName,
    allowedCreditHours,
    extraCreditHours,
    totalAllowedHours,
    selectedCreditHours,
    remainingCreditHours,
    isOverLimit: selectedCreditHours > totalAllowedHours,
    bachelorPlanned,
    plannedProjectHours,
    selectedCourses,
  };
};

/**
 * Requirement 71:
 * "add an eligible non-mandatory course to an advising student's draft schedule"
 *
 * Why this is needed:
 * Allows Advisors and Coordinators to enrich a student's draft schedule with eligible elective
 * or non-mandatory core courses. Verifies that the course is strictly eligible, non-mandatory,
 * and does not breach the student's credit hour ceiling.
 */
/**
 * Helper: Enforce Processed lock and automatically revert Ready for Student Review / Ready to Process
 * back to Draft (and hide ProcessedSchedule from student) whenever the schedule is re-edited.
 */
const ensureEditableAndRevertToDraft = async (student, draft) => {
  if (student && student.workflowStatus === 'Processed') {
    const error = new Error('Schedule is processed and locked. Reopen the schedule with a reason before making edits.');
    error.statusCode = 400;
    throw error;
  }
  if (draft && draft.status !== 'Draft') {
    draft.status = 'Draft';
    await draft.save();
  }
  if (student && student.workflowStatus !== 'Draft') {
    setWorkflowStatus(student, 'Draft');
    student.blockingStep = 'Draft under revision by advisor';
    await student.save();
  }
  if (student && draft) {
    await ProcessedSchedule.updateOne(
      { student: student._id, term: draft.term },
      { $set: { scheduleStatus: 'Draft' } }
    );
  }
  if (student) await refreshWorkflowStatus(student);
};

// actorRole: the signed-in user's role; a coordinator's change raises the bachelor extra-hours request (Req. 60).
const addNonMandatoryCourse = async (student, termIdentifier, courseIdentifier, { actorRole } = {}) => {
  if (student && student.workflowStatus === 'Processed') {
    const error = new Error('Schedule is processed and locked. Reopen the schedule with a reason before making edits.');
    error.statusCode = 400;
    throw error;
  }
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1-2. Locate the course and the draft (independent reads, run together)
  const isObjectId = mongoose.Types.ObjectId.isValid(courseIdentifier);
  const courseQuery = isObjectId
    ? { $or: [{ _id: courseIdentifier }, { courseCode: courseIdentifier }] }
    : { courseCode: courseIdentifier };
  const [course, existingDraft] = await Promise.all([
    Course.findOne(courseQuery),
    DraftSchedule.findOne({
      student: student._id,
      term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
    }),
  ]);
  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  // 2. Fetch or initialize DraftSchedule
  let draft = existingDraft;
  if (!draft) {
    draft = await DraftSchedule.create({
      student: student._id,
      term: termName,
      courses: [],
      slots: [],
      status: 'Draft',
    });
  }

  // 3. Ensure course is not already present in the draft
  const alreadyInDraft =
    (draft.courses || []).some((c) => c.courseCode === course.courseCode) ||
    (draft.slots || []).some((s) => s.courseCode === course.courseCode);
  if (alreadyInDraft) {
    const error = new Error(`Course ${course.courseCode} is already included in this draft schedule`);
    error.statusCode = 400;
    throw error;
  }

  // 4. Verify eligibility (prerequisites, season, offerings, non-mandatory). The eligibility result
  //    already carries the unresolved mandatory courses, and the credit summary does not depend on it,
  //    so both run together.
  const [eligibilityResult, creditSummary, purchased] = await Promise.all([
    getEligibleOtherCourses(student, termIdentifier),
    getCreditHoursSummary(student, termIdentifier, termDoc),
    getPurchasedExtraHours(student._id, termDoc),
  ]);
  const isEligible = eligibilityResult.eligibleCourses.some((c) => c.courseCode === course.courseCode);
  if (!isEligible) {
    const error = new Error(`Course ${course.courseCode} is not eligible for this student in term ${termName}`);
    error.statusCode = 400;
    throw error;
  }

  if (course.courseType === 'elective') {
    const held = (draft.courses || []).map((c) => c.courseCode);
    await assertElectiveLimit(student, held, [...held, course.courseCode], termDoc);
  }

  // 5. Enforce mandatory courses completion first (Requirements 69 & 71)
  // Non-mandatory courses cannot be added until all mandatory courses for the term are finished
  // (added to draft schedule) or have an approved removal request.
  const unresolvedMandatory = eligibilityResult.unresolvedMandatoryCourses || [];
  if (unresolvedMandatory.length > 0) {
    const codes = [...new Set(unresolvedMandatory.map((c) => c.courseCode))].join(', ');
    const error = new Error(
      `Cannot add non-mandatory course '${course.courseCode}'. All mandatory courses must be added to the draft schedule or have an approved removal request first. Unresolved mandatory courses: ${codes}`
    );
    error.statusCode = 400;
    throw error;
  }

  // 6. Enforce credit hour ceiling. With the bachelor project planned (Req. 60) the allowance is the project
  //    and the other courses are extra hours: an advisor adds them within the approved extra hours, while a
  //    coordinator's course goes on the automatic extra-hours request, so it has no ceiling here.
  const isCoordinatorActor = actorRole === 'COORDINATOR';
  if (creditSummary.bachelorPlanned) {
    await assertBachelorLimits(draft.courses || [], [
      ...(draft.courses || []),
      { courseCode: course.courseCode, courseName: course.courseName, isMandatory: false },
    ]);
  }
  const newTotalSelected = creditSummary.selectedCreditHours + (course.creditHours || 0);
  if (!(creditSummary.bachelorPlanned && isCoordinatorActor) && newTotalSelected > creditSummary.totalAllowedHours) {
    const error = new Error(
      `Credit hour limit exceeded. Allowed: ${creditSummary.totalAllowedHours}, Requested: ${newTotalSelected}`
    );
    error.statusCode = 400;
    throw error;
  }
  // The extra hours are only for the purchased courses: any other course fits in the normal allowance.
  const isPurchasedCourse = purchased.codes.has(normalizeCode(course.courseCode));
  if (!(creditSummary.bachelorPlanned && isCoordinatorActor) && !isPurchasedCourse) {
    const ownAfter = ownSelectedHours(creditSummary, purchased.codes) + (course.creditHours || 0);
    if (ownAfter > creditSummary.allowedCreditHours) {
      const left = Math.max(0, creditSummary.allowedCreditHours - ownSelectedHours(creditSummary, purchased.codes));
      const error = new Error(
        `${course.courseCode} needs ${course.creditHours || 0} credit hours; ${left} left in the normal allowance. The extra hours are only for the courses paid for with them.`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // 6. Append course to draft schedule
  draft.courses.push({
    course: course._id,
    courseCode: course.courseCode,
    courseName: course.courseName,
    creditHours: course.creditHours || 0,
    isMandatory: false,
  });
  draft.status = 'Draft';
  await draft.save();

  // 7. Progress/revert student workflow status and blockingStep to Draft (and hide ProcessedSchedule if re-editing),
  //    together with the new credit summary (they do not depend on each other)
  const [, updatedSummary] = await Promise.all([
    ensureEditableAndRevertToDraft(student, draft).then(() => syncBachelorExtraHours(student, draft, termDoc, { canRaise: isCoordinatorActor })),
    getCreditHoursSummary(student, termIdentifier, termDoc),
  ]);

  return {
    draft,
    addedCourse: {
      courseId: course._id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      creditHours: course.creditHours,
    },
    creditHoursSummary: updatedSummary,
  };
};

/**
 * Requirement 72:
 * "remove a non-mandatory course from an advising student's draft schedule"
 *
 * Why this is needed:
 * Allows Advisors and Coordinators to remove an elective/non-mandatory course from the draft
 * schedule. Verifies that mandatory courses cannot be bypassed here (they require the formal
 * removal request flow). Also atomically releases seats for any assigned slots of that course.
 */
const removeNonMandatoryCourse = async (student, termIdentifier, courseIdentifier) => {
  if (student && student.workflowStatus === 'Processed') {
    const error = new Error('Schedule is processed and locked. Reopen the schedule with a reason before making edits.');
    error.statusCode = 400;
    throw error;
  }
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Locate Course
  const isObjectId = mongoose.Types.ObjectId.isValid(courseIdentifier);
  const courseQuery = isObjectId
    ? { $or: [{ _id: courseIdentifier }, { courseCode: courseIdentifier }] }
    : { courseCode: courseIdentifier };
  // 1-2. The course, the draft and what the mandatory check needs are independent reads: run them together.
  const [course, draft, records, approvedRemovals] = await Promise.all([
    Course.findOne(courseQuery),
    DraftSchedule.findOne({
      student: student._id,
      term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
    }),
    AcademicRecord.find({ student: student._id }).populate('course', 'courseCode').lean(),
    MandatoryCourseRemovalRequest.find({
      student: student._id,
      status: 'APPROVED',
      restoredAt: null,
    }).populate('course', 'courseCode').lean(),
  ]);
  const targetCode = course ? course.courseCode : courseIdentifier;

  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // 3. Verify course is in draft
  const courseEntry = (draft.courses || []).find((c) => c.courseCode === targetCode);
  const hasSlots = (draft.slots || []).some((s) => s.courseCode === targetCode);
  if (!courseEntry && !hasSlots) {
    const error = new Error(`Course ${targetCode} is not in the student's draft schedule`);
    error.statusCode = 404;
    throw error;
  }

  // A course paid for as extra hours leaves the draft only through the extra-hours cancel and refund.
  const purchased = await getPurchasedExtraHours(student._id, termDoc);
  if (purchased.codes.has(normalizeCode(targetCode))) {
    const error = new Error(
      `${targetCode} was paid for with extra hours. Cancel and refund the extra-hours request to remove it.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 4. Check mandatory restriction
  if (courseEntry && courseEntry.isMandatory) {
    const error = new Error(
      `Course ${targetCode} is mandatory and cannot be removed directly. Please submit a mandatory course removal request.`
    );
    error.statusCode = 400;
    throw error;
  }

  // Check if course is a failed course not approved for removal
  const failedCodes = new Set(
    records
      .filter((r) => r.status === 'FAILED' || ['F', 'FF'].includes(r.grade))
      .map((r) => r.course?.courseCode)
      .filter(Boolean)
  );
  const approvedRemovalCodes = new Set(
    approvedRemovals.map((rem) => rem.course?.courseCode).filter(Boolean)
  );

  if (failedCodes.has(targetCode) && !approvedRemovalCodes.has(targetCode)) {
    const error = new Error(
      `Course ${targetCode} is mandatory due to prior failure. Submit a mandatory course removal request instead.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 5. Atomically release seats for any assigned slots of this course (only slots linked by slotId took a
  //    seat; the count never goes below zero)
  const slotsToRemove = (draft.slots || []).filter((s) => s.courseCode === targetCode);
  await Promise.all(
    slotsToRemove
      .filter((slot) => slot.slotId)
      .map((slot) => releaseSeat(slot.slotId))
  );

  // 6. Remove course and its slots from draft
  draft.courses = (draft.courses || []).filter((c) => c.courseCode !== targetCode);
  draft.slots = (draft.slots || []).filter((s) => s.courseCode !== targetCode);
  draft.status = 'Draft';
  await draft.save();

  const [, updatedSummary] = await Promise.all([
    ensureEditableAndRevertToDraft(student, draft).then(() => syncBachelorExtraHours(student, draft, termDoc)),
    getCreditHoursSummary(student, termIdentifier, termDoc),
  ]);

  return {
    draft,
    removedCourseCode: targetCode,
    releasedSlotsCount: slotsToRemove.length,
    creditHoursSummary: updatedSummary,
  };
};

/**
 * Requirement 74:
 * "save an advising student's incomplete schedule as a draft and continue editing it later"
 *
 * Why this is needed:
 * Allows Advisors and Coordinators to view and save an incomplete draft schedule at any point
 * without requiring full validation or complete slot assignments, so work can be resumed later.
 */
const buildTermOfferingsMap = async (termDoc, termName) => {
  const offeringQuery = { publicationStatus: 'published' };
  if (termDoc) offeringQuery.term = termDoc._id;

  const publishedOfferings = await CourseOffering.find(offeringQuery).populate('course').lean();
  if (!publishedOfferings.length) return {};

  const offeringIds = publishedOfferings.map((o) => o._id);
  const allTermSlots = await CourseSlot.find({ offering: { $in: offeringIds } })
    .sort({ type: 1, groupNumber: 1 })
    .lean();

  const slotsByOffering = new Map();
  for (const s of allTermSlots) {
    const key = s.offering.toString();
    if (!slotsByOffering.has(key)) slotsByOffering.set(key, []);
    slotsByOffering.get(key).push(s);
  }

  const offeringsByCourse = {};
  for (const off of publishedOfferings) {
    const course = off.course;
    if (!course || !course.courseCode) continue;
    const rawSlots = slotsByOffering.get(off._id.toString()) || [];
    if (rawSlots.length === 0) continue; // Let getCourseSlotsWithCapacity auto-seed on demand if empty
    const formattedSlots = rawSlots.map((s) => {
      const remaining = Math.max(0, s.maxCapacity - (s.assignedCount || 0));
      return {
        slotId: s._id,
        offeringId: s.offering,
        termId: s.term,
        type: s.type,
        groupNumber: s.groupNumber,
        day: s.day,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        maxCapacity: s.maxCapacity,
        assignedCount: s.assignedCount || 0,
        remainingCapacity: remaining,
        isAvailable: remaining > 0,
        instructor: off.instructors?.[0] || 'TBA',
      };
    });
    const categorized = {
      lectures: formattedSlots.filter((s) => s.type === 'lecture'),
      tutorials: formattedSlots.filter((s) => s.type === 'tutorial'),
      labs: formattedSlots.filter((s) => s.type === 'lab'),
    };
    offeringsByCourse[course.courseCode] = {
      course: {
        courseId: course._id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        creditHours: course.creditHours,
        lectureHours: course.lectureHours || 0,
        tutorialHours: course.tutorialHours || 0,
        labHours: course.labHours || 0,
      },
      term: termName,
      offeringId: off._id,
      slots: categorized,
      components: categorized,
      allSlots: formattedSlots,
      totalSlotsCount: formattedSlots.length,
    };
  }
  return offeringsByCourse;
};

// preloadedTermDoc: the caller's already resolved term (undefined = resolve it here).
// options.withOfferings (default true): also build offeringsByCourse (every offering and slot of the term).
const getDraftSchedule = async (student, termIdentifier, preloadedTermDoc, { withOfferings = true } = {}) => {
  const termDoc = preloadedTermDoc !== undefined ? preloadedTermDoc : await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // Read-only: the credit-hour summary reads the same draft, so all three run at once.
  let [draft, offeringsByCourse, creditHoursSummary] = await Promise.all([
    DraftSchedule.findOne({
      student: student._id,
      term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
    }),
    withOfferings ? buildTermOfferingsMap(termDoc, termName).catch(() => ({})) : Promise.resolve({}),
    getCreditHoursSummary(student, termIdentifier, termDoc),
  ]);

  // Keep GET read-only: return an unsaved virtual draft shape when no draft exists in DB yet
  const draftPayload = draft || {
    student: student._id,
    term: termName,
    courses: [],
    slots: [],
    status: 'Draft',
    version: 1,
  };

  return {
    draft: draftPayload,
    studentDetails: {
      studentId: student.studentId,
      studentName: student.user ? student.user.fullName : 'N/A',
      workflowStatus: student.workflowStatus,
      blockingStep: student.blockingStep,
      currentSemester: student.currentSemester,
      major: student.major,
      faculty: student.faculty,
    },
    creditHoursSummary,
    offeringsByCourse,
  };
};

// actorRole: the signed-in user's role; a coordinator's change raises the bachelor extra-hours request (Req. 60).
/**
 * The draft as it stands now becomes its saved copy (DraftSchedule.savedCopy): what the administrator's
 * read-only view shows. Called on Save draft, Mark ready for review and Process, never on builder edits.
 */
const storeSavedCopy = (draft, userId = null) => {
  const plain = (list) => (list || []).map((item) => (item && item.toObject ? item.toObject() : { ...item }));
  draft.savedCopy = {
    courses: plain(draft.courses),
    slots: plain(draft.slots),
    savedAt: new Date(),
    savedBy: userId || null,
  };
  draft.markModified('savedCopy');
};

// `saveCopy` is set by the builder's Save draft button; edits made in the builder save without it.
const saveDraftSchedule = async (student, termIdentifier, draftData = {}, { actorRole, saveCopy = false, actorUserId = null } = {}) => {
  if (student && student.workflowStatus === 'Processed') {
    const error = new Error('Schedule is processed and locked. Reopen the schedule with a reason before making edits.');
    error.statusCode = 400;
    throw error;
  }
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  let draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });

  if (!draft) {
    draft = new DraftSchedule({
      student: student._id,
      term: termName,
      courses: [],
      slots: [],
      status: 'Draft',
    });
  }

  if (Array.isArray(draftData.courses)) {
    // A course added now needs its prerequisites completed; it cannot share the term with them.
    const present = new Set((draft.courses || []).map((c) => String(c.courseCode || '').trim().toUpperCase()));
    const added = draftData.courses.filter((c) => c && !present.has(String(c.courseCode || '').trim().toUpperCase()));
    if (added.length > 0) {
      const [records, addedDocs] = await Promise.all([
        AcademicRecord.find({ student: student._id }).populate('course', 'courseCode').lean(),
        Course.find({ $or: [{ _id: { $in: added.map((c) => c.course).filter(Boolean) } }, { courseCode: { $in: added.map((c) => c.courseCode).filter(Boolean) } }] }).select('courseCode prerequisites').lean(),
      ]);
      const completed = completedCodesOf(records);
      for (const doc of addedDocs) {
        if (!added.some((c) => String(c.courseCode || '').trim().toUpperCase() === String(doc.courseCode).trim().toUpperCase() || String(c.course) === String(doc._id))) continue;
        const unmet = unmetPrerequisitesOf(doc, completed);
        if (unmet.length > 0) {
          const error = new Error(`${doc.courseCode} cannot be added: its prerequisite ${unmet.join(', ')} has not been completed.`);
          error.statusCode = 400;
          throw error;
        }
      }
    }
    if (added.length > 0) {
      await assertElectiveLimit(student, (draft.courses || []).map((c) => c.courseCode), draftData.courses.map((c) => c?.courseCode), termDoc);
    }
    // Req. 60: with the project planned for this term, the courses with it stay within the limits.
    if (isBachelorPlannedFor(draft, termName)) {
      await assertBachelorLimits(draft.courses || [], draftData.courses);
    }
    draft.courses = draftData.courses;
    // Purchased extra-hours courses stay in the draft whatever list was sent.
    if (termDoc) applyPurchasedCourses(draft, (await getPurchasedExtraHours(student._id, termDoc)).courses);
  }
  if (Array.isArray(draftData.slots)) {
    draft.slots = draftData.slots;
  }
  draft.status = 'Draft';
  if (saveCopy) storeSavedCopy(draft, actorUserId);
  await draft.save();

  // The workflow-status update and the credit-hour summary do not depend on each other.
  const [, creditHoursSummary] = await Promise.all([
    ensureEditableAndRevertToDraft(student, draft).then(() => syncBachelorExtraHours(student, draft, termDoc, { canRaise: actorRole === 'COORDINATOR' })),
    getCreditHoursSummary(student, termIdentifier, termDoc),
  ]);

  return {
    draft,
    workflowStatus: student.workflowStatus,
    blockingStep: student.blockingStep,
    creditHoursSummary,
  };
};

/**
 * Helper: Detect whether two timetable slots overlap in day and time range.
 * Two slots on the same day clash if slotA.startTime < slotB.endTime AND slotB.startTime < slotA.endTime.
 */
const doSlotsOverlap = (slotA, slotB) => {
  if (!slotA.day || !slotB.day || slotA.day !== slotB.day) return false;
  if (!slotA.startTime || !slotA.endTime || !slotB.startTime || !slotB.endTime) return false;
  return slotA.startTime < slotB.endTime && slotB.startTime < slotA.endTime;
};

/**
 * Requirement 75:
 * "select a chosen course and view its available lecture, tutorial and lab slots with remaining capacities"
 *
 * Why this is needed:
 * Allows Advisors and Coordinators to view all scheduled slots for a chosen course in the active term,
 * categorized into lecture, tutorial, and lab groups, with live remaining seat counts and availability flags
 * so they can select feasible, non-full slots for an advising student.
 */
const getCourseSlotsWithCapacity = async (courseIdentifier, termIdentifier, student = null) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(courseIdentifier);
  const courseQuery = isObjectId
    ? { $or: [{ _id: courseIdentifier }, { courseCode: courseIdentifier }] }
    : { courseCode: courseIdentifier };

  const [termDoc, course] = await Promise.all([
    resolveAcademicTerm(termIdentifier),
    Course.findOne(courseQuery).lean(),
  ]);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');
  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  // Requirement 75: "select a chosen course and view its available lecture, tutorial and lab slots"
  // If an advising student context is provided, ensure this course is selected in the student's draft schedule first
  if (student) {
    const draft = await DraftSchedule.findOne({
      student: student._id,
      term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
    });
    const isCourseSelected = (draft?.courses || []).some(
      (c) =>
        (c.course && c.course.toString() === course._id.toString()) ||
        c.courseCode === course.courseCode
    );
    if (!isCourseSelected) {
      const error = new Error(
        `Course ${course.courseCode} must be selected in the advising student's draft schedule first before viewing its slots.`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // 2. Locate Offering for this course and term
  const offeringQuery = { course: course._id };
  if (termDoc) {
    offeringQuery.term = termDoc._id;
  }
  const offering = await CourseOffering.findOne({ ...offeringQuery, publicationStatus: 'published' }).lean();
  if (!offering) {
    const error = new Error(`No published course offering found for ${course.courseCode} in term ${termName}`);
    error.statusCode = 404;
    throw error;
  }

  // 3. Fetch all slots for this offering (and auto-seed if a published offering is missing required component slots)
  let slots = await CourseSlot.find({ offering: offering._id })
    .sort({ type: 1, groupNumber: 1 })
    .lean();

  if (offering.publicationStatus === 'published') {
    const hasLec = slots.some((s) => s.type === 'lecture');
    const hasTut = slots.some((s) => s.type === 'tutorial');
    const hasLab = slots.some((s) => s.type === 'lab');

    const needLec = (course.lectureHours || 0) > 0 || (!course.lectureHours && !course.tutorialHours && !course.labHours);
    const needTut = (course.tutorialHours || 0) > 0;
    const needLab = (course.labHours || 0) > 0;

    if ((needLec && !hasLec) || (needTut && !hasTut) || (needLab && !hasLab)) {
      const codeSeed = (course.courseCode || '')
        .split('')
        .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const allDays = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
      const stdTimes = [
        { startTime: '08:15', endTime: '09:45' },
        { startTime: '10:00', endTime: '11:30' },
        { startTime: '11:45', endTime: '13:15' },
        { startTime: '13:45', endTime: '15:15' },
        { startTime: '15:45', endTime: '17:15' },
      ];
      const lecRooms = Array.from({ length: 20 }, (_, idx) => `H${idx + 1}`);
      const tutRooms = Array.from({ length: 30 }, (_, idx) => `C5.${201 + idx}`);
      const labRooms = Array.from({ length: 20 }, (_, idx) => `C7.${101 + idx} LAB`);

      const termIdForSlots = offering.term || (termDoc ? termDoc._id : undefined);
      const existingTermSlots = termIdForSlots
        ? await CourseSlot.find({ term: termIdForSlots }).populate('offering', 'instructors').lean()
        : [];
      const usedRooms = new Set();
      const usedInstructors = new Set();

      for (const es of existingTermSlots) {
        usedRooms.add(`${es.day}|${es.startTime}|${String(es.room).toUpperCase()}`);
        const instList = es.instructor ? [es.instructor] : (es.offering?.instructors || []);
        for (const inst of instList) {
          if (inst) usedInstructors.add(`${es.day}|${es.startTime}|${String(inst).toLowerCase()}`);
        }
      }

      const offInsts = Array.isArray(offering.instructors) && offering.instructors.length > 0
        ? offering.instructors
        : [''];

      const pickSlot = (type, groupNumber, prefDayIdx, prefTimeIdx, roomPool, maxCapacity) => {
        const orderedInsts = type === 'lecture' ? offInsts : [...offInsts.slice(1), offInsts[0]];
        for (let tOff = 0; tOff < stdTimes.length; tOff++) {
          const tSlot = stdTimes[(prefTimeIdx + tOff) % stdTimes.length];
          for (let dOff = 0; dOff < allDays.length; dOff++) {
            const day = allDays[(prefDayIdx + dOff) % allDays.length];
            for (const inst of orderedInsts) {
              const instKey = `${day}|${tSlot.startTime}|${String(inst).toLowerCase()}`;
              if (inst && usedInstructors.has(instKey)) continue;
              for (const room of roomPool) {
                const roomKey = `${day}|${tSlot.startTime}|${String(room).toUpperCase()}`;
                if (usedRooms.has(roomKey)) continue;
                usedRooms.add(roomKey);
                if (inst) usedInstructors.add(instKey);
                return {
                  offering: offering._id,
                  term: termIdForSlots,
                  type,
                  groupNumber,
                  day,
                  startTime: tSlot.startTime,
                  endTime: tSlot.endTime,
                  room,
                  instructor: inst || '',
                  maxCapacity,
                  assignedCount: 0,
                };
              }
            }
          }
        }
        return null;
      };

      const missingPayloads = [];

      if (needLec && !hasLec) {
        const s1 = pickSlot('lecture', 1, 0, codeSeed % stdTimes.length, lecRooms, 250);
        const s2 = pickSlot('lecture', 2, 2, codeSeed % stdTimes.length, lecRooms, 250);
        if (s1) missingPayloads.push(s1);
        if (s2) missingPayloads.push(s2);
      }
      if (needTut && !hasTut) {
        [1, 3, 4].forEach((dayIdx, gIdx) => {
          const s = pickSlot('tutorial', gIdx + 1, dayIdx, (codeSeed + 1) % stdTimes.length, tutRooms, 30);
          if (s) missingPayloads.push(s);
        });
      }
      if (needLab && !hasLab) {
        [1, 3, 5].forEach((dayIdx, gIdx) => {
          const s = pickSlot('lab', gIdx + 1, dayIdx, (codeSeed + 2) % stdTimes.length, labRooms, 25);
          if (s) missingPayloads.push(s);
        });
      }

      if (missingPayloads.length > 0 && termIdForSlots) {
        for (const payload of missingPayloads) {
          await CourseSlot.findOneAndUpdate(
            { offering: payload.offering, type: payload.type, groupNumber: payload.groupNumber },
            { $setOnInsert: payload },
            { upsert: true, new: true }
          );
        }
        slots = await CourseSlot.find({ offering: offering._id })
          .sort({ type: 1, groupNumber: 1 })
          .lean();
      }
    }
  }

  const formattedSlots = slots.map((s) => {
    const remaining = Math.max(0, s.maxCapacity - (s.assignedCount || 0));
    return {
      slotId: s._id,
      offeringId: s.offering,
      termId: s.term,
      type: s.type,
      groupNumber: s.groupNumber,
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room,
      maxCapacity: s.maxCapacity,
      assignedCount: s.assignedCount || 0,
      remainingCapacity: remaining,
      isAvailable: remaining > 0,
      instructor: offering.instructors?.[0] || 'TBA',
    };
  });

  const categorized = {
    lectures: formattedSlots.filter((s) => s.type === 'lecture'),
    tutorials: formattedSlots.filter((s) => s.type === 'tutorial'),
    labs: formattedSlots.filter((s) => s.type === 'lab'),
  };

  return {
    course: {
      courseId: course._id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      creditHours: course.creditHours,
      lectureHours: course.lectureHours || 0,
      tutorialHours: course.tutorialHours || 0,
      labHours: course.labHours || 0,
    },
    term: termName,
    offeringId: offering._id,
    slots: categorized,
    components: categorized,
    allSlots: formattedSlots,
    totalSlotsCount: formattedSlots.length,
  };
};

/**
 * Requirement 76:
 * "assign a student's lecture, tutorial and lab slots for a selected course.
 *  The action must prevent overlapping slots and must update remaining capacity atomically
 *  so two users cannot take the same final seat."
 *
 * Why this is needed:
 * Allows Advisors/Coordinators to assign the student to specific lecture, tutorial, and lab groups.
 * Enforces two critical constraints:
 * 1. Timetable collision prevention: No two assigned slots on the student's timetable may overlap in day and time.
 * 2. Atomic concurrency control: Uses conditional updates ($expr: { $lt: ['$assignedCount', '$maxCapacity'] })
 *    to prevent overbooking the last seat when concurrent users attempt to register simultaneously.
 *    If any slot fails, a rollback mechanism reverses previous increments.
 */
const assignCourseSlots = async (student, termIdentifier, slotIds = [], courseIdentifier = null) => {
  if (student && student.workflowStatus === 'Processed') {
    const error = new Error('Schedule is processed and locked. Reopen the schedule with a reason before making edits.');
    error.statusCode = 400;
    throw error;
  }
  if (!Array.isArray(slotIds) || slotIds.length === 0) {
    const error = new Error('At least one slotId must be provided');
    error.statusCode = 400;
    throw error;
  }

  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Fetch student's DraftSchedule
  let draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    draft = await DraftSchedule.create({
      student: student._id,
      term: termName,
      courses: [],
      slots: [],
      status: 'Draft',
    });
  }

  // 2. Fetch all requested CourseSlots with offering & course
  const incomingSlots = await CourseSlot.find({ _id: { $in: slotIds } })
    .populate({ path: 'offering', populate: { path: 'course' } });

  if (incomingSlots.length !== slotIds.length) {
    const error = new Error('One or more requested course slots could not be found');
    error.statusCode = 404;
    throw error;
  }

  // Requirement 76: "assign a student's lecture, tutorial and lab slots for a selected course"
  // (a) Verify all requested slots belong to the same course
  const firstCourse = incomingSlots[0].offering?.course;
  if (!firstCourse) {
    const error = new Error('Course associated with the requested slots could not be found');
    error.statusCode = 404;
    throw error;
  }

  for (const s of incomingSlots) {
    if (s.offering?.publicationStatus !== 'published') {
      const error = new Error(`Cannot assign slots for ${firstCourse.courseCode}: The course offering is not published.`);
      error.statusCode = 400;
      throw error;
    }
    const sCourse = s.offering?.course;
    if (!sCourse || sCourse._id.toString() !== firstCourse._id.toString()) {
      const error = new Error('All assigned slots in a batch must belong to the same selected course');
      error.statusCode = 400;
      throw error;
    }
  }

  // (b) If courseIdentifier was explicitly provided, verify it matches the slots' course
  if (courseIdentifier) {
    const matchesExplicit =
      firstCourse.courseCode === courseIdentifier ||
      firstCourse._id.toString() === courseIdentifier.toString();
    if (!matchesExplicit) {
      const error = new Error(
        `Requested slots belong to course ${firstCourse.courseCode}, but courseIdentifier was specified as ${courseIdentifier}`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // (c) Crucial check: Ensure that the course is selected and added to the student's draft schedule first
  const isCourseSelected = (draft.courses || []).some(
    (c) =>
      (c.course && c.course.toString() === firstCourse._id.toString()) ||
      c.courseCode === firstCourse.courseCode
  );

  if (!isCourseSelected) {
    const error = new Error(
      `Course ${firstCourse.courseCode} must be selected and added to the draft schedule first before assigning its slots.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 3. Collision check among incoming slots themselves
  for (let i = 0; i < incomingSlots.length; i++) {
    for (let j = i + 1; j < incomingSlots.length; j++) {
      if (doSlotsOverlap(incomingSlots[i], incomingSlots[j])) {
        const error = new Error(
          `Timetable clash between requested slots: ${incomingSlots[i].offering?.course?.courseCode} (${incomingSlots[i].type} on ${incomingSlots[i].day} ${incomingSlots[i].startTime}-${incomingSlots[i].endTime}) overlaps with ${incomingSlots[j].offering?.course?.courseCode} (${incomingSlots[j].type} on ${incomingSlots[j].day} ${incomingSlots[j].startTime}-${incomingSlots[j].endTime})`
        );
        error.statusCode = 400;
        throw error;
      }
    }
  }

  // 4. Collision check against already assigned slots in draft
  for (const newSlot of incomingSlots) {
    for (const existingSlot of draft.slots || []) {
      if (existingSlot.slotId && existingSlot.slotId.toString() === newSlot._id.toString()) {
        const error = new Error(`Slot ${newSlot.groupNumber} for ${newSlot.type} is already assigned to this draft schedule`);
        error.statusCode = 400;
        throw error;
      }
      if (doSlotsOverlap(newSlot, existingSlot)) {
        const error = new Error(
          `Timetable clash: Slot for ${newSlot.offering?.course?.courseCode} (${newSlot.type} on ${newSlot.day} ${newSlot.startTime}-${newSlot.endTime}) overlaps with already assigned slot ${existingSlot.courseCode} (${existingSlot.componentType} on ${existingSlot.day} ${existingSlot.startTime}-${existingSlot.endTime})`
        );
        error.statusCode = 400;
        throw error;
      }
    }
  }

  // 5. Atomic Capacity Reservation with Rollback on Contention
  const reservedSlots = [];
  try {
    for (const slotDoc of incomingSlots) {
      const atomicUpdate = await CourseSlot.findOneAndUpdate(
        {
          _id: slotDoc._id,
          $expr: { $lt: ['$assignedCount', '$maxCapacity'] },
        },
        { $inc: { assignedCount: 1 } },
        { new: true }
      );

      if (!atomicUpdate) {
        const error = new Error(
          `Slot ${slotDoc.groupNumber} for ${slotDoc.type} of ${slotDoc.offering?.course?.courseCode || 'course'} is full. Capacity reached.`
        );
        error.statusCode = 400;
        throw error;
      }
      reservedSlots.push(slotDoc._id);
    }
  } catch (err) {
    for (const reservedId of reservedSlots) {
      await releaseSeat(reservedId);
    }
    throw err;
  }

  // 6. Append reserved slots to draft.slots and ensure course is tracked in draft.courses
  for (const slotDoc of incomingSlots) {
    const course = slotDoc.offering?.course;
    draft.slots.push({
      slotId: slotDoc._id,
      courseCode: course?.courseCode || 'UNKNOWN',
      courseName: course?.courseName || '',
      componentType: slotDoc.type,
      groupNumber: slotDoc.groupNumber,
      day: slotDoc.day,
      startTime: slotDoc.startTime,
      endTime: slotDoc.endTime,
      room: slotDoc.room,
      instructor: slotDoc.offering?.instructors?.[0] || 'TBA',
    });
  }

  draft.status = 'Draft';
  await draft.save();

  await ensureEditableAndRevertToDraft(student, draft);

  const creditHoursSummary = await getCreditHoursSummary(student, termIdentifier);

  return {
    draft,
    assignedSlotsCount: incomingSlots.length,
    creditHoursSummary,
  };
};

// Reqs. 77, 78 — finds the draft slot entry for a CourseSlot id: { index, reserved }. Draft entries
// normally carry the slotId; their seat was counted when they were assigned (reserved: true). Entries
// saved without one (for example seeded drafts) are matched by the slot's course, component and group and
// get the slotId filled in, but they never took a seat (reserved: false), so moving or removing them must
// not give one back.
const findDraftSlotIndex = async (draft, slotId) => {
  const slots = draft.slots || [];
  const byId = slots.findIndex((s) => s.slotId && s.slotId.toString() === slotId.toString());
  if (byId !== -1 || !mongoose.Types.ObjectId.isValid(slotId)) return { index: byId, reserved: byId !== -1 };
  const slotDoc = await CourseSlot.findById(slotId)
    .populate({ path: 'offering', select: 'course', populate: { path: 'course', select: 'courseCode' } })
    .lean();
  const courseCode = slotDoc?.offering?.course?.courseCode;
  if (!courseCode) return { index: -1, reserved: false };
  const index = slots.findIndex((s) => !s.slotId
    && s.courseCode === courseCode
    && String(s.componentType).toLowerCase() === String(slotDoc.type).toLowerCase()
    && String(s.groupNumber) === String(slotDoc.groupNumber));
  if (index !== -1) {
    draft.slots[index].slotId = slotDoc._id;
    draft.markModified('slots');
  }
  return { index, reserved: false };
};

/**
 * Requirement 77:
 * "change a student's assigned lecture, tutorial or lab slot.
 *  The action must prevent overlapping slots and must update remaining capacity atomically
 *  so two users cannot take the same final seat."
 *
 * Why this is needed:
 * Allows Advisors/Coordinators to move a student from one group slot to another (e.g. changing
 * tutorial group 1 to tutorial group 2). Must verify no collision with other slots on the timetable,
 * atomically reserve the new seat, release the old seat, and update the draft schedule.
 */
const changeAssignedSlot = async (student, termIdentifier, oldSlotId, newSlotId, allowCrossCourse = false) => {
  if (student && student.workflowStatus === 'Processed') {
    const error = new Error('Schedule is processed and locked. Reopen the schedule with a reason before making edits.');
    error.statusCode = 400;
    throw error;
  }
  if (!oldSlotId || !newSlotId) {
    const error = new Error('Both oldSlotId and newSlotId are required');
    error.statusCode = 400;
    throw error;
  }
  if (oldSlotId.toString() === newSlotId.toString()) {
    const error = new Error('New slot must be different from the currently assigned slot');
    error.statusCode = 400;
    throw error;
  }

  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Locate DraftSchedule
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // 2. Locate Old Slot in Draft
  const { index: oldSlotIndex, reserved: oldSlotReserved } = await findDraftSlotIndex(draft, oldSlotId);
  if (oldSlotIndex === -1) {
    const error = new Error('Current slot is not assigned in the student draft schedule');
    error.statusCode = 404;
    throw error;
  }
  const oldSlotEntry = draft.slots[oldSlotIndex];

  // 3. Locate Target New Slot
  const newSlot = await CourseSlot.findById(newSlotId).populate({
    path: 'offering',
    populate: { path: 'course' },
  });
  if (!newSlot) {
    const error = new Error('Target new slot not found');
    error.statusCode = 404;
    throw error;
  }
  if (newSlot.offering?.publicationStatus !== 'published') {
    const error = new Error('Cannot change to a slot belonging to an unpublished course offering');
    error.statusCode = 400;
    throw error;
  }

  // 4. Ensure same component type (unless cross-course swap is enabled)
  if (!allowCrossCourse && newSlot.type !== oldSlotEntry.componentType) {
    const error = new Error(
      `Cannot change slot of component type '${oldSlotEntry.componentType}' to '${newSlot.type}'. Types must match.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 5. Timetable collision check against all draft slots EXCLUDING oldSlot
  const otherDraftSlots = draft.slots.filter(
    (s) => !s.slotId || s.slotId.toString() !== oldSlotId.toString()
  );
  for (const existingSlot of otherDraftSlots) {
    if (doSlotsOverlap(newSlot, existingSlot)) {
      const error = new Error(
        `Timetable clash: New slot on ${newSlot.day} ${newSlot.startTime}-${newSlot.endTime} overlaps with already assigned slot ${existingSlot.courseCode} (${existingSlot.componentType} on ${existingSlot.day} ${existingSlot.startTime}-${existingSlot.endTime})`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // 6. Atomic Reservation on New Slot
  const reservedNew = await CourseSlot.findOneAndUpdate(
    {
      _id: newSlotId,
      $expr: { $lt: ['$assignedCount', '$maxCapacity'] },
    },
    { $inc: { assignedCount: 1 } },
    { new: true }
  );

  if (!reservedNew) {
    const error = new Error(
      `Target slot ${newSlot.groupNumber} (${newSlot.type}) is full. Capacity reached.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 7. Atomic Release on Old Slot (only when it took a seat; never below zero)
  if (oldSlotReserved) await releaseSeat(oldSlotId);

  // 8. Update DraftSchedule
  const course = newSlot.offering?.course;
  draft.slots[oldSlotIndex] = {
    slotId: newSlot._id,
    courseCode: course?.courseCode || oldSlotEntry.courseCode,
    courseName: course?.courseName || oldSlotEntry.courseName,
    componentType: newSlot.type,
    groupNumber: newSlot.groupNumber,
    day: newSlot.day,
    startTime: newSlot.startTime,
    endTime: newSlot.endTime,
    room: newSlot.room,
    instructor: newSlot.offering?.instructors?.[0] || 'TBA',
  };

  draft.status = 'Draft';
  await draft.save();

  await ensureEditableAndRevertToDraft(student, draft);

  return {
    draft,
    workflowStatus: student.workflowStatus,
    message: 'Slot changed successfully',
    updatedSlot: draft.slots[oldSlotIndex],
  };
};

/**
 * Requirement 78:
 * "remove a student's assigned lecture, tutorial or lab slot.
 *  The action must prevent overlapping slots and must update remaining capacity atomically
 *  so two users cannot take the same final seat."
 *
 * Why this is needed:
 * Allows Advisors/Coordinators to de-assign a specific time slot from a student's draft schedule.
 * Automatically releases the occupied seat atomically ($inc: { assignedCount: -1 }) on the CourseSlot,
 * immediately freeing it up for other students in the registration system.
 */
const removeAssignedSlot = async (student, termIdentifier, slotId) => {
  if (student && student.workflowStatus === 'Processed') {
    const error = new Error('Schedule is processed and locked. Reopen the schedule with a reason before making edits.');
    error.statusCode = 400;
    throw error;
  }
  if (!slotId) {
    const error = new Error('slotId is required');
    error.statusCode = 400;
    throw error;
  }

  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Locate DraftSchedule
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // 2. Check if slot exists in draft
  const { index: slotIndex, reserved } = await findDraftSlotIndex(draft, slotId);
  if (slotIndex === -1) {
    const error = new Error('Slot is not assigned in the student draft schedule');
    error.statusCode = 404;
    throw error;
  }

  const removedSlot = draft.slots[slotIndex];

  // 3. Atomically release the seat on CourseSlot (only when it took a seat; never below zero)
  if (reserved) await releaseSeat(slotId);

  // 4. Remove from draft.slots
  draft.slots.splice(slotIndex, 1);
  draft.status = 'Draft';
  await draft.save();

  await ensureEditableAndRevertToDraft(student, draft);

  const creditHoursSummary = await getCreditHoursSummary(student, termIdentifier);

  return {
    draft,
    removedSlot,
    message: 'Slot removed and seat capacity released successfully',
    creditHoursSummary,
  };
};

/**
 * Clear all: removes every slot from the student's draft in one step and releases each seat it held. The courses stay in
 * the draft. A processed schedule is locked, like a single removal.
 */
const clearAssignedSlots = async (student, termIdentifier) => {
  if (student && student.workflowStatus === 'Processed') {
    const error = new Error('Schedule is processed and locked. Reopen the schedule with a reason before making edits.');
    error.statusCode = 400;
    throw error;
  }
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  const removedSlots = [...(draft.slots || [])];
  // Only a slot that took a seat (it has a slotId) gives one back, never below zero.
  await Promise.all(removedSlots.filter((s) => s.slotId).map((s) => releaseSeat(s.slotId)));
  draft.slots = [];
  draft.status = 'Draft';
  await draft.save();

  await ensureEditableAndRevertToDraft(student, draft);
  const creditHoursSummary = await getCreditHoursSummary(student, termIdentifier);
  return { draft, removedCount: removedSlots.length, message: 'All slots removed and seat capacity released successfully', creditHoursSummary };
};

/**
 * Requirement 79:
 * "view all validation issues in a draft schedule before processing it so that all conflicts,
 *  unmet prerequisites, missing mandatory courses, unpublished offerings, capacity issues,
 *  and credit-hour overages are identified."
 *
 * Why this is needed:
 * Implements the pre-processing validation engine that aggregates all schedule blockers.
 * Mandatory courses that were left out are not reported: the advisor chooses how many credit hours the
 * student takes, so leaving a failed or unattended course out of the draft is allowed (adding eligible
 * courses still waits until every mandatory course is added or removed).
 * 1. Missing required slots: courses in draft missing lecture, tutorial, or lab slots.
 * 2. Prerequisite violations: courses in draft where prerequisites are not COMPLETED in AcademicRecord.
 * 3. Unpublished offerings: courses in draft without a published offering in the term.
 * 4. Timetable clashes: overlapping assigned slots on the same day.
 * 5. Capacity issues: assigned slot exceeds maximum capacity (assignedCount > maxCapacity).
 * 6. Allowed or approved credit hours: draft credit hours exceed allowed + approved extra hours.
 */
const validateDraftSchedule = async (student, termIdentifier, preloaded = {}) => {
  const termDoc = preloaded.termDoc !== undefined ? preloaded.termDoc : await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  const draft = preloaded.draft !== undefined
    ? preloaded.draft
    : await DraftSchedule.findOne({
        student: student._id,
        term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
      });

  const blockingIssues = [];
  const warnings = [];

  if (!draft) {
    return {
      isValid: false,
      blockingIssues: [{
        type: 'NO_DRAFT',
        message: 'No draft schedule found for this student.',
      }],
      warnings: [],
      summary: null,
    };
  }

  // Check 0: Schedule cannot be empty
  if (!draft.courses || draft.courses.length === 0) {
    blockingIssues.push({
      type: 'EMPTY_SCHEDULE',
      message: 'Draft schedule must contain at least one course before it can be validated or processed.',
    });
  }

  const courseIds = (draft.courses || []).map((c) => c.course).filter(Boolean);
  const assignedSlots = draft.slots || [];
  const slotIds = assignedSlots.map((s) => s.slotId).filter(Boolean);
  const offeringBatchQuery = { course: { $in: courseIds } };
  if (termDoc) offeringBatchQuery.term = termDoc._id;

  // Run all validation queries in parallel instead of sequential per-course/per-slot round-trips
  const [allStudentRecords, courseDocs, courseOfferings, slotDocs, creditSummary, purchased] = await Promise.all([
    AcademicRecord.find({ student: student._id }).populate('course').lean(),
    courseIds.length > 0 ? Course.find({ _id: { $in: courseIds } }).lean() : Promise.resolve([]),
    courseIds.length > 0 ? CourseOffering.find(offeringBatchQuery).lean() : Promise.resolve([]),
    slotIds.length > 0 ? CourseSlot.find({ _id: { $in: slotIds } }).lean() : Promise.resolve([]),
    getCreditHoursSummary(student, termIdentifier),
    getPurchasedExtraHours(student._id, termDoc),
  ]);

  const courseDocMap = new Map();
  courseDocs.forEach((doc) => courseDocMap.set(doc._id.toString(), doc));

  const offeringByCourseId = new Map();
  courseOfferings.forEach((off) => {
    if (off.course) {
      const key = off.course.toString();
      const existing = offeringByCourseId.get(key);
      if (!existing || off.publicationStatus === 'published') {
        offeringByCourseId.set(key, off);
      }
    }
  });

  const slotDocMap = new Map();
  slotDocs.forEach((s) => slotDocMap.set(s._id.toString(), s));

  const completedCodes = new Set();
  allStudentRecords.forEach((r) => {
    if (r.status === 'COMPLETED' && r.course && r.course.courseCode) {
      completedCodes.add(r.course.courseCode.trim().toUpperCase());
    }
  });

  // Check 2: Missing Required Slots & Check 3: Prerequisites & Check 4: Unpublished Offerings
  for (const draftCourse of draft.courses || []) {
    const courseDoc = draftCourse.course ? courseDocMap.get(draftCourse.course.toString()) : null;
    const code = draftCourse.courseCode || (courseDoc ? courseDoc.courseCode : '');

    // Exempt Bachelor Project (BACH801) from standard timetable slot and offering checks
    if ((code || '').toUpperCase() === 'BACH801') {
      continue;
    }

    // Check 2: Required slots. Every 2 contact hours of a component is one slot (a 4-hour lecture needs 2 lecture
    // slots, a 3-hour lecture needs 2, a 1- or 2-hour one needs 1); a component with too few or too many slots blocks.
    if (courseDoc) {
      const required = requiredSlotCounts(courseDoc);
      for (const componentType of ['lecture', 'tutorial', 'lab']) {
        const needed = required[componentType];
        if (needed === 0) continue;
        const assigned = assignedSlots.filter((s) => s.courseCode === code && s.componentType === componentType).length;
        if (assigned < needed) {
          blockingIssues.push({
            type: 'MISSING_REQUIRED_SLOT',
            courseCode: code,
            componentType,
            required: needed,
            assigned,
            message: `${code} needs ${needed} ${componentType} slot${needed > 1 ? 's' : ''} (every 2 credit hours is one slot), ${assigned} chosen.`,
          });
        } else if (assigned > needed) {
          blockingIssues.push({
            type: 'TOO_MANY_SLOTS',
            courseCode: code,
            componentType,
            required: needed,
            assigned,
            message: `${code} needs ${needed} ${componentType} slot${needed > 1 ? 's' : ''} (every 2 credit hours is one slot), ${assigned} chosen.`,
          });
        }
      }

      // Check 3: Prerequisites
      if (courseDoc.prerequisites && courseDoc.prerequisites.length > 0) {
        for (const prereq of courseDoc.prerequisites) {
          const cleanPrereq = (prereq || '').trim().toUpperCase();
          if (cleanPrereq && !completedCodes.has(cleanPrereq)) {
            blockingIssues.push({
              type: 'UNMET_PREREQUISITE',
              courseCode: code,
              prerequisite: cleanPrereq,
              message: `Prerequisite unmet for ${code}: ${cleanPrereq} has not been completed.`,
            });
          }
        }
      }
    }

    // Check 4: Unpublished Offering
    const offering = draftCourse.course ? offeringByCourseId.get(draftCourse.course.toString()) : null;
    if (!offering || offering.publicationStatus !== 'published') {
      blockingIssues.push({
        type: 'UNPUBLISHED_OFFERING',
        courseCode: code,
        message: `Course offering for ${code} is not published for this academic term.`,
      });
    }
  }

  // Check 5: Timetable Clashes
  for (let i = 0; i < assignedSlots.length; i++) {
    for (let j = i + 1; j < assignedSlots.length; j++) {
      const slotA = assignedSlots[i];
      const slotB = assignedSlots[j];
      if (doSlotsOverlap(slotA, slotB)) {
        blockingIssues.push({
          type: 'TIMETABLE_CLASH',
          day: slotA.day,
          courseCodeA: slotA.courseCode,
          courseCodeB: slotB.courseCode,
          message: `Timetable clash on ${slotA.day}: ${slotA.courseCode} (${slotA.componentType}, ${slotA.startTime}-${slotA.endTime}) overlaps with ${slotB.courseCode} (${slotB.componentType}, ${slotB.startTime}-${slotB.endTime}).`,
        });
      }
    }
  }

  // Check 6: Slot Capacity Overages
  for (const slot of assignedSlots) {
    if (slot.slotId) {
      const slotDoc = slotDocMap.get(slot.slotId.toString());
      if (slotDoc && slotDoc.assignedCount > slotDoc.maxCapacity) {
        blockingIssues.push({
          type: 'CAPACITY_EXCEEDED',
          courseCode: slot.courseCode,
          componentType: slot.componentType,
          slotId: slot.slotId,
          assignedCount: slotDoc.assignedCount,
          maxCapacity: slotDoc.maxCapacity,
          message: `Assigned slot for ${slot.courseCode} (${slot.componentType}) exceeds maximum capacity (${slotDoc.assignedCount}/${slotDoc.maxCapacity}).`,
        });
      }
    }
  }

  const electivesHeld = await electivesAmong([
    ...passedCourseCodesOf(allStudentRecords),
    ...(draft.courses || []).map((c) => c.courseCode),
    ...(draft.slots || []).map((x) => x.courseCode),
  ]);
  if (electivesHeld.length > REQUIRED_ELECTIVES) {
    blockingIssues.push({
      type: 'ELECTIVE_LIMIT',
      message: `A student takes exactly ${REQUIRED_ELECTIVES} electives; this schedule makes ${electivesHeld.length}: ${electivesHeld.join(', ')}.`,
    });
  }

  // Check 7: Credit Hour Ceilings (Reqs 73, 79)
  if (creditSummary.selectedCreditHours > creditSummary.totalAllowedHours) {
    blockingIssues.push({
      type: 'CREDIT_HOURS_EXCEEDED',
      selectedCreditHours: creditSummary.selectedCreditHours,
      allowedCreditHours: creditSummary.totalAllowedHours,
      message: `Selected credit hours (${creditSummary.selectedCreditHours}) exceed total allowed credit hours (${creditSummary.totalAllowedHours}).`,
    });
  }
  // The extra hours are only for the courses paid for with them; the other courses fit in the normal allowance.
  // A coordinator's courses with the bachelor project go on its automatic extra-hours request (Req. 60).
  const ownHours = ownSelectedHours(creditSummary, purchased.codes);
  if (!creditSummary.bachelorPlanned && ownHours > creditSummary.allowedCreditHours) {
    blockingIssues.push({
      type: 'EXTRA_HOURS_NOT_FOR_COURSE',
      selectedCreditHours: ownHours,
      allowedCreditHours: creditSummary.allowedCreditHours,
      message: `Courses not paid for as extra hours take ${ownHours} credit hours, over the normal allowance of ${creditSummary.allowedCreditHours}. The extra hours are only for the courses paid for with them.`,
    });
  }

  if (creditSummary.pendingExtraHours > 0) {
    warnings.push({
      type: 'PENDING_EXTRA_HOURS',
      message: `Student has an extra credit hours request (${creditSummary.pendingExtraHours} hrs) pending coordinator decision.`,
    });
  }

  return {
    isValid: blockingIssues.length === 0,
    blockingIssues,
    warnings,
    summary: {
      totalCourses: (draft.courses || []).length,
      totalSlots: assignedSlots.length,
      selectedCreditHours: creditSummary.selectedCreditHours,
      totalAllowedHours: creditSummary.totalAllowedHours,
      remainingCreditHours: creditSummary.remainingCreditHours,
      draftStatus: draft.status,
      workflowStatus: student.workflowStatus,
    },
  };
};

/**
 * Requirement 80:
 * "mark a completed and valid advising schedule as Ready for Student Review so that
 *  the advising student can view their full schedule and submit any slot-change requests before processing.
 *  Marking as Ready for Student Review is only permitted when every required course and lecture, tutorial,
 *  and lab slot is assigned, and no blocking validation issue remains."
 *
 * Why this is needed:
 * Moves an advising schedule from draft mode to student review mode, guaranteeing zero blocking issues.
 * Synchronizes ProcessedSchedule so the student has read-only visibility into their weekly timetable
 * and unlocks pre-processing slot-change requests.
 */
const markScheduleReadyForReview = async (student, termIdentifier, actorUserId = null) => {
const termDoc = await resolveAcademicTerm(termIdentifier);

if (termDoc?.termType === 'SUMMER') {
  const error = new Error(
    'Summer slots must be assigned through Summer Registration, not the regular advising schedule.'
  );
  error.statusCode = 400;
  throw error;
}

const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });

  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // 1. Authoritative validation check (reuses preloaded termDoc & draft)
  const validation = await validateDraftSchedule(student, termIdentifier, { termDoc, draft });
  if (!validation.isValid) {
    const error = new Error('Schedule cannot be marked Ready for Student Review due to blocking validation issues');
    error.statusCode = 400;
    error.validationIssues = validation.blockingIssues;
    throw error;
  }

  // 2-4. Transition draft status, update student workflowStatus, and sync ProcessedSchedule in parallel
  draft.status = 'Ready for Student Review';
  // Req. 158: the first time a schedule is sent for review, for the advisor's average days to send a schedule
  if (!draft.sentForReviewAt) draft.sentForReviewAt = new Date();
  storeSavedCopy(draft, actorUserId);
  setWorkflowStatus(student, 'Ready for Student Review');
  student.blockingStep = 'Waiting on student review';

  const [, , processed] = await Promise.all([
    draft.save(),
    student.save(),
    ProcessedSchedule.findOneAndUpdate(
      { student: student._id, term: draft.term },
      {
        $set: {
          student: student._id,
          term: draft.term,
          studyGroup: student.studyGroup != null ? String(student.studyGroup) : null,
          slots: (draft.slots || []).map((s) => ({
            courseCode: s.courseCode,
            courseName: s.courseName,
            componentType: s.componentType,
            groupNumber: s.groupNumber != null ? String(s.groupNumber) : undefined,
            day: s.day,
            startTime: s.startTime,
            endTime: s.endTime,
            room: s.room,
            instructor: s.instructor,
          })),
          scheduleStatus: 'Ready for Student Review',
          status: 'ACTIVE',
          version: draft.version || 1,
        },
      },
      { upsert: true, new: true }
    ),
  ]);

  // Req. 117 — let the student know the schedule is waiting on their review.
  await notificationService.notifyStudent(
    student,
    notificationTemplates.scheduleReadyForReview({ term: termName })
  );

  return {
    draft,
    processedSchedule: processed,
    studentDetails: {
      studentId: student.studentId,
      workflowStatus: student.workflowStatus,
      blockingStep: student.blockingStep,
    },
    message: 'Advising schedule marked Ready for Student Review successfully.',
  };
};

/**
 * Requirement 81:
 * "process a valid advising schedule so that the schedule is finalized, seat counts are confirmed,
 *  and the student's registration is completed. Blocked while any slot-change request is Pending or
 *  while a required approval or payment choice remains unresolved."
 *
 * Why this is needed:
 * Authoritatively locks and finalizes the student's advising schedule. Prevents premature finalization
 * if student has open slot changes or unsettled extra-hour payments, updates the status to Processed,
 * and records an immutable entry in the ScheduleActivityLog audit trail.
 */
const createScheduleSnapshot = (schedule) => ({
  term: schedule.term,
  studyGroup: schedule.studyGroup,
  slots: (schedule.slots || []).map((slot) => ({
    courseCode: slot.courseCode,
    courseName: slot.courseName,
    componentType: slot.componentType,
    groupNumber: slot.groupNumber,
    day: slot.day,
    startTime: slot.startTime,
    endTime: slot.endTime,
    room: slot.room,
    instructor: slot.instructor,
  })),
});

const processAdvisingSchedule = async (student, termIdentifier, advisorUserId) => {
  // Requirements 81 & 123 — Staff user identity is mandatory to record audit trail in ScheduleActivityLog
  if (!advisorUserId) {
    const error = new Error('Advisor or coordinator user identity is required to process schedule.');
    error.statusCode = 400;
    throw error;
  }

 const termDoc = await resolveAcademicTerm(termIdentifier);

if (termDoc?.termType === 'SUMMER') {
  const error = new Error(
    'Summer slots must be changed through Summer Registration, not the regular advising schedule.'
  );
  error.statusCode = 400;
  throw error;
}

const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });

  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // 1. Guard: Check for pending slot-change requests
  const pendingSlotChanges = await SlotChangeRequest.find({
    student: student._id,
    status: 'Pending',
  });
  if (pendingSlotChanges.length > 0) {
    const error = new Error('Cannot process schedule while student has pending slot-change requests.');
    error.statusCode = 400;
    error.pendingSlotChanges = pendingSlotChanges;
    throw error;
  }

  // 2. Guard: Check for unresolved extra-hours approval or payment choice
  const pendingExtraHoursQuery = {
    student: student._id,
    isSummer: { $ne: true }, // Req. 142: a Summer course request never blocks a regular schedule
    $or: [
      { status: 'PENDING' },
      { status: 'APPROVED', settlementOption: 'PENDING' },
    ],
  };
  if (termDoc) pendingExtraHoursQuery.term = termDoc._id;
  const unresolvedExtraHours = await ExtraHoursRequest.find(pendingExtraHoursQuery);
  if (unresolvedExtraHours.length > 0) {
    const error = new Error('Cannot process schedule while a required extra-hours approval or payment choice remains unresolved.');
    error.statusCode = 400;
    error.unresolvedExtraHours = unresolvedExtraHours;
    throw error;
  }

  // 3. Guard: Schedule must be valid and free of blocking issues
  const validation = await validateDraftSchedule(student, termIdentifier);
  if (!validation.isValid) {
    const error = new Error('Schedule cannot be processed due to blocking validation issues');
    error.statusCode = 400;
    error.validationIssues = validation.blockingIssues;
    throw error;
  }

  // 4. Update draft status; the processed draft is also its saved copy
  draft.status = 'Processed';
  storeSavedCopy(draft, advisorUserId);
  await draft.save();

  // 5. Update student workflowStatus and clear blockingStep
  setWorkflowStatus(student, 'Processed');
  student.blockingStep = 'None';
  await student.save();

  // 6. Synchronize ProcessedSchedule with scheduleStatus = 'Processed'
  const processed = await ProcessedSchedule.findOneAndUpdate(
    { student: student._id, term: draft.term },
    {
      $set: {
        student: student._id,
        term: draft.term,
        studyGroup: student.studyGroup != null ? String(student.studyGroup) : null,
        slots: (draft.slots || []).map((s) => ({
          courseCode: s.courseCode,
          courseName: s.courseName,
          componentType: s.componentType,
          groupNumber: s.groupNumber != null ? String(s.groupNumber) : undefined,
          day: s.day,
          startTime: s.startTime,
          endTime: s.endTime,
          room: s.room,
          instructor: s.instructor,
        })),
        scheduleStatus: 'Processed',
        status: 'ACTIVE',
        version: draft.version || 1,
      },
    },
    { upsert: true, new: true }
  );

  // 7. Record PROCESSED audit entry in ScheduleActivityLog (Reqs 81 & 123)
  const activityLog = await ScheduleActivityLog.create({
    studentId: student._id,
    action: 'PROCESSED',
    scheduleVersion: draft.version || 1,
    userId: advisorUserId,
    actionDate: new Date(),
    scheduleSnapshot: createScheduleSnapshot(processed),
  });

  // Req. 117 — schedule processing is a student-facing event.
  await notificationService.notifyStudent(
    student,
    notificationTemplates.scheduleProcessed({ term: termName })
  );

  return {
    draft,
    processedSchedule: processed,
    activityLog,
    studentDetails: {
      studentId: student.studentId,
      workflowStatus: student.workflowStatus,
      blockingStep: student.blockingStep,
    },
    message: 'Advising schedule processed and finalized successfully.',
  };
};

/**
 * Requirement 82:
 * "reopen a processed advising schedule and provide a reason so that needed adjustments can be made.
 *  Returns schedule to Draft status, hides it from student until completed, validated, and marked
 *  Ready for Student Review again. Reason is strictly required."
 *
 * Why this is needed:
 * Allows an Advisor or Coordinator to unlock a finalized or reviewed schedule for modifications.
 * Enforces mandatory written justification, bumps schedule version, resets workflow status to Draft,
 * hides the timetable from the student (scheduleStatus = 'Draft'), and writes an immutable audit record.
 */
const reopenAdvisingSchedule = async (student, termIdentifier, reason, advisorUserId) => {
  if (!reason || typeof reason !== 'string' || !reason.trim()) {
    const error = new Error('A valid reason is strictly required to reopen a schedule.');
    error.statusCode = 400;
    throw error;
  }

  if (!advisorUserId) {
    const error = new Error('Advisor or coordinator user identity is required to reopen schedule.');
    error.statusCode = 400;
    throw error;
  }

  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  let draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });

  // A processed schedule without a draft (for example one created directly as processed data): rebuild
  // the draft from the processed schedule so it can be reopened and edited.
  if (!draft) {
    const processedOnly = await ProcessedSchedule.findOne({ student: student._id, term: termName }).lean();
    if (processedOnly && processedOnly.scheduleStatus === 'Processed') {
      const slots = (processedOnly.slots || []).map((sl) => ({
        ...sl,
        slotId: sl.slotId && mongoose.Types.ObjectId.isValid(sl.slotId) ? sl.slotId : undefined,
      }));
      const codes = [...new Set(slots.map((sl) => sl.courseCode).filter(Boolean))];
      const catalogue = codes.length ? await Course.find({ courseCode: { $in: codes } }).select('courseCode courseName creditHours').lean() : [];
      draft = await DraftSchedule.create({
        student: student._id,
        term: termName,
        courses: catalogue.map((c) => ({
          course: c._id, courseCode: c.courseCode, courseName: c.courseName, creditHours: c.creditHours || 0, isMandatory: false,
        })),
        slots,
        status: 'Processed',
        version: processedOnly.version || 1,
      });
    }
  }

  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // Reopen is valid if student is Processed, Ready for Student Review, Ready to Process, or the draft is Processed/Ready for Student Review
  const canReopen =
    ['Processed', 'Ready for Student Review', 'Ready to Process'].includes(student.workflowStatus) ||
    ['Processed', 'Ready for Student Review'].includes(draft.status);

  if (!canReopen) {
    const error = new Error('Only processed or ready for review schedules can be reopened.');
    error.statusCode = 400;
    throw error;
  }

  // 1. Increment version & revert status to ACTIVE
  draft.version = (draft.version || 1) + 1;
  draft.status = 'Draft';

  // 2. Mark the student Reopened (behaves as Draft until the first edit) and update blockingStep
  setWorkflowStatus(student, 'Reopened');
  student.blockingStep = 'Draft under revision by advisor';

  // 1-3. The draft, the student and the processed schedule are separate documents: save them together.
  //      Hiding the schedule from the student sets ProcessedSchedule.scheduleStatus to 'Draft'.
  const [, , processed] = await Promise.all([
    draft.save(),
    student.save(),
    ProcessedSchedule.findOneAndUpdate(
      { student: student._id, term: draft.term },
      { $set: { scheduleStatus: 'Draft', version: draft.version } },
      { new: true }
    ),
  ]);

  // 4. Record the REOPENED audit entry and (Req. 117) tell the student, together.
  const [activityLog] = await Promise.all([
    ScheduleActivityLog.create({
      studentId: student._id,
      action: 'REOPENED',
      scheduleVersion: draft.version,
      userId: advisorUserId,
      reopeningReason: reason.trim(),
      actionDate: new Date(),
      scheduleSnapshot: createScheduleSnapshot(processed || {
        term: draft.term,
        studyGroup: student.studyGroup != null ? String(student.studyGroup) : null,
        slots: draft.slots || [],
      }),
    }),
    notificationService.notifyStudent(
      student,
      notificationTemplates.scheduleReopened({ term: termName, reason: reason.trim() })
    ),
  ]);

  return {
    draft,
    processedSchedule: processed,
    activityLog,
    studentDetails: {
      studentId: student.studentId,
      workflowStatus: student.workflowStatus,
      blockingStep: student.blockingStep,
    },
    reopeningReason: reason.trim(),
    message: 'Advising schedule reopened successfully and returned to draft.',
  };
};

/** Refuses extra-hours courses that would take a student above the required electives. */
const assertRequestedElectives = async (student, termId, courseCodes, excludeRequestId) => {
  const termDoc = await resolveAcademicTerm(String(termId));
  if (!termDoc) return;
  const draft = await DraftSchedule.findOne({ student: student._id, term: { $in: [termDoc.name, String(termDoc._id)] } })
    .select('courses.courseCode').lean();
  const held = (draft?.courses || []).map((c) => c.courseCode);
  await assertElectiveLimit(student, held, [...held, ...courseCodes], termDoc, excludeRequestId);
};

module.exports = {
  REQUIRED_ELECTIVES,
  assertRequestedElectives,
  electivesAmong,
  passedCourseCodesOf,
  calculateCreditHourAllowance,
  getPurchasedExtraHours,
  syncPurchasedCourses,
  checkBachelorProjectEligibility,
  MANDATORY_COURSE_TYPES,
  getBachelorProjectEligibility,
  validateBachelorProjectConstraints,
  BACHELOR_PROJECT_CODE,
  nextTermName,
  bachelorTermOptions,
  isBachelorPlannedFor,
  syncBachelorExtraHours,
  placeBachelorProjectInDraft,
  assertBachelorLimits,
  BACHELOR_LIMITS,
  calculateScheduleStatus,
  refreshWorkflowStatus,
  processRemovalRequest,
  removeMandatoryCourseDirectly,
  restoreRemovedMandatoryCourse,
  getRemovalStatusByCourse,
  validateRemovalReason,
  resolveAcademicTerm,
  getEligibleOtherCourses,
  getUnresolvedMandatoryCourses,
  completedCodesOf,
  unmetPrerequisitesOf,
  getCreditHoursSummary,
  addNonMandatoryCourse,
  removeNonMandatoryCourse,
  getDraftSchedule,
  saveDraftSchedule,
  doSlotsOverlap,
  getCourseSlotsWithCapacity,
  assignCourseSlots,
  changeAssignedSlot,
  removeAssignedSlot,
  clearAssignedSlots,
  validateDraftSchedule,
  markScheduleReadyForReview,
  processAdvisingSchedule,
  reopenAdvisingSchedule,
};