// Requirements: 30–34, 121 — student schedules and group assignment

const ProcessedSchedule = require('../models/ProcessedSchedule');
const { activeSummerTerm, regularScheduleFilter, currentScheduleFilter } = require('../utils/currentSchedule');
const ScheduleTemplate  = require('../models/ScheduleTemplate');
const Course            = require('../models/Course');
const Student           = require('../models/Student');
const { successResponse, errorResponse } = require('../utils/response');
const CourseOffering = require('../models/CourseOffering'); 
const CourseSlot = require('../models/CourseSlot');
// Req. 30 — Assign/reassign a normal student to a standard schedule group

const DraftSchedule = require('../models/DraftSchedule');
const AcademicTerm = require('../models/AcademicTerm');
const advisingReminderService = require('../services/advisingReminderService');
const { setWorkflowStatus } = require('../utils/workflowStatus');
// Reqs. 16, 17 — a schedule not processed by the advising deadline is hidden from the student
const { isHiddenFromStudent, isTermPastAdvisingDeadline } = require('../utils/scheduleVisibility');

// Controller: Schedule retrieval, generation, and validation
// Req. 30
exports.assignGroup = async (req, res, next) => {
  try {
    const { studentId, studyGroup, term } = req.body;
    if (!studentId || !studyGroup || !term)
      return errorResponse(res, 'studentId, studyGroup, term required', 400);

    const student = await Student.findOne({ studentId, studentType: 'NORMAL' });
    if (!student) return errorResponse(res, 'Normal student not found', 404);

    const tpl = await ScheduleTemplate.findOne({
      major: student.major,
      semester: student.currentSemester,
      studyGroup,
      term,
    });
    if (!tpl) return errorResponse(res, 'No template for that major/semester/group/term', 404);

    // Req. 30 — seats are reserved in the new group (and released from the old one when the
    // student is moved), so a full group is refused and reassigning keeps the counts right.
    const assignment = require('../services/templateAssignmentService');
    const staffUserId = req.user?.id || req.user?._id;
    const existing = await ProcessedSchedule.findOne({ student: student._id, term }).lean();
    if (!existing) {
      if (!(await assignment.assignStudents(tpl, [student], staffUserId))) {
        return errorResponse(res, 'This group has no seats left', 409);
      }
    } else if (String(existing.studyGroup) !== String(studyGroup)) {
      if (!(await assignment.move(student._id, existing, tpl, staffUserId))) {
        return errorResponse(res, 'This group has no seats left', 409);
      }
    }
    const schedule = await ProcessedSchedule.findOne({ student: student._id, term });

    return successResponse(
      res,
      { student: { id: student._id, studyGroup }, schedule },
      'Student assigned to group'
    );
  } catch (e) { next(e); }
};
// Req. 31 — weekly schedule view
/**
 * The schedule an administrator sees for an advising student: the last version saved on purpose.
 * - A processed schedule (not reopened) is shown as processed.
 * - Otherwise the draft's saved copy (Save draft, Mark ready for review or Process; see
 *   advisingService.storeSavedCopy), never the builder's work in progress.
 * - A reopened schedule from before saved copies existed falls back to its last processed version.
 * Returns null when nothing has been saved yet.
 */
const getLastSavedAdvisingSchedule = async (student) => {
  const filter = await currentScheduleFilter(student._id);
  const [processed, draft] = await Promise.all([
    ProcessedSchedule.findOne(filter).sort({ updatedAt: -1 }).lean(),
    DraftSchedule.findOne(filter).sort({ updatedAt: -1 }).lean(),
  ]);

  if (processed && processed.scheduleStatus === 'Processed') return processed;

  const copy = draft?.savedCopy;
  if (copy?.savedAt) {
    const { savedCopy, ...rest } = draft;
    return {
      ...rest,
      courses: copy.courses || [],
      slots: copy.slots || [],
      savedAt: copy.savedAt,
      scheduleStatus: processed && processed.scheduleStatus !== 'Draft' ? processed.scheduleStatus : 'Draft',
    };
  }

  if (processed) return { ...processed, savedAt: processed.updatedAt };
  return null;
};

