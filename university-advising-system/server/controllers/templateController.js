// Requirements: 28, 29, 30 — standard schedule templates

const mongoose = require('mongoose');
const CourseSlot = require('../models/CourseSlot');
const ScheduleTemplate = require('../models/ScheduleTemplate');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const Student = require('../models/Student');
const Course = require('../models/Course');
const { successResponse, errorResponse } = require('../utils/response');
const { requiredSlotCounts } = require('../utils/slotRequirements');
const offeringService = require('../services/offeringService');

// Students are linked to a template implicitly (assignGroup copies its slots into their
// ProcessedSchedule): same term + group, and the student's major/semester match.
// The database is remote (~300ms per round trip), so these read schedules and the students'
// major/semester in ONE aggregate instead of a find per collection.
function scheduleGroups(match) {
  return ProcessedSchedule.aggregate([
    { $match: match },
    { $lookup: { from: Student.collection.name, localField: 'student', foreignField: '_id', as: 's' } },
    { $project: {
      term: 1,
      studyGroup: 1,
      major: { $arrayElemAt: ['$s.major', 0] },
      semester: { $arrayElemAt: ['$s.currentSemester', 0] },
    } },
  ]);
}

const countFor = (groups, t) =>
  groups.filter((g) => g.term === t.term && g.studyGroup === String(t.studyGroup)
    && g.major === t.major && g.semester === t.semester).length;

