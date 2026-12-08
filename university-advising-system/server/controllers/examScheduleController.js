// Requirements: 166–183 — exam schedules: build, publish, vote, decide

const { successResponse, errorResponse } = require('../utils/response');
const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const User = require('../models/User');
const ExamSchedule = require('../models/ExamSchedule');
const ExamVote = require('../models/ExamVote');
const ExamScheduleLog = require('../models/ExamScheduleLog');
const templates = require('../services/notificationTemplates');
const rules = require('../services/examScheduleRules');
const examVoting = require('../services/examVotingService');
const { EXAM_TYPES, MIDTERM_SLOTS, FINAL_SLOTS, primaryKind, hasExam } = require('../constants/examSlots');

const norm = (code) => String(code || '').replace(/\s+/g, '').toUpperCase();
const typeName = (type) => (type === 'FINAL' ? 'Finals' : 'Midterms');
const isStaff = (role) => role === 'COORDINATOR' || role === 'ADMINISTRATOR';

// ── Terms, courses and registrations ─────────────────────────────────────────

/** The active term, by the same rule as GET /terms/active. */
async function findActiveTerm() {
  const terms = await AcademicTerm.find();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let active = terms.find((t) => {
    if (!t.termStart || !t.termEnd) return false;
    const start = new Date(t.termStart);
    start.setHours(0, 0, 0, 0);
    const end = new Date(t.termEnd);
    end.setHours(23, 59, 59, 999);
    return today >= start && today <= end;
  });
  if (!active) active = terms.find((t) => String(t.status).toUpperCase() === 'ACTIVE');
  return active || terms[0] || null;
}

/**
 * Req. 167 — the courses a schedule can hold: the published offerings of its term, without HUMA courses and without the
 * courses that have no exam of this type (constants/examSlots.js).
 */
async function termCourses({ term: termId, type, termName }) {
  // One query (a join) instead of an offerings query and a populate: the database is a round trip away.
  const rows = await CourseOffering.aggregate([
    { $match: { term: termId, publicationStatus: 'published' } },
    { $lookup: { from: 'courses', localField: 'course', foreignField: '_id', as: 'course' } },
    { $unwind: '$course' },
    // HUMA courses have no midterm or final, so they are never scheduled.
    { $match: { 'course.courseType': { $ne: 'huma' } } },
    {
      $project: {
        _id: 0,
        courseCode: '$course.courseCode',
        courseName: '$course.courseName',
        courseType: '$course.courseType',
        semesters: '$course.recommendedSemester',
        major: '$course.major',
        groups: '$eligibleGroups',
      },
    },
  ]);
  return rows
    .filter((row) => row.courseCode && hasExam(row.courseCode, type, termName))
    .map((row) => ({
      courseCode: row.courseCode,
      courseName: row.courseName || '',
      courseType: row.courseType || '',
      semesters: row.semesters || [],
      major: row.major || 'BOTH',
      // A course open to more than one semester cannot be asked to swap (rules.groupSemesters).
      groupSemesters: rules.groupSemesters(row.groups),
    }))
    .sort((a, b) => a.courseCode.localeCompare(b.courseCode, undefined, { numeric: true }));
}

/** Everything a schedule's pages need from other collections, fetched together: courses, registrations, term dates. */
async function loadContext(schedule) {
  const [courses, processed, term] = await Promise.all([
    termCourses(schedule),
    ProcessedSchedule.find({ term: schedule.termName, scheduleStatus: 'Processed' }).select('student slots.courseCode').lean(),
    AcademicTerm.findById(schedule.term).select('examDates termStart termEnd').lean(),
  ]);
  return { courses, processed, term };
}

/** Course code (as the term lists it) -> Set of the students registered in it, from the processed schedules. */
async function registeredByCourse(termName, courses) {
  const schedules = await ProcessedSchedule.find({ term: termName, scheduleStatus: 'Processed' })
    .select('student slots.courseCode')
    .lean();
  return registeredFrom(schedules, courses);
}

function registeredFrom(schedules, courses) {
  const byNorm = new Map(courses.map((c) => [norm(c.courseCode), c.courseCode]));
  const map = new Map(courses.map((c) => [c.courseCode, new Set()]));
  schedules.forEach((schedule) => {
    new Set((schedule.slots || []).map((s) => norm(s.courseCode))).forEach((n) => {
      const code = byNorm.get(n);
      if (code) map.get(code).add(String(schedule.student));
    });
  });
  return map;
}