exports.getWeeklySchedule = async (req, res, next) => {
  try {
    const me = req.user;
    const student = await Student.findOne({ studentId: req.params.studentId });
    if (!student) return errorResponse(res, 'Student not found', 404);

    const isOwner = me.id && me.id.toString() === student.user.toString();
    const isStaff = ['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'].includes(me.role);
    if (!isOwner && !isStaff) return errorResponse(res, 'Forbidden', 403);

    // An administrator sees an advising student's schedule read-only, as it was last saved on purpose.
    if (me.role === 'ADMINISTRATOR' && student.studentType === 'ADVISING') {
      const saved = await getLastSavedAdvisingSchedule(student);
      if (!saved) return errorResponse(res, 'No saved draft', 404);
      const savedTerm = await AcademicTerm.findOne({ name: saved.term });
      return successResponse(res, {
        ...saved,
        scheduleSwapDeadline: savedTerm?.scheduleSwapDeadline,
        advisingDeadline: savedTerm?.advisingDeadline,
      }, 'Fetched weekly schedule');
    }

          // 1. Try to find a Processed Schedule first
    // Req. 137-b: only the active term's schedule — the Summer one while a Summer term is active.
    const currentFilter = await currentScheduleFilter(student._id);
    let schedule = await ProcessedSchedule
      .findOne(currentFilter)
      .sort({ updatedAt: -1 });
      
    let isDraft = false;

    // 2. If no processed schedule exists, check the Draft Schedule model
    if (!schedule) {
      const draft = await DraftSchedule
        .findOne(currentFilter)
        .sort({ updatedAt: -1 });

      const hasDraftContent =
        (draft?.courses?.length || 0) > 0 || (draft?.slots?.length || 0) > 0;
      const workflowNotStarted =
        !student.workflowStatus || student.workflowStatus === 'Not Started';

      if (draft && (hasDraftContent || !workflowNotStarted)) {
        schedule = draft.toObject(); // Convert to plain object so we can add the status
        schedule.scheduleStatus = 'Draft';
        isDraft = true;
      }
    }

    if (!schedule) return errorResponse(res, 'No schedule', 404);

         //fix will add this to match the reqs strictly — status gating for owners
    if (isOwner && !isStaff) {
      // Normal Student: only Processed
      if (student.studentType === 'NORMAL') {
        if (schedule.scheduleStatus !== 'Processed') {
          return errorResponse(res, 'Schedule not yet available', 403);
        }
      }
      // Advising Student: Ready for Student Review, Ready to Process, or Processed
      if (student.studentType === 'ADVISING') {
        // ADDED: If it's a draft, students cannot see it (Req 31)
        if (isDraft || !['Ready for Student Review', 'Ready to Process', 'Processed'].includes(schedule.scheduleStatus)) {
          return errorResponse(res, 'Schedule not yet available for review', 403);
        }
        // Reqs. 16, 17: a schedule that was not processed by its term's advising deadline is no schedule for the
        // student (the documents are kept and staff still see them).
        if (await isHiddenFromStudent(schedule)) {
          return errorResponse(res, 'The advising deadline has passed. Your schedule was not processed, so there is no schedule for this term.', 404);
        }
      }
    }
        //fix end
    
    // 👇 NEW: Fetch the term and attach the deadlines
    const termData = await AcademicTerm.findOne({ name: schedule.term });
    
    // Convert to object to inject the fields
    const responseData = schedule.toObject ? schedule.toObject() : schedule;
    
    return successResponse(res, {
      ...responseData,
      scheduleSwapDeadline: termData?.scheduleSwapDeadline,
      advisingDeadline: termData?.advisingDeadline
    }, 'Fetched weekly schedule');
  } catch (e) { next(e); }
};
// Template slots may store "Math103" / "ELCT201" (no space, mixed case) while the catalogue stores
// "MATH 103" / "ELCT 201"; both sides are normalized before they are compared.
const normalizeCode = (c) => (c || '').replace(/\s+/g, '').toUpperCase();

// Reqs. 32 / 33: a student's registration is their processed schedule of the ACTIVE term. An advising student whose
// schedule is under review (Ready for Student Review or Ready to Process) and who has asked for a slot change this term has
// their courses registered too, because the schedule is then in use; with no request the schedule is not set yet. A draft,
// reopened schedule or a schedule of another term is no registration, so the student sees no registered courses.
const getRegisteredSchedule = async (student) => {
  const activeTerm = await activeSummerTerm()
    || await AcademicTerm.findOne({ status: 'ACTIVE', termType: { $ne: 'SUMMER' } }).sort({ termStart: -1 }).lean();
  if (!activeTerm) return { activeTerm: null, schedule: null };
  let schedule = await ProcessedSchedule
    .findOne({ student: student._id, term: activeTerm.name, scheduleStatus: 'Processed' })
    .sort({ updatedAt: -1 })
    .lean();
  // Reqs. 16, 17: after the advising deadline only a processed schedule is a registration.
  if (!schedule && student.studentType === 'ADVISING' && !(await isTermPastAdvisingDeadline(activeTerm.name))) {
    const SlotChangeRequest = require('../models/SlotChangeRequest');
    const hasRequest = await SlotChangeRequest.exists({ student: student._id, term: activeTerm.name });
    if (hasRequest) {
      schedule = await ProcessedSchedule
        .findOne({ student: student._id, term: activeTerm.name, scheduleStatus: { $in: ['Ready for Student Review', 'Ready to Process'] } })
        .sort({ updatedAt: -1 })
        .lean();
    }
  }
  return { activeTerm, schedule: schedule && (schedule.slots || []).length ? schedule : null };
};

