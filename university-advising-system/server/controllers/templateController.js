const ScheduleTemplate = require('../models/ScheduleTemplate');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const Student = require('../models/Student');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// Students are linked to a template implicitly (assignGroup copies its slots into their
// ProcessedSchedule): same term + group, and the student's major/semester match.
async function countAssignedStudents(tpl) {
  const studentIds = await ProcessedSchedule.find({
    term: tpl.term,
    studyGroup: String(tpl.studyGroup),
  }).distinct('student');
  if (!studentIds.length) return 0;
  return Student.countDocuments({
    _id: { $in: studentIds },
    major: tpl.major,
    currentSemester: tpl.semester,
  });
}

// Same counts for a whole list in two queries instead of two per template.
async function countAssignedFor(templates) {
  const schedules = await ProcessedSchedule.find({ term: { $in: [...new Set(templates.map((t) => t.term))] } })
    .select('student term studyGroup').lean();
  const students = await Student.find({ _id: { $in: schedules.map((s) => s.student) } })
    .select('major currentSemester').lean();
  const byId = new Map(students.map((s) => [String(s._id), s]));
  return templates.map((t) =>
    schedules.filter((s) => {
      const st = byId.get(String(s.student));
      return s.term === t.term && s.studyGroup === String(t.studyGroup)
        && st && st.major === t.major && st.currentSemester === t.semester;
    }).length
  );
}

const lockedMessage = (n, action) =>
  `${n} student${n === 1 ? ' is' : 's are'} assigned to this template, so it cannot be ${action}.`;

function detectConflict(slots = []) {
  for (let i = 0; i < slots.length; i++)
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i], b = slots[j];
      if (a.day !== b.day) continue;
      if (overlaps(a.startTime, a.endTime, b.startTime, b.endTime))
        return `Timetable clash between ${a.courseCode} and ${b.courseCode} on ${a.day}`;
    }
  return null;
}
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const overlaps = (s1, e1, s2, e2) => toMin(s1) < toMin(e2) && toMin(s2) < toMin(e1);

// Req. 28 — Create standard schedule template
// Req. 28 — Coordinator creates a standard schedule template redoing it on correct branch 
exports.create = async (req, res, next) => {
  try {
    const { major, semester, studyGroup, term, slots } = req.body;
    if (!major || !semester || !studyGroup || !term)
      return errorResponse(res, 'Missing required fields', 400);

    const conflict = detectConflict(slots);
    if (conflict) return errorResponse(res, conflict, 400);

    const tpl = await ScheduleTemplate.create({ major, semester, studyGroup, term, slots });
    return successResponse(res, tpl, 'Template created', 201);
  } catch (e) {
    if (e.code === 11000)
      return errorResponse(res, 'Template already exists for this major/semester/group/term', 409);
    next(e);
  }
};

// Req. 29 — Update template
exports.update = async (req, res, next) => {
  try {
    const existing = await ScheduleTemplate.findById(req.params.id);
    if (!existing) return errorResponse(res, 'Template not found', 404);
    const assigned = await countAssignedStudents(existing);
    if (assigned > 0) return errorResponse(res, lockedMessage(assigned, 'updated'), 409);

    const conflict = detectConflict(req.body.slots);
    if (conflict) return errorResponse(res, conflict, 400);

    const tpl = await ScheduleTemplate.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!tpl) return errorResponse(res, 'Template not found', 404);
    return successResponse(res, tpl, 'Template updated');
  } catch (e) { next(e); }
};

// List (used by frontend table)
exports.getAll = async (req, res, next) => {
  try {
    const list = await ScheduleTemplate.find(req.query).sort({ createdAt: -1 });
    const counts = await countAssignedFor(list);
    const withCounts = list.map((t, i) => ({ ...t.toObject(), assignedCount: counts[i] }));
    return successResponse(res, withCounts, 'Fetched templates');
  } catch (e) { next(e); }
};

exports.getById = async (req, res, next) => {
  try {
    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);
    return successResponse(res, { ...tpl.toObject(), assignedCount: await countAssignedStudents(tpl) }, 'Fetched template');
  } catch (e) { next(e); }
};

// ── Assign students to a template ────────────────────────────────────────────
const assignment = require('../services/templateAssignmentService');

const finite = (n) => (Number.isFinite(n) ? n : null);
const toRow = (s) => ({ _id: s._id, studentId: s.studentId, fullName: s.user?.fullName || 'N/A' });
const staffId = (req) => req.user?.id || req.user?._id;