/** The course codes one student is registered in this term. */
async function studentCourseCodes(studentId, termName, courses) {
  const schedule = await ProcessedSchedule.findOne({ student: studentId, term: termName, scheduleStatus: 'Processed' })
    .select('slots.courseCode')
    .lean();
  const own = new Set((schedule?.slots || []).map((s) => norm(s.courseCode)));
  return courses.filter((c) => own.has(norm(c.courseCode))).map((c) => c.courseCode);
}

// The courses open to more than one semester: their exams are not up for a vote.
const sharedCodes = (courses) => new Set(courses.filter((c) => c.groupSemesters.length > 1).map((c) => c.courseCode));

/** Req. 178 — the swaps a student of `mine` courses may ask for, judged on the published draft. */
async function studentSwaps(schedule, courses, mine) {
  const registered = await registeredByCourse(schedule.termName, courses);
  const fixed = sharedCodes(courses);
  return rules.allowedSwaps({
    type: schedule.type,
    placements: draftVersion(schedule).placements,
    codes: mine.filter((code) => !fixed.has(code)),
    conflictPairs: rules.findConflictPairs(courses, registered),
  });
}

// ── Terms' exam dates ─────────────────────────────────────────────────────────

const DEADLINE_KEYS = {
  MIDTERM: { DRAFT: 'midtermDraft', FINAL: 'midtermFinal' },
  FINAL: { DRAFT: 'finalsDraft', FINAL: 'finalsFinal' },
};

/** Req. 166 — the date by which a version must be published, or null when the term sets none. */
async function deadlineFor(schedule, label) {
  const term = await AcademicTerm.findById(schedule.term).select('examDates').lean();
  const value = term?.examDates?.[DEADLINE_KEYS[schedule.type][label]];
  return value ? new Date(value) : null;
}

// ── Output shapes ─────────────────────────────────────────────────────────────

const draftVersion = (schedule) => schedule.versions.find((v) => v.label === 'DRAFT') || null;
const finalVersion = (schedule) => schedule.versions.find((v) => v.label === 'FINAL') || null;
const latestVersion = (schedule) => finalVersion(schedule) || draftVersion(schedule);

function stateOf(schedule) {
  if (finalVersion(schedule)) return 'FINAL_PUBLISHED';
  if (draftVersion(schedule)) return 'DRAFT_PUBLISHED';
  return 'WORKING';
}

async function summarize(schedule, ctx) {
  const term = ctx ? ctx.term : await AcademicTerm.findById(schedule.term).select('examDates').lean();
  const keys = DEADLINE_KEYS[schedule.type];
  return {
    _id: schedule._id,
    term: schedule.term,
    termName: schedule.termName,
    type: schedule.type,
    startDate: schedule.startDate,
    endDate: schedule.endDate,
    state: stateOf(schedule),
    voting: schedule.voting?.status || 'NOT_STARTED',
    // The deadline of an open or used vote. The time left comes from the server, so a wrong computer clock cannot move it.
    votingClosesAt: schedule.voting?.closesAt || null,
    votingMsLeft: schedule.voting?.status === 'OPEN' && schedule.voting.closesAt
      ? Math.max(0, schedule.voting.closesAt.getTime() - Date.now())
      : null,
    placedCourses: new Set(schedule.placements.filter((p) => p.kind === primaryKind(schedule.type)).map((p) => p.courseCode)).size,
    versions: schedule.versions.map((v) => ({ label: v.label, version: v.version, publishedAt: v.publishedAt })),
    deadlines: {
      draft: term?.examDates?.[keys.DRAFT] || null,
      final: term?.examDates?.[keys.FINAL] || null,
    },
  };
}

/** What the Coordinator sees, and the Administrator read only: the working copy with its checks. */
async function staffView(schedule, knownContext) {
  const ctx = knownContext || await loadContext(schedule);
  const { courses } = ctx;
  const registered = registeredFrom(ctx.processed, courses);
  const checks = rules.runChecks({ type: schedule.type, courses, placements: schedule.placements, registeredByCourse: registered });
  const placedCodes = new Set(schedule.placements.map((p) => p.courseCode));
  const draft = draftVersion(schedule);
  return {
    ...(await summarize(schedule, ctx)),
    locked: Boolean(finalVersion(schedule)),
    // The limits of the exam period, for the dialog that changes it.
    termStart: ctx.term?.termStart || null,
    termEnd: ctx.term?.termEnd || null,
    minimumDays: rules.minimumExamDays(courses),
    placements: schedule.placements,
    courses: courses.map((c) => ({
      ...c,
      placed: placedCodes.has(c.courseCode),
      registered: registered.get(c.courseCode)?.size || 0,
    })),
    checks,
    // The course pairs that cannot share a day, so the page can show which days would clash.
    conflictPairs: rules.findConflictPairs(courses, registered),
    draftPlacements: draft ? draft.placements : [],
    decisions: schedule.decisions,
  };
}