// Req. 32 — registered courses + credit hours
exports.getRegisteredCourses = async (req, res, next) => {
  try {
    const student = await Student.findOne({ studentId: req.params.studentId });
    if (!student) return errorResponse(res, 'Student not found', 404);

    //fix will add this to match the reqs strictly — spec actors are only Normal/Advising Student
    const isOwner = req.user.id && req.user.id.toString() === student.user.toString();
    if (!isOwner) return errorResponse(res, 'Forbidden', 403);
    //fix end

    const { activeTerm, schedule: sched } = await getRegisteredSchedule(student);
    if (!sched) {
      return successResponse(res, { courses: [], totalCreditHours: 0, term: activeTerm?.name || null }, 'No processed schedule in the active term');
    }

    const normalize = normalizeCode;

    const codes = [...new Set(sched.slots.map(s => s.courseCode))];
    const allCourses = await Course.find({}).select('courseCode courseName creditHours');
    const byNorm = Object.fromEntries(allCourses.map(c => [normalize(c.courseCode), c]));

    let total = 0;
    const courses = codes.map(code => {
      const c = byNorm[normalize(code)];
      const ch = c?.creditHours || 0;
      total += ch;
      return {
        courseCode: c?.courseCode || code,
        courseName: c?.courseName || '',
        creditHours: ch,
      };
    });
    return successResponse(res, { courses, totalCreditHours: total, term: activeTerm.name }, 'Fetched registered courses');
  } catch (e) { next(e); }
};
// Req. 33 — one registered course: every lecture, tutorial and lab group of its published offering in the active
// term (group number, day, time, room). No seat counts, and the student's own slots are not marked.
exports.getCourseSlots = async (req, res, next) => {
  try {
    const student = await Student.findOne({ studentId: req.params.studentId });
    if (!student) return errorResponse(res, 'Student not found', 404);

    //fix will add this to match the reqs strictly — spec actors are only Normal/Advising Student
    if (req.user.role !== 'STUDENT') {
      return errorResponse(res, 'Forbidden', 403);
    }
    const isOwner = req.user.id && req.user.id.toString() === student.user.toString();
    if (!isOwner) return errorResponse(res, 'Forbidden', 403);
    //fix end

    const { activeTerm, schedule: sched } = await getRegisteredSchedule(student);
    if (!sched) return errorResponse(res, 'No processed schedule in the active term', 404);

    const target = normalizeCode(req.params.courseCode);
    const mine = sched.slots.filter((s) => normalizeCode(s.courseCode) === target);
    if (!mine.length) return errorResponse(res, 'This course is not in your registered courses', 404);

    const course = (await Course.find({}).select('courseCode courseName creditHours').lean())
      .find((c) => normalizeCode(c.courseCode) === target) || null;
    const offering = course
      ? await CourseOffering.findOne({ course: course._id, term: activeTerm._id, publicationStatus: 'published' }).lean()
      : null;
    const offeringSlots = offering
      ? await CourseSlot.find({ offering: offering._id }).sort({ type: 1, groupNumber: 1, day: 1, startTime: 1 }).lean()
      : [];

    // Students see the groups only: no seat counts, and their own slots are not singled out.
    const slots = offeringSlots.map((s) => ({
      slotId: String(s._id),
      courseCode: course.courseCode,
      courseName: course.courseName,
      componentType: s.type,
      groupNumber: s.groupNumber,
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room,
    }));

    return successResponse(res, {
      courseCode: course?.courseCode || req.params.courseCode,
      courseName: course?.courseName || mine[0].courseName || '',
      creditHours: course?.creditHours || 0,
      term: activeTerm.name,
      slots,
    }, 'Fetched course slots');
  } catch (e) { next(e); }
};

