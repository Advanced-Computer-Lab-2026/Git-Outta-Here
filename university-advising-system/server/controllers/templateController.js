const ScheduleTemplate = require('../models/ScheduleTemplate');
const { successResponse, errorResponse } = require('../utils/responseUtils');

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
    return successResponse(res, list, 'Fetched templates');
  } catch (e) { next(e); }
};

exports.getById = async (req, res, next) => {
  try {
    const tpl = await ScheduleTemplate.findById(req.params.id);
    if (!tpl) return errorResponse(res, 'Template not found', 404);
    return successResponse(res, tpl, 'Fetched template');
  } catch (e) { next(e); }
};

exports.remove = async (req, res, next) => {
  try {
    await ScheduleTemplate.findByIdAndDelete(req.params.id);
    return successResponse(res, null, 'Template deleted');
  } catch (e) { next(e); }
};
exports.deleteTemplate = async (req, res, next) => {
  try {
    const deleted = await ScheduleTemplate.findByIdAndDelete(req.params.id);
    if (!deleted) return errorResponse(res, 'Template not found', 404);
    return successResponse(res, {}, 'Template deleted successfully');
  } catch (e) { next(e); }
};