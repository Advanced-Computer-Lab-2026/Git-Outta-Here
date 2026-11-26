// Requirements: 16, 17, 28-30 — normal-student group assignment closes at the term's swap deadline

const mongoose = require('mongoose');
const AcademicTerm = require('../models/AcademicTerm');
const ScheduleTemplate = require('../models/ScheduleTemplate');
const { isPastSwapDeadline } = require('../services/swapExpiryService');

const closedResponse = (res, term) => res.status(400).json({
  success: false,
  message: `The swap deadline for ${term.name} has passed. Students can no longer be assigned to or removed from groups.`,
  errors: null,
});

// Template routes (assign, unassign, move, remove a student): the term is the template's (`:id`).
// An unknown template or term is left to the controller, which answers it.
const forTemplate = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) return next();
    const tpl = await ScheduleTemplate.findById(req.params.id).select('term').lean();
    if (!tpl) return next();
    const term = await AcademicTerm.findOne({ name: tpl.term }).select('name scheduleSwapDeadline').lean();
    if (isPastSwapDeadline(term)) return closedResponse(res, term);
    return next();
  } catch (err) {
    return next(err);
  }
};

// POST /api/schedules/assign-group: the term is named in the body.
const forBodyTerm = async (req, res, next) => {
  try {
    const name = req.body?.term;
    if (!name) return next();
    const term = await AcademicTerm.findOne({ name }).select('name scheduleSwapDeadline').lean();
    if (isPastSwapDeadline(term)) return closedResponse(res, term);
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = { forTemplate, forBodyTerm };
