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
    const newTerm = await AcademicTerm.create(req.body);
    return successResponse(res, newTerm, 'Academic term created successfully', 201);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return errorResponse(res, 'An academic term with this name already exists', 409);
    }
    next(err);
  }
};

// Req. 17
exports.update = async (req, res, next) => {
  try {
    if (await termNameExists(req.body.name, req.params.id)) {
      return errorResponse(res, 'An academic term with this name already exists', 409);
    }
    const updatedTerm = await AcademicTerm.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!updatedTerm) 
      return errorResponse(res, 'Academic term not found', 404);

    return successResponse(res, updatedTerm, 'Updated successfully');
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return errorResponse(res, 'An academic term with this name already exists', 409);
    }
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