/** What students and advisors see: only the latest published version. */
function publishedView(schedule, base, placements) {
  const version = latestVersion(schedule);
  return {
    ...base,
    version: { label: version.label, version: version.version, publishedAt: version.publishedAt },
    placements,
    // The decisions are shown as the outcome of the vote once the final version is out.
    decisions: finalVersion(schedule) ? schedule.decisions.map((d) => ({ courseCode: d.courseCode, decision: d.decision })) : [],
  };
}

// ── History and notifications ────────────────────────────────────────────────

const actors = new Map(); // user id -> name, email and role (they do not change while the server runs)

async function record(req, schedule, entry) {
  try {
    const key = String(req.user.id);
    if (!actors.has(key)) actors.set(key, await User.findById(req.user.id).select('fullName email role').lean());
    const user = actors.get(key);
    await ExamScheduleLog.create({
      schedule: schedule._id,
      termName: schedule.termName,
      examType: schedule.type,
      actor: { userId: req.user.id, fullName: user?.fullName || '', email: user?.email || '', role: user?.role || req.user.role },
      ...entry,
    });
  } catch (err) {
    console.error('[exam schedules] History entry failed:', err.message);
  }
}

// ── Helpers shared by the endpoints ──────────────────────────────────────────

async function loadSchedule(req, res) {
  if (!/^[0-9a-fA-F]{24}$/.test(String(req.params.id))) {
    errorResponse(res, 'Exam schedule not found', 404);
    return null;
  }
  let schedule = await ExamSchedule.findById(req.params.id);
  // A vote past its deadline is closed before anything reads it, so a late vote is refused to the second.
  if (schedule && await examVoting.closeIfDue(schedule)) schedule = await ExamSchedule.findById(req.params.id);
  if (!schedule) {
    errorResponse(res, 'Exam schedule not found', 404);
    return null;
  }
  return schedule;
}

const locked = (res, schedule) => {
  if (!finalVersion(schedule)) return false;
  errorResponse(res, 'The final version is published, so this schedule can no longer change', 409);
  return true;
};

// ── Endpoints ────────────────────────────────────────────────────────────────

/** The slot definitions, so the pages never hard-code the times. */
exports.getSlots = (req, res) => successResponse(res, { midterm: MIDTERM_SLOTS, final: FINAL_SLOTS }, 'Exam slots');

// Reqs. 167, 175, 176, 177 — the schedules: all of them for staff, only the published ones for students and advisors.
exports.list = async (req, res, next) => {
  try {
    const filter = isStaff(req.user.role) ? {} : { 'versions.0': { $exists: true } };
    let schedules = await ExamSchedule.find(filter).sort({ createdAt: -1 });
    const due = schedules.filter((s) => examVoting.needsAttention(s));
    if (due.length) {
      await Promise.all(due.map((s) => examVoting.closeIfDue(s)));
      schedules = await ExamSchedule.find(filter).sort({ createdAt: -1 });
    }
    const list = await Promise.all(schedules.map(summarize));
    return successResponse(res, list, 'Exam schedules fetched');
  } catch (err) { return next(err); }
};

// Req. 167 — the fewest exam days each schedule of the active term needs, so a short period is warned about on creation.
exports.minimumDays = async (req, res, next) => {
  try {
    const term = await findActiveTerm();
    if (!term) return errorResponse(res, 'There is no active academic term', 404);
    const entries = await Promise.all(EXAM_TYPES.map(async (type) => [
      type, rules.minimumExamDays(await termCourses({ term: term._id, type, termName: term.name })),
    ]));
    return successResponse(res, Object.fromEntries(entries), 'Minimum exam days fetched');
  } catch (err) { return next(err); }
};

