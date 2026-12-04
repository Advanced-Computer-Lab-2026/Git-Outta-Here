// Requirements: 16, 17 — academic terms

const { successResponse, errorResponse } = require('../utils/response');
const AcademicTerm = require('../models/AcademicTerm');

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
  const creditLimitError = validateSummerCreditHours(
    req.body.maxSummerCreditHours
  );

  if (creditLimitError) {
    return errorResponse(res, creditLimitError, 400);
  }

  maxSummerCreditHours = Number(req.body.maxSummerCreditHours);
}

const termData = {
  ...req.body,
  termType,
  maxSummerCreditHours,
};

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
  const submittedLimit = Object.prototype.hasOwnProperty.call(
    req.body,
    'maxSummerCreditHours'
  )
    ? req.body.maxSummerCreditHours
    : current.maxSummerCreditHours;

  const creditLimitError = validateSummerCreditHours(submittedLimit);

  if (creditLimitError) {
    return errorResponse(res, creditLimitError, 400);
  }

  maxSummerCreditHours = Number(submittedLimit);
}

const termData = {
  ...req.body,
  termType,
  maxSummerCreditHours,
};

const updatedTerm = await AcademicTerm.findByIdAndUpdate(
  req.params.id,
  termData,
  { new: true, runValidators: true }
);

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
    const term = await AcademicTerm.findByIdAndDelete(req.params.id);

    if (!term) 
      return errorResponse(res, 'Academic term not found', 404);

    return successResponse(res, { id: req.params.id }, 'Removed successfully');
  } catch (err) {
    next(err);
  }
};