// Assigned + unassigned students, seats left, and the sibling templates a student can be moved to.
exports.getStudents = async (req, res, next) => {
  try {
    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);

    const [assigned, unassigned, left, siblings] = await Promise.all([
      assignment.assignedStudents(tpl),
      assignment.unassignedStudents(tpl),
      assignment.seatsLeft(tpl),
      ScheduleTemplate.find({
        _id: { $ne: tpl._id },
        major: tpl.major,
        semester: tpl.semester,
        term: tpl.term,
      }).sort({ studyGroup: 1 }),
    ]);

    const moveTargets = await Promise.all(
      siblings.map(async (t) => ({
        _id: t._id,
        studyGroup: t.studyGroup,
        seatsLeft: finite(await assignment.seatsLeft(t)),
      }))
    );

    return successResponse(res, {
      template: { _id: tpl._id, major: tpl.major, semester: tpl.semester, studyGroup: tpl.studyGroup, term: tpl.term },
      assignedCount: assigned.length,
      seatsLeft: finite(left),
      capacity: finite(left) === null ? null : assigned.length + left,
      assigned: assigned.map(toRow),
      unassigned: unassigned.map(toRow),
      moveTargets,
    }, 'Fetched template students');
  } catch (e) { next(e); }
};

// Assign the next N unassigned students.
exports.assignStudents = async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body.studentIds) ? req.body.studentIds.map(String) : null;
    const count = ids ? ids.length : Number(req.body.count);
    if (!Number.isInteger(count) || count < 1)
      return errorResponse(res, ids ? 'studentIds must not be empty' : 'count must be a positive whole number', 400);

    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);

    const left = await assignment.seatsLeft(tpl);
    if (count > left) return errorResponse(res, `Only ${left} seat${left === 1 ? '' : 's'} left in this template`, 409);

    const pool = await assignment.unassignedStudents(tpl);
    let chosen;
    if (ids) {
      // Specific students: each must still be unassigned and match this template's major/semester.
      chosen = pool.filter((st) => ids.includes(String(st._id)));
      if (chosen.length !== new Set(ids).size)
        return errorResponse(res, 'Some students are no longer available to assign', 409);
    } else {
      if (count > pool.length) return errorResponse(res, `Only ${pool.length} unassigned student${pool.length === 1 ? '' : 's'} available`, 409);
      chosen = pool.slice(0, count);
    }

    const assigned = await assignment.assignStudents(tpl, chosen, staffId(req));
    if (assigned < chosen.length) return errorResponse(res, 'The template filled up while assigning. Nothing was assigned.', 409);
    return successResponse(res, { assigned }, `Assigned ${assigned} student${assigned === 1 ? '' : 's'}`);
  } catch (e) { next(e); }
};

// Unassign the first N assigned students (same order as the Assigned list: by student ID).
exports.unassignStudents = async (req, res, next) => {
  try {
    const count = Number(req.body.count);
    if (!Number.isInteger(count) || count < 1)
      return errorResponse(res, 'count must be a positive whole number', 400);

    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);

    const assigned = await assignment.assignedStudents(tpl);
    if (count > assigned.length)
      return errorResponse(res, `Only ${assigned.length} student${assigned.length === 1 ? ' is' : 's are'} assigned to this template`, 409);

    // One at a time: each unassign releases that student's seats before the next.
    let removed = 0;
    for (const student of assigned.slice(0, count)) {
      if (await assignment.unassign(student, tpl.term)) removed += 1;
    }
    return successResponse(res, { removed }, `Unassigned ${removed} student${removed === 1 ? '' : 's'}`);
  } catch (e) { next(e); }
};

// Take a student off this template (frees the seat; student returns to the unassigned pool).
exports.removeStudent = async (req, res, next) => {
  try {
    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);

    const student = await Student.findById(req.params.studentId);
    const onTemplate = student && await ProcessedSchedule.exists({
      student: student._id, term: tpl.term, studyGroup: String(tpl.studyGroup),
    });
    if (!onTemplate) return errorResponse(res, 'Student is not assigned to this template', 404);

    await assignment.unassign(student, tpl.term);
    return successResponse(res, null, 'Student removed from template');
  } catch (e) { next(e); }
};

// Move a student to another template of the same major/semester/term.
exports.moveStudent = async (req, res, next) => {
  try {
    const { studentId, toTemplateId } = req.body;
    if (!studentId || !toTemplateId) return errorResponse(res, 'studentId and toTemplateId are required', 400);

    const [from, to, student] = await Promise.all([
      ScheduleTemplate.findById(req.params.id),
      ScheduleTemplate.findById(toTemplateId),
      Student.findById(studentId),
    ]);
    if (!from || !to) return errorResponse(res, 'Template not found', 404);
    if (String(from._id) === String(to._id)) return errorResponse(res, 'Pick a different template', 400);
    if (from.major !== to.major || from.semester !== to.semester || from.term !== to.term)
      return errorResponse(res, 'Target must have the same major, semester and term', 400);

    const onTemplate = student && await ProcessedSchedule.exists({
      student: student._id, term: from.term, studyGroup: String(from.studyGroup),
    });
    if (!onTemplate) return errorResponse(res, 'Student is not assigned to this template', 404);

    const moved = await assignment.move(student, from, to, staffId(req));
    if (!moved) return errorResponse(res, `Group ${to.studyGroup} is full`, 409);
    return successResponse(res, null, `Student moved to Group ${to.studyGroup}`);
  } catch (e) { next(e); }
};