// Req. 167 — create the Midterms or Finals schedule of the active term.
exports.create = async (req, res, next) => {
  try {
    const { type, startDate, endDate } = req.body || {};
    if (!EXAM_TYPES.includes(type)) return errorResponse(res, 'Choose Midterms or Finals', 400);
    const term = await findActiveTerm();
    if (!term) return errorResponse(res, 'There is no active academic term', 404);
    const periodError = rules.validateSchedulePeriod({ startDate, endDate, termStart: term.termStart, termEnd: term.termEnd });
    if (periodError) return errorResponse(res, periodError, 400);
    if (await ExamSchedule.exists({ term: term._id, type })) {
      return errorResponse(res, `${term.name} already has a ${typeName(type)} exam schedule`, 409);
    }
    const schedule = await ExamSchedule.create({
      term: term._id, termName: term.name, type, startDate, endDate, createdBy: req.user.id,
    });
    await record(req, schedule, { action: 'CREATED', note: `${typeName(type)} schedule of ${term.name}, ${startDate} to ${endDate}` });
    return successResponse(res, await staffView(schedule), 'Exam schedule created', 201);
  } catch (err) {
    if (err.code === 11000) return errorResponse(res, 'This term already has that exam schedule', 409);
    return next(err);
  }
};

// Req. 167 — change the first and last exam date, until the final version and never while voting is on.
exports.updatePeriod = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule || locked(res, schedule)) return undefined;
    if (schedule.voting.status === 'OPEN') return errorResponse(res, 'The exam period cannot change while voting is open', 409);
    const { startDate, endDate } = req.body || {};
    const ctx = await loadContext(schedule);
    const periodError = rules.validateSchedulePeriod({ startDate, endDate, termStart: ctx.term?.termStart, termEnd: ctx.term?.termEnd });
    if (periodError) return errorResponse(res, periodError, 400);
    // The published draft counts too: students and advisors still see its exams.
    const outside = rules.findOutsidePeriod([...schedule.placements, ...(draftVersion(schedule)?.placements || [])], startDate, endDate);
    if (outside.length) {
      return errorResponse(res, `${outside.join(', ')} ${outside.length === 1 ? 'has an exam' : 'have exams'} on days outside this period`, 409);
    }
    if (startDate === schedule.startDate && endDate === schedule.endDate) return successResponse(res, await staffView(schedule, ctx), 'Nothing changed');
    const note = `${schedule.startDate} to ${schedule.endDate} changed to ${startDate} to ${endDate}`;
    schedule.startDate = startDate;
    schedule.endDate = endDate;
    await schedule.save();
    await record(req, schedule, { action: 'PERIOD_CHANGED', note });
    return successResponse(res, await staffView(schedule, ctx), 'Exam period changed');
  } catch (err) { return next(err); }
};

// Reqs. 175, 176, 177 — one schedule, as the viewer's role is allowed to see it.
exports.getOne = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule) return undefined;
    if (isStaff(req.user.role)) return successResponse(res, await staffView(schedule), 'Exam schedule fetched');

    const version = latestVersion(schedule);
    if (!version) return errorResponse(res, 'This exam schedule is not published yet', 404);
    const base = await summarize(schedule);
    // Once voting has closed, students see no schedule until the final version: the draft is out of date by then.
    if (req.user.role === 'STUDENT' && schedule.voting.status === 'CLOSED' && !finalVersion(schedule)) {
      return successResponse(res, {
        ...publishedView(schedule, base, []),
        awaitingFinal: true, allowedSwaps: [], courses: [], mySwaps: [],
      }, 'The final version is not published yet');
    }
    const courses = await termCourses(schedule);
    const mainKind = primaryKind(schedule.type);

    if (req.user.role === 'ADVISOR') {
      let placements = version.placements;
      let student = null;
      if (req.query.studentId) {
        const advisor = await Advisor.findOne({ user: req.user.id }).select('_id').lean();
        student = await Student.findOne({ studentId: String(req.query.studentId) }).populate('user', 'fullName').lean();
        if (!student) return errorResponse(res, 'Student not found', 404);
        if (!advisor || String(student.advisor) !== String(advisor._id)) {
          return errorResponse(res, 'This student is not one of your advising students', 403);
        }
        const codes = new Set(await studentCourseCodes(student._id, schedule.termName, courses));
        placements = placements.filter((p) => codes.has(p.courseCode));
      }
      return successResponse(res, {
        ...publishedView(schedule, base, placements),
        // For the Semester and Course type filters of the advisor's page.
        courses: courses.map(({ courseCode, courseType, semesters }) => ({ courseCode, courseType, semesters })),
        student: student ? { studentId: student.studentId, name: student.user?.fullName || '' } : null,
      }, 'Exam schedule fetched');
    }

    // A student sees the exams of their own registered courses only, the swaps they may ask for and their own vote.
    const student = await Student.findOne({ user: req.user.id }).select('_id').lean();
    if (!student) return errorResponse(res, 'Student profile not found', 403);
    const mine = await studentCourseCodes(student._id, schedule.termName, courses);
    const mineSet = new Set(mine);
    const placements = version.placements.filter((p) => mineSet.has(p.courseCode));
    const allowed = schedule.voting.status === 'OPEN' ? await studentSwaps(schedule, courses, mine) : [];
    const vote = await ExamVote.findOne({ schedule: schedule._id, student: student._id }).lean();
    return successResponse(res, {
      ...publishedView(schedule, base, placements),
      allowedSwaps: allowed,
      courses: courses.filter((c) => mineSet.has(c.courseCode)).map(({ courseCode, semesters }) => ({ courseCode, semesters })),
      mySwaps: vote?.swaps || [],
    }, 'Exam schedule fetched');
  } catch (err) { return next(err); }
};

