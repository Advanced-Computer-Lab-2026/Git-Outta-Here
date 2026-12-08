// Requirements: 16, 17, 129, 166 — academic terms

const { successResponse, errorResponse } = require('../utils/response');
const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const SummerVote = require('../models/SummerVote');
const SummerRegistration = require('../models/SummerRegistration');
const summerRules = require('../services/summerRules');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function termNameExists(name, excludedId) {
  if (typeof name !== 'string') return false;
  const exactName = escapeRegex(name.trim()).replace(/\s+/g, '\\s+');
  const query = { name: { $regex: `^${exactName}$`, $options: 'i' } };
  if (excludedId) query._id = { $ne: excludedId };
  return AcademicTerm.exists(query);
}
function getTermType(name) {
  return typeof name === 'string' && /^Summer\s+\d{4}$/i.test(name.trim())
    ? 'SUMMER'
    : 'REGULAR';
}
function validateSummerCreditHours(value) {
  if (
    value === undefined ||
    value === null ||
    value === '' ||
    !Number.isInteger(Number(value)) ||
    Number(value) <= 0
  ) {
    return 'Summer credit-hour limit must be a positive whole number';
  }

  return null;
}

const SUMMER_SETTING_KEYS = ['votingStart', 'votingEnd', 'minVotes', 'registrationDeadline', 'seatHoldMinutes'];
const VOTING_SETTING_KEYS = ['votingStart', 'votingEnd', 'minVotes'];

// Only the settings an administrator types are read from a request; the notice stamps are the system's.
const submittedSettings = (summer) => Object.fromEntries(
  SUMMER_SETTING_KEYS.filter((key) => summer?.[key] !== undefined && summer[key] !== '').map((key) => [key, summer[key]])
);

const settingChanged = (key, before, after) => (key === 'minVotes'
  ? Number(before[key]) !== Number(after[key])
  : new Date(before[key]).getTime() !== new Date(after[key]).getTime());

// Req. 129 — what may still change once students have voted or offerings are published.
async function lockedSettingError(current, next) {
  const changed = SUMMER_SETTING_KEYS.filter((key) => key !== 'seatHoldMinutes'
    ? settingChanged(key, current.summer, next)
    : Number(current.summer[key]) !== Number(next[key]));
  if (!changed.length) return null;
  if (current.summer.finalizedAt) return 'This Summer term is finalized, so its voting and registration settings cannot change';
  if (changed.includes('votingStart') && await SummerVote.exists({ term: current._id })) {
    return 'Voting start cannot change after students have voted';
  }
  if (changed.some((key) => VOTING_SETTING_KEYS.includes(key))
    && await CourseOffering.exists({ term: current._id, publicationStatus: 'published' })) {
    return 'Voting settings cannot change after Summer offerings are published';
  }
  return null;
}

// Req. 16, 17 — dates must be in a sensible order and the deadlines must fall inside the term.
function validateTermDates(t) {
  const d = {};
  for (const key of ['termStart', 'termEnd', 'teachingStart', 'teachingEnd', 'advisingDeadline', 'scheduleSwapDeadline']) {
    if (t[key] === undefined || t[key] === null || t[key] === '') return null; // missing dates are reported by the schema
    d[key] = new Date(t[key]);
    if (Number.isNaN(d[key].getTime())) return `${key} is not a valid date`;
  }
  if (d.termEnd <= d.termStart) return 'The term must end after it starts';
  if (d.teachingEnd <= d.teachingStart) return 'Teaching must end after it starts';
  if (d.teachingStart < d.termStart || d.teachingEnd > d.termEnd) return 'Teaching dates must fall inside the term';
  if (d.advisingDeadline < d.termStart || d.advisingDeadline > d.termEnd) return 'The advising deadline must fall inside the term';
  if (d.scheduleSwapDeadline < d.termStart || d.scheduleSwapDeadline > d.termEnd) return 'The schedule swap deadline must fall inside the term';
  return null;
}