async function countAssignedStudents(tpl) {
  return countFor(await scheduleGroups({ term: tpl.term, studyGroup: String(tpl.studyGroup) }), tpl);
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

// A group schedule follows the semester's courses, so it follows their credit hours: every 2 contact hours of a component is
// one slot (a 4-hour lecture needs 2 lecture slots, a 3-hour one also 2). The template must hold every published course
// offered to its major and semester, each with exactly that many slots of each component (a component the offering has
// fewer slots for than that is held to the slots the offering has). Returns a message, or null when the template is complete.
async function slotCountMessage(slots = [], { major, semester, term } = {}) {
  const have = new Map();
  slots.forEach((slot) => {
    if (!slot || !slot.courseCode || !slot.componentType) return;
    if (!have.has(slot.courseCode)) have.set(slot.courseCode, { lecture: 0, tutorial: 0, lab: 0 });
    have.get(slot.courseCode)[slot.componentType] += 1;
  });

  // The semester's courses: the offerings published for this term, major and semester, with the slots they have.
  const offered = new Map();
  if (major && semester && term) {
    const offerings = await offeringService.listOfferings({ termName: term, major, semester, status: 'published', skipConflicts: true });
    (Array.isArray(offerings) ? offerings : []).forEach((o) => {
      const code = o.course?.courseCode;
      if (!code) return;
      const available = { lecture: 0, tutorial: 0, lab: 0 };
      (o.slots || []).forEach((s) => { const type = s.type || s.componentType; if (available[type] !== undefined) available[type] += 1; });
      offered.set(code, { course: o.course, available });
    });
  }

  const codes = new Set([...have.keys(), ...offered.keys()]);
  const extraCourses = [...have.keys()].filter((code) => !offered.has(code));
  const courseDocs = extraCourses.length ? await Course.find({ courseCode: { $in: extraCourses } }).lean() : [];
  const problems = [];
  [...codes].sort().forEach((code) => {
    const entry = offered.get(code);
    const course = entry ? entry.course : courseDocs.find((c) => c.courseCode === code);
    if (!course) return;
    const needed = requiredSlotCounts(course);
    const counts = have.get(code) || { lecture: 0, tutorial: 0, lab: 0 };
    const parts = [];
    ['lecture', 'tutorial', 'lab'].forEach((type) => {
      const target = entry ? Math.min(needed[type], entry.available[type]) : needed[type];
      if (counts[type] !== target) parts.push(`${type} ${counts[type]} of ${target} slot${target === 1 ? '' : 's'}`);
    });
    if (parts.length) problems.push(`${code}: ${parts.join(', ')}`);
  });
  return problems.length ? `Every course of the semester needs all its slots (every 2 credit hours is one slot). ${problems.join('; ')}.` : null;
}

// Req. 28 — every linked slot must belong to a published offering.
async function unpublishedSlotMessage(slots = []) {
  const ids = slots.map((s) => s && s.slotId).filter((id) => mongoose.isValidObjectId(id));
  if (!ids.length) return null;
  const found = await CourseSlot.find({ _id: { $in: ids } }).populate('offering', 'publicationStatus').lean();
  const bad = found.find((slot) => slot.offering?.publicationStatus !== 'published');
  return bad ? 'A template can only use slots of published course offerings' : null;
}

// Req. 28 — Create standard schedule template
// Req. 28 — Coordinator creates a standard schedule template redoing it on correct branch 
exports.create = async (req, res, next) => {
  try {
    const { major, semester, studyGroup, term, slots } = req.body;
    if (!major || !semester || !studyGroup || !term)
      return errorResponse(res, 'Missing required fields', 400);

    const conflict = detectConflict(slots);
    if (conflict) return errorResponse(res, conflict, 400);

    const unpublished = await unpublishedSlotMessage(slots);
    if (unpublished) return errorResponse(res, unpublished, 400);

    const slotCounts = await slotCountMessage(slots, { major, semester, term });
    if (slotCounts) return errorResponse(res, slotCounts, 400);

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

    const unpublished = await unpublishedSlotMessage(req.body.slots);
    if (unpublished) return errorResponse(res, unpublished, 400);

    if (req.body.slots) {
      const slotCounts = await slotCountMessage(req.body.slots, {
        major: req.body.major || existing.major,
        semester: req.body.semester || existing.semester,
        term: req.body.term || existing.term,
      });
      if (slotCounts) return errorResponse(res, slotCounts, 400);
    }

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
// Req. 28
exports.getAll = async (req, res, next) => {
  try {
    // Templates and the term's schedules load in parallel (one round trip instead of three).
    const [list, groups] = await Promise.all([
      ScheduleTemplate.find(req.query).sort({ createdAt: -1 }).lean(),
      scheduleGroups(req.query.term ? { term: String(req.query.term) } : {}),
    ]);
    const withCounts = list.map((t) => ({ ...t, assignedCount: countFor(groups, t) }));
    return successResponse(res, withCounts, 'Fetched templates');
  } catch (e) { next(e); }
};

// Req. 28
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
// Req. 30
exports.getStudents = async (req, res, next) => {
  try {
    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);

    // Roster and sibling templates in parallel, then every template's seats in one query.
    const [{ assigned, unassigned }, siblings] = await Promise.all([
      assignment.roster(tpl),
      ScheduleTemplate.find({
        _id: { $ne: tpl._id },
        major: tpl.major,
        semester: tpl.semester,
        term: tpl.term,
      }).sort({ studyGroup: 1 }).lean(),
    ]);
    const [left, ...siblingSeats] = await assignment.seatsLeftMany([tpl, ...siblings]);
    const moveTargets = siblings.map((t, i) => ({
      _id: t._id,
      studyGroup: t.studyGroup,
      seatsLeft: finite(siblingSeats[i]),
    }));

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
// Req. 30
exports.assignStudents = async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body.studentIds) ? req.body.studentIds.map(String) : null;
    const count = ids ? ids.length : Number(req.body.count);
    if (!Number.isInteger(count) || count < 1)
      return errorResponse(res, ids ? 'studentIds must not be empty' : 'count must be a positive whole number', 400);

    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);

    const [left, { unassigned: pool }] = await Promise.all([assignment.seatsLeft(tpl), assignment.roster(tpl)]);
    if (count > left) return errorResponse(res, `Only ${left} seat${left === 1 ? '' : 's'} left in this template`, 409);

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
// Req. 30
exports.unassignStudents = async (req, res, next) => {
  try {
    const count = Number(req.body.count);
    if (!Number.isInteger(count) || count < 1)
      return errorResponse(res, 'count must be a positive whole number', 400);

    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);

    const { assigned } = await assignment.roster(tpl);
    if (count > assigned.length)
      return errorResponse(res, `Only ${assigned.length} student${assigned.length === 1 ? ' is' : 's are'} assigned to this template`, 409);

    // One batch for all of them, not one round of queries per student.
    const removed = await assignment.unassignMany(tpl, assigned.slice(0, count).map((s) => s._id));
    return successResponse(res, { removed }, `Unassigned ${removed} student${removed === 1 ? '' : 's'}`);
  } catch (e) { next(e); }
};

// Take a student off this template (frees the seat; student returns to the unassigned pool).
// Req. 30
exports.removeStudent = async (req, res, next) => {
  try {
    const tpl = await ScheduleTemplate.findById(req.params.id).lean();
    if (!tpl) return errorResponse(res, 'Template not found', 404);

    // unassignMany only touches a schedule in this template's group, so it doubles as the check.
    const removed = await assignment.unassignMany(tpl, [req.params.studentId]);
    if (!removed) return errorResponse(res, 'Student is not assigned to this template', 404);
    return successResponse(res, null, 'Student removed from template');
  } catch (e) { next(e); }
};

// Move a student to another template of the same major/semester/term.
// Req. 30
exports.moveStudent = async (req, res, next) => {
  try {
    const { studentId, toTemplateId } = req.body;
    if (!studentId || !toTemplateId) return errorResponse(res, 'studentId and toTemplateId are required', 400);

    const [from, to] = await Promise.all([
      ScheduleTemplate.findById(req.params.id).lean(),
      ScheduleTemplate.findById(toTemplateId).lean(),
    ]);
    if (!from || !to) return errorResponse(res, 'Template not found', 404);
    if (String(from._id) === String(to._id)) return errorResponse(res, 'Pick a different template', 400);
    if (from.major !== to.major || from.semester !== to.semester || from.term !== to.term)
      return errorResponse(res, 'Target must have the same major, semester and term', 400);

    // The student's schedule in the source group: proves they're on it and says which seats to free.
    const old = await ProcessedSchedule.findOne({
      student: studentId, term: from.term, studyGroup: String(from.studyGroup),
    }).select('slots').lean();
    if (!old) return errorResponse(res, 'Student is not assigned to this template', 404);

    const moved = await assignment.move(studentId, old, to, staffId(req));
    if (!moved) return errorResponse(res, `Group ${to.studyGroup} is full`, 409);
    return successResponse(res, null, `Student moved to Group ${to.studyGroup}`);
  } catch (e) { next(e); }
};