/** Why these courses cannot be where `placements` puts them (one exam a day), or null. */
function dayClash(ctx, placements, codes) {
  const pairs = rules.findConflictPairs(ctx.courses, registeredFrom(ctx.processed, ctx.courses));
  const clashes = rules.findClashes(placements, pairs);
  for (const code of codes) {
    const clash = clashes.find((c) => c.courses.includes(code));
    if (clash) return rules.describeClash(clash, code);
  }
  return null;
}

// Reqs. 168, 169, 171 — place or move one course's exam.
exports.place = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule || locked(res, schedule)) return undefined;
    const { courseCode, date, slot } = req.body || {};
    const ctx = await loadContext(schedule);
    const course = ctx.courses.find((c) => c.courseCode === courseCode);
    if (!course) return errorResponse(res, 'That course is not offered in this term', 400);
    const problem = rules.validatePlacementInput({ type: schedule.type, startDate: schedule.startDate, endDate: schedule.endDate, date, slot });
    if (problem) return errorResponse(res, problem, 400);

    const before = rules.mainPlacement(schedule.type, schedule.placements, courseCode);
    const placements = rules.applyPlacement(schedule.placements, { type: schedule.type, courseCode, courseName: course.courseName, date, slot });
    const clash = dayClash(ctx, placements, [courseCode]);
    if (clash) return errorResponse(res, clash, 409);
    schedule.placements = placements;
    await schedule.save();
    const [, view] = await Promise.all([
      record(req, schedule, {
        action: before ? 'MOVED' : 'PLACED',
        courseCode,
        before: before ? { date: before.date, slot: before.slot } : null,
        after: { date, slot },
      }),
      staffView(schedule, ctx),
    ]);
    return successResponse(res, view, before ? 'Exam moved' : 'Exam placed');
  } catch (err) { return next(err); }
};

// Req. 170 — fill a suggested place for every course that has none. What is already placed stays where it is.
exports.suggest = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule || locked(res, schedule)) return undefined;
    const ctx = await loadContext(schedule);
    const suggested = rules.suggestPlacements({
      type: schedule.type,
      startDate: schedule.startDate,
      endDate: schedule.endDate,
      courses: ctx.courses,
      placements: schedule.placements,
      conflictPairs: rules.findConflictPairs(ctx.courses, registeredFrom(ctx.processed, ctx.courses)),
    });
    if (!suggested.length) return successResponse(res, await staffView(schedule, ctx), 'There was nothing to add');
    let placements = schedule.placements;
    suggested.forEach(({ courseCode, courseName, date, slot }) => {
      placements = rules.applyPlacement(placements, { type: schedule.type, courseCode, courseName, date, slot });
    });
    schedule.placements = placements;
    await schedule.save();
    await Promise.all(suggested.map(({ courseCode, date, slot }) => record(req, schedule, { action: 'PLACED', courseCode, after: { date, slot }, note: 'Suggested' })));
    return successResponse(res, await staffView(schedule, ctx), `${suggested.length} exams added`);
  } catch (err) { return next(err); }
};

// Req. 171 — two courses exchange their dates and slots.
exports.swap = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule || locked(res, schedule)) return undefined;
    const { courseA, courseB } = req.body || {};
    const first = rules.mainPlacement(schedule.type, schedule.placements, courseA);
    const second = rules.mainPlacement(schedule.type, schedule.placements, courseB);
    const result = rules.swapPlacements(schedule.type, schedule.placements, courseA, courseB);
    if (result.error) return errorResponse(res, result.error, 400);
    const ctx = await loadContext(schedule);
    const clash = dayClash(ctx, result.placements, [courseA, courseB]);
    if (clash) return errorResponse(res, clash, 409);
    schedule.placements = result.placements;
    await schedule.save();
    const [, , view] = await Promise.all([
      record(req, schedule, { action: 'SWAPPED', courseCode: courseA, before: { date: first.date, slot: first.slot }, after: { date: second.date, slot: second.slot }, note: `Swapped with ${courseB}` }),
      record(req, schedule, { action: 'SWAPPED', courseCode: courseB, before: { date: second.date, slot: second.slot }, after: { date: first.date, slot: first.slot }, note: `Swapped with ${courseA}` }),
      staffView(schedule, ctx),
    ]);
    return successResponse(res, view, 'Exams swapped');
  } catch (err) { return next(err); }
};