// Req. 166 — the submission dates of the exam schedules, in the order they fall: the Midterms draft and final version,
// then the Finals draft and final version. Each is optional; the ones given must be real dates inside the term and in order.
const EXAM_DATE_KEYS = ['midtermDraft', 'midtermFinal', 'finalsDraft', 'finalsFinal'];
const EXAM_DATE_LABELS = {
  midtermDraft: 'Midterms draft submission date',
  midtermFinal: 'Midterms final submission date',
  finalsDraft: 'Finals draft submission date',
  finalsFinal: 'Finals final submission date',
};

/** The exam dates a request sent, as Dates (or null for an empty one), or undefined when none were sent. */
function readExamDates(input) {
  if (input === undefined) return undefined;
  if (input === null) return {};
  return Object.fromEntries(EXAM_DATE_KEYS
    .filter((key) => input[key] !== undefined)
    .map((key) => [key, input[key] === null || input[key] === '' ? null : new Date(input[key])]));
}

function validateExamDates(examDates, term) {
  if (!examDates) return null;
  const given = [];
  for (const key of EXAM_DATE_KEYS) {
    const value = examDates[key];
    if (value === undefined || value === null) continue;
    if (Number.isNaN(value.getTime())) return `${EXAM_DATE_LABELS[key]} is not a valid date`;
    // The last day of the term counts up to its end (a date is the end of its day).
    const termLast = term.termEnd ? new Date(term.termEnd) : null;
    if (termLast) termLast.setUTCHours(23, 59, 59, 999);
    if (term.termStart && termLast && (value < new Date(term.termStart) || value > termLast)) {
      return `${EXAM_DATE_LABELS[key]} must fall inside the term`;
    }
    given.push([key, value]);
  }
  for (let i = 1; i < given.length; i += 1) {
    if (given[i][1] < given[i - 1][1]) {
      return `${EXAM_DATE_LABELS[given[i][0]]} must be on or after the ${EXAM_DATE_LABELS[given[i - 1][0]].toLowerCase()}`;
    }
  }
  return null;
}

function isValidationError(err) {
  return err.name === 'ValidationError' || err.name === 'CastError';
}

function isDuplicateKeyError(err) {
  return err.code === 11000;
}