// Req. 34 — eligible swap groups
exports.getSwapEligibleGroups = async (req, res, next) => {
  try {
    if (req.user.role !== 'STUDENT') {
      return errorResponse(res, 'Normal students only', 403);
    }

    const student = await Student.findOne({
      studentId: req.params.studentId,
      studentType: 'NORMAL',
    });

    if (!student) return errorResponse(res, 'Student not found', 404);

    const isOwner = req.user.id && req.user.id.toString() === student.user.toString();
    if (!isOwner) return errorResponse(res, 'Forbidden', 403);

    const mySched = await ProcessedSchedule
      .findOne({ student: student._id, scheduleStatus: 'Processed' })
      .sort({ updatedAt: -1 });
    if (!mySched) return errorResponse(res, 'No processed schedule', 404);

    const mySet = [...new Set(mySched.slots.map(s => s.courseCode))].sort().join('|');

    const candidates = await ScheduleTemplate.find({
      term: mySched.term,
      studyGroup: { $ne: mySched.studyGroup },
    });

    const eligible = candidates
      .filter(t => [...new Set(t.slots.map(s => s.courseCode))].sort().join('|') === mySet)
      .map(t => ({ groupNumber: t.studyGroup, schedule: t.slots }));

    return successResponse(res, eligible, 'Fetched eligible groups');
  } catch (e) { next(e); }
};
// Req. 30
exports.getAvailableGroups = async (req, res, next) => {
  try {
    const { term, major, semester } = req.query;
    const query = {};
    if (term) query.term = term;
    if (major) query.major = major;
    if (semester) query.semester = Number(semester);
    const templates = await ScheduleTemplate.find(query).lean();
    const groups = templates.map(t => ({
      _id: t._id,
      studyGroup: t.studyGroup,
      major: t.major,
      semester: t.semester,
      term: t.term,
      slots: Array.isArray(t.slots) ? t.slots : [],
      label: `Group ${t.studyGroup} (${t.major} Sem ${t.semester}) - ${(t.slots || []).map(s => s.courseCode).filter(Boolean).join(', ')}`
    }));
    return successResponse(res, groups, 'Fetched groups');
  } catch (e) { next(e); }
};

// Advising Student Accepts Schedule Review -> Transitions to Ready to Process (Reqs 80, 81)
exports.acceptAdvisingSchedule = async (req, res, next) => {
  try {
    const SlotChangeRequest = require('../models/SlotChangeRequest');
    const student = await Student.findOne({ studentId: req.params.studentId });
    if (!student) return errorResponse(res, 'Student not found', 404);

    const isOwner = req.user.id && req.user.id.toString() === student.user.toString();
    if (!isOwner) return errorResponse(res, 'Forbidden', 403);

    const pendingCount = await SlotChangeRequest.countDocuments({
      student: student._id,
      status: 'Pending',
    });
    if (pendingCount > 0) {
      return errorResponse(
        res,
        'Cannot accept schedule while you have pending slot-change requests. Please wait for a decision or withdraw your pending request first.',
        400
      );
    }

    const schedule = await ProcessedSchedule.findOne(regularScheduleFilter(student._id)).sort({ updatedAt: -1 });
    if (!schedule || schedule.scheduleStatus !== 'Ready for Student Review') {
      return errorResponse(res, 'Schedule is not currently awaiting student review', 400);
    }
    // Reqs. 16, 17: after the advising deadline the unprocessed schedule is hidden and can no longer be accepted.
    if (await isTermPastAdvisingDeadline(schedule.term)) {
      return errorResponse(res, 'The advising deadline has passed. This schedule can no longer be accepted.', 400);
    }

    schedule.scheduleStatus = 'Ready to Process';
    await schedule.save();

    setWorkflowStatus(student, 'Ready to Process');
    student.blockingStep = 'Ready for advisor/coordinator processing';
    await student.save();

    return successResponse(
      res,
      { schedule, workflowStatus: student.workflowStatus },
      'Schedule accepted and marked Ready to Process'
    );
  } catch (e) {
    next(e);
  }
};

// Req. 121 — advising deadline reminders (mail + notification)
// Reminds the assigned advisor / coordinators before the advising deadline for
// assigned schedules that remain open. The scheduler calls the service directly;
// these routes expose manual re-runs for coordinators / administrators.
exports.evaluateAdvisingReminders = async (req, res, next) => {
  try {
    const body = req.body || {};
    const dryRun = body.dryRun === true || body.dryRun === 'true';
    const now = new Date();

    let summary;
    if (body.termId || body.term) {
      const resolved = await advisingReminderService.resolveTerm({
        termId: body.termId,
        termName: body.term,
      });
      if (resolved.badRequest) return errorResponse(res, resolved.badRequest, 400);
      if (!resolved.term) {
        return errorResponse(res, 'Academic term not found. Create it first or pass a valid term/termId.', 404);
      }
      summary = await advisingReminderService.evaluateTerm({
        term: resolved.term,
        dryRun,
        now,
      });
    } else {
      summary = await advisingReminderService.runDueReminders({ now, dryRun });
    }

    return successResponse(
      res,
      summary,
      dryRun ? 'Advising deadline reminder evaluation dry-run completed' : 'Advising deadline reminders evaluated'
    );
  } catch (e) {
    next(e);
  }
};