// Req. 171 — clear a course's exam.
exports.clear = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule || locked(res, schedule)) return undefined;
    const { courseCode } = req.params;
    const before = rules.mainPlacement(schedule.type, schedule.placements, courseCode);
    if (!before) return errorResponse(res, 'That course has no exam placed', 404);
    schedule.placements = rules.clearPlacement(schedule.placements, courseCode);
    const [, ctx] = await Promise.all([schedule.save(), loadContext(schedule)]);
    const [, view] = await Promise.all([
      record(req, schedule, { action: 'CLEARED', courseCode, before: { date: before.date, slot: before.slot } }),
      staffView(schedule, ctx),
    ]);
    return successResponse(res, view, 'Exam cleared');
  } catch (err) { return next(err); }
};

/** Why voting cannot start with this duration, or null. */
async function votingProblem(schedule, durationMinutes, now) {
  const finalDeadline = await deadlineFor(schedule, 'FINAL');
  return rules.validateVotingDuration({ durationMinutes, now, finalDeadline });
}

/** Marks voting open until the duration is over (the caller saves the schedule). */
function startVoting(schedule, durationMinutes, now) {
  schedule.voting = { status: 'OPEN', openedAt: now, closesAt: new Date(now.getTime() + durationMinutes * 60 * 1000), closedAt: null };
}

/** Records that voting started and tells everyone. */
async function announceVoting(req, schedule, durationMinutes) {
  await record(req, schedule, { action: 'VOTING_OPENED', note: `For ${durationMinutes} minutes` });
  await examVoting.broadcast(templates.examVotingOpened({ examType: schedule.type, term: schedule.termName, closesAt: schedule.voting.closesAt }));
}

// Req. 173 — publish the draft version for students and advisors to view. With `durationMinutes` voting starts in
// the same step: everything is checked first and one save does both, so it is never left half done.
exports.publishDraft = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule) return undefined;
    if (draftVersion(schedule)) return errorResponse(res, 'The draft version is already published', 409);
    const deadline = await deadlineFor(schedule, 'DRAFT');
    if (deadline && new Date() > deadline) return errorResponse(res, 'The draft submission date for this exam schedule has passed', 409);
    const view = await staffView(schedule);
    if (!view.checks.ok) return errorResponse(res, `The schedule cannot be published yet: ${rules.describeChecks(view.checks)}`, 409, view.checks);
    const now = new Date();
    const durationMinutes = req.body?.durationMinutes;
    const withVoting = durationMinutes !== undefined;
    if (withVoting) {
      const problem = await votingProblem(schedule, durationMinutes, now);
      if (problem) return errorResponse(res, problem, 400);
    }
    schedule.versions.push({
      label: 'DRAFT', version: 1, publishedAt: new Date(), publishedBy: req.user.id,
      placements: schedule.placements.map((p) => ({ ...p.toObject() })),
    });
    if (withVoting) startVoting(schedule, durationMinutes, now);
    await schedule.save();
    await record(req, schedule, { action: 'DRAFT_PUBLISHED', version: 1 });
    if (withVoting) await announceVoting(req, schedule, durationMinutes);
    return successResponse(res, await staffView(schedule), withVoting ? 'Draft version published and voting is on' : 'Draft version published');
  } catch (err) { return next(err); }
};

// Req. 173 — turn voting on, once, on a published draft version, for 2 minutes to 48 hours.
exports.openVoting = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule || locked(res, schedule)) return undefined;
    if (!draftVersion(schedule)) return errorResponse(res, 'Publish the draft version before turning voting on', 409);
    if (schedule.voting.status !== 'NOT_STARTED') return errorResponse(res, 'Voting has already been used for this schedule', 409);
    const now = new Date();
    const durationMinutes = req.body?.durationMinutes;
    const problem = await votingProblem(schedule, durationMinutes, now);
    if (problem) return errorResponse(res, problem, 400);
    startVoting(schedule, durationMinutes, now);
    await schedule.save();
    await announceVoting(req, schedule, durationMinutes);
    return successResponse(res, await staffView(schedule), 'Voting is on');
  } catch (err) { return next(err); }
};