// Controller: Academic term creation and active period activation
exports.getAll = async (req, res, next) => {
  try {
    const terms = await AcademicTerm.find();
    return successResponse(res, terms, 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getActive = async (req, res, next) => {
  try {
    const terms = await AcademicTerm.find();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let activeTerm = terms.find((t) => {
      if (!t.termStart || !t.termEnd) return false;
      const start = new Date(t.termStart);
      start.setHours(0, 0, 0, 0);
      const end = new Date(t.termEnd);
      end.setHours(23, 59, 59, 999);
      return today >= start && today <= end;
    });

    if (!activeTerm) {
      activeTerm = terms.find((t) => String(t.status).toUpperCase() === 'ACTIVE');
    }

    if (!activeTerm && terms.length > 0) {
      activeTerm = terms[0];
    }

    if (!activeTerm) {
      return errorResponse(res, 'Academic term not found', 404);
    }

    return successResponse(res, activeTerm, 'Active academic term fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const term = await AcademicTerm.findById(req.params.id);

    if (!term)
      return errorResponse(res, 'Academic term not found', 404);

    return successResponse(res, term, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

// Req. 16
exports.create = async (req, res, next) => {
  try {
    if (await termNameExists(req.body.name)) {
      return errorResponse(res, 'An academic term with this name already exists', 409);
    }
    const dateError = validateTermDates(req.body);
    if (dateError) return errorResponse(res, dateError, 400);
    const termType = getTermType(req.body.name);
    let maxSummerCreditHours = null;
    if (termType === 'SUMMER') {
      const creditLimitError = validateSummerCreditHours(req.body.maxSummerCreditHours);
      if (creditLimitError) return errorResponse(res, creditLimitError, 400);
      maxSummerCreditHours = Number(req.body.maxSummerCreditHours);
    }

    const examDates = readExamDates(req.body.examDates);
    const examDatesError = validateExamDates(examDates, req.body);
    if (examDatesError) return errorResponse(res, examDatesError, 400);

    const termData = { ...req.body, termType, maxSummerCreditHours };
    delete termData.summer;
    delete termData.examDates;
    if (examDates && Object.keys(examDates).length) termData.examDates = examDates;
    // Req. 129 — a Summer term is created with its voting and registration settings.
    if (termType === 'SUMMER') {
      const { settings, error } = summerRules.buildSettings(submittedSettings(req.body.summer), req.body);
      if (error) return errorResponse(res, error, 400);
      termData.summer = settings;
    }
    const newTerm = await AcademicTerm.create(termData);
    return successResponse(res, newTerm, 'Academic term created successfully', 201);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return errorResponse(res, 'An academic term with this name already exists', 409);
    }
    if (isValidationError(err)) return errorResponse(res, err.message, 400);
    next(err);
  }
};

// Req. 17
exports.update = async (req, res, next) => {
  try {
    if (await termNameExists(req.body.name, req.params.id)) {
      return errorResponse(res, 'An academic term with this name already exists', 409);
    }
    const current = await AcademicTerm.findById(req.params.id).lean();
    if (!current) return errorResponse(res, 'Academic term not found', 404);
    const dateError = validateTermDates({ ...current, ...req.body });
    if (dateError) return errorResponse(res, dateError, 400);
    const termType = getTermType(req.body.name || current.name);
    let maxSummerCreditHours = null;
    if (termType === 'SUMMER') {
      const submittedLimit = Object.prototype.hasOwnProperty.call(req.body, 'maxSummerCreditHours')
        ? req.body.maxSummerCreditHours
        : current.maxSummerCreditHours;
      const creditLimitError = validateSummerCreditHours(submittedLimit);
      if (creditLimitError) return errorResponse(res, creditLimitError, 400);
      maxSummerCreditHours = Number(submittedLimit);
    }

    const examDates = readExamDates(req.body.examDates);
    // The dates already saved count too: a date sent alone must still fall in order with the others.
    const examDatesError = examDates === undefined ? null : validateExamDates({ ...(current.examDates || {}), ...examDates }, { ...current, ...req.body });
    if (examDatesError) return errorResponse(res, examDatesError, 400);

    const termData = { ...req.body, termType, maxSummerCreditHours };
    delete termData.summer;
    delete termData.examDates;
    if (examDates !== undefined) termData.examDates = { ...(current.examDates || {}), ...examDates };
    const submitted = submittedSettings(req.body.summer);
    // Req. 129 — settings are checked when sent, and again when the term dates move.
    if (termType === 'SUMMER' && (current.summer || Object.keys(submitted).length)) {
      const { settings, error } = summerRules.buildSettings(submitted, { ...current, ...req.body }, current.summer);
      if (error) return errorResponse(res, error, 400);
      if (current.summer) {
        const lockError = await lockedSettingError(current, settings);
        if (lockError) return errorResponse(res, lockError, 409);
      }
      termData.summer = settings;
    } else if (termType !== 'SUMMER' && current.termType === 'SUMMER') {
      if (await SummerRegistration.exists({ term: current._id }) || await SummerVote.exists({ term: current._id })) {
        return errorResponse(res, 'A Summer term with votes or registrations cannot become another season', 409);
      }
      termData.$unset = { summer: 1 };
    }
    const updatedTerm = await AcademicTerm.findByIdAndUpdate(req.params.id, termData, { new: true, runValidators: true });

    if (!updatedTerm) 
      return errorResponse(res, 'Academic term not found', 404);

    return successResponse(res, updatedTerm, 'Updated successfully');
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return errorResponse(res, 'An academic term with this name already exists', 409);
    }
    if (isValidationError(err)) return errorResponse(res, err.message, 400);
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    // Reqs. 129, 135 — deleting a Summer term with registrations or published offerings would orphan payments.
    if (await SummerRegistration.exists({ term: req.params.id })
      || await CourseOffering.exists({ term: req.params.id, publicationStatus: 'published', minEnrollment: { $ne: null } })) {
      return errorResponse(res, 'This Summer term has published offerings or registrations and cannot be deleted', 409);
    }
    const term = await AcademicTerm.findByIdAndDelete(req.params.id);

    if (!term) 
      return errorResponse(res, 'Academic term not found', 404);
    await SummerVote.deleteMany({ term: term._id });

    return successResponse(res, { id: req.params.id }, 'Removed successfully');
  } catch (err) {
    next(err);
  }
};