// Req. 178 — a student's vote: the pairs of their exams they want exchanged.
exports.vote = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule) return undefined;
    if (schedule.voting.status !== 'OPEN') return errorResponse(res, 'Voting is not open for this schedule', 409);
    const student = await Student.findOne({ user: req.user.id }).select('_id').lean();
    if (!student) return errorResponse(res, 'Student profile not found', 403);
    const input = req.body?.swaps;
    if (!Array.isArray(input)) return errorResponse(res, 'Send the swaps you want', 400);
    if (!input.length) {
      await ExamVote.deleteOne({ schedule: schedule._id, student: student._id });
      return successResponse(res, { swaps: [] }, 'Vote withdrawn');
    }
    const courses = await termCourses(schedule);
    const mine = await studentCourseCodes(student._id, schedule.termName, courses);
    const chosen = [...new Set(input.flatMap((swap) => [swap?.courseA, swap?.courseB]).filter((code) => typeof code === 'string'))];
    const shared = chosen.filter((code) => sharedCodes(courses).has(code));
    if (shared.length) return errorResponse(res, `${shared.join(', ')} is shared between semesters, so it cannot be swapped`, 400);
    const bad = chosen.filter((code) => !mine.includes(code));
    if (bad.length) return errorResponse(res, `You can only vote on your own registered courses of this schedule (${bad.join(', ')})`, 400);
    const result = rules.readSwaps(input, await studentSwaps(schedule, courses, mine));
    if (result.error) return errorResponse(res, result.error, 400);
    await ExamVote.findOneAndUpdate(
      { schedule: schedule._id, student: student._id },
      { $set: { swaps: result.swaps } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return successResponse(res, { swaps: result.swaps }, 'Vote saved');
  } catch (err) { return next(err); }
};

// Req. 178 — withdraw the vote while voting is on.
exports.withdrawVote = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule) return undefined;
    if (schedule.voting.status !== 'OPEN') return errorResponse(res, 'Voting is not open for this schedule', 409);
    const student = await Student.findOne({ user: req.user.id }).select('_id').lean();
    if (!student) return errorResponse(res, 'Student profile not found', 403);
    await ExamVote.deleteOne({ schedule: schedule._id, student: student._id });
    return successResponse(res, { swaps: [] }, 'Vote withdrawn');
  } catch (err) { return next(err); }
};

// Req. 181 — the voting results: the requested swaps with their counts (individual votes are never shown).
exports.results = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule) return undefined;
    const courses = await termCourses(schedule);
    const registered = await registeredByCourse(schedule.termName, courses);
    const votes = (await ExamVote.find({ schedule: schedule._id }).lean()).filter((v) => v.swaps?.length);
    const draft = draftVersion(schedule);
    const fixed = sharedCodes(courses);
    const byCourse = new Map(courses.map((c) => [c.courseCode, c]));
    const rows = rules.buildSwapResults({
      type: schedule.type,
      placements: schedule.placements,
      draftPlacements: draft ? draft.placements : [],
      // A course that is no longer open to a vote takes its pairs out of the results.
      swaps: votes.flatMap((v) => v.swaps)
        .filter((swap) => [swap.courseA, swap.courseB].every((code) => byCourse.has(code) && !fixed.has(code))),
      registeredByCourse: registered,
      conflictPairs: rules.findConflictPairs(courses, registered),
    }).map((row) => ({
      ...row,
      semesters: rules.groupSemesters([row.courseA, row.courseB].flatMap((exam) => byCourse.get(exam.courseCode).groupSemesters.map((semester) => ({ semester })))),
    }));
    const everyone = new Set();
    registered.forEach((set) => set.forEach((id) => everyone.add(id)));
    return successResponse(res, {
      voting: schedule.voting.status,
      registeredStudents: everyone.size,
      voters: votes.length,
      rows,
    }, 'Voting results fetched');
  } catch (err) { return next(err); }
};

// Req. 182 — keep or change a course that received move requests, after voting closes.
exports.decide = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule || locked(res, schedule)) return undefined;
    if (schedule.voting.status !== 'CLOSED') return errorResponse(res, 'Decisions can be made only after voting closes', 409);
    const { courseCode } = req.params;
    const { decision, note } = req.body || {};
    if (!['KEPT', 'CHANGED'].includes(decision)) return errorResponse(res, 'Choose Keep or Change', 400);
    const requested = await ExamVote.exists({ schedule: schedule._id, $or: [{ 'swaps.courseA': courseCode }, { 'swaps.courseB': courseCode }] });
    if (!requested) return errorResponse(res, 'This course received no swap requests', 400);
    const draft = draftVersion(schedule);
    const moved = rules.placeKey(schedule.type, schedule.placements, courseCode) !== rules.placeKey(schedule.type, draft.placements, courseCode);
    if (decision === 'CHANGED' && !moved) return errorResponse(res, 'Move this exam or swap it with another course first, then record the change', 409);
    if (decision === 'KEPT' && moved) return errorResponse(res, 'This exam was moved, so it cannot be recorded as kept', 409);
    schedule.decisions = [
      ...schedule.decisions.filter((d) => d.courseCode !== courseCode),
      { courseCode, decision, note: String(note || '').trim().slice(0, 500), decidedBy: req.user.id, decidedAt: new Date() },
    ];
    await schedule.save();
    await record(req, schedule, { action: 'DECISION', courseCode, note: `${decision === 'KEPT' ? 'Kept' : 'Changed'}${note ? `: ${String(note).trim().slice(0, 200)}` : ''}` });
    return successResponse(res, await staffView(schedule), 'Decision recorded');
  } catch (err) { return next(err); }
};

// Req. 182 — publish the final version once voting has closed (or was never turned on).
exports.publishFinal = async (req, res, next) => {
  try {
    const schedule = await loadSchedule(req, res);
    if (!schedule) return undefined;
    if (finalVersion(schedule)) return errorResponse(res, 'The final version is already published', 409);
    if (!draftVersion(schedule)) return errorResponse(res, 'Publish the draft version first', 409);
    if (schedule.voting.status === 'OPEN') return errorResponse(res, 'Wait until voting closes before publishing the final version', 409);
    const deadline = await deadlineFor(schedule, 'FINAL');
    if (deadline && new Date() > deadline) return errorResponse(res, 'The final submission date for this exam schedule has passed', 409);
    const view = await staffView(schedule);
    if (!view.checks.ok) return errorResponse(res, `The schedule cannot be published yet: ${rules.describeChecks(view.checks)}`, 409, view.checks);

    // A course with swap requests and no recorded decision is kept, or changed when it was moved.
    const votes = await ExamVote.find({ schedule: schedule._id }).lean();
    const requested = new Set(votes.flatMap((v) => (v.swaps || []).flatMap((swap) => [swap.courseA, swap.courseB])));
    const draft = draftVersion(schedule);
    requested.forEach((code) => {
      if (schedule.decisions.some((d) => d.courseCode === code)) return;
      const moved = rules.placeKey(schedule.type, schedule.placements, code) !== rules.placeKey(schedule.type, draft.placements, code);
      schedule.decisions.push({ courseCode: code, decision: moved ? 'CHANGED' : 'KEPT', note: '', decidedBy: req.user.id, decidedAt: new Date() });
    });
    schedule.versions.push({
      label: 'FINAL', version: 2, publishedAt: new Date(), publishedBy: req.user.id,
      placements: schedule.placements.map((p) => ({ ...p.toObject() })),
    });
    await schedule.save();
    await record(req, schedule, { action: 'FINAL_PUBLISHED', version: 2 });
    await examVoting.broadcast(templates.examFinalPublished({ examType: schedule.type, term: schedule.termName }));
    return successResponse(res, await staffView(schedule), 'Final version published');
  } catch (err) { return next(err); }
};

// Exam schedule history (not a numbered requirement) — the recorded history, with filters and a search.
exports.history = async (req, res, next) => {
  try {
    const { schedule, action, from, to, q } = req.query;
    const filter = {};
    if (schedule && /^[0-9a-fA-F]{24}$/.test(String(schedule))) filter.schedule = schedule;
    if (action && ExamScheduleLog.ACTIONS.includes(String(action))) filter.action = action;
    if (from || to) {
      filter.createdAt = {};
      if (from && !Number.isNaN(new Date(from).getTime())) filter.createdAt.$gte = new Date(from);
      if (to && !Number.isNaN(new Date(to).getTime())) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
      if (!Object.keys(filter.createdAt).length) delete filter.createdAt;
    }
    if (q && String(q).trim()) {
      const pattern = new RegExp(String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ courseCode: pattern }, { 'actor.fullName': pattern }, { 'actor.email': pattern }];
    }
    const entries = await ExamScheduleLog.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    return successResponse(res, entries, 'Exam schedule history fetched');
  } catch (err) { return next(err); }
};

exports.helpers = { findActiveTerm, termCourses, registeredByCourse, norm };
