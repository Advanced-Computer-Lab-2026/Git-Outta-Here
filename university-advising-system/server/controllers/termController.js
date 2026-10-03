const { successResponse, errorResponse } = require('../utils/responseUtils');
const AcademicTerm = require('../models/AcademicTerm');

// Controller: Academic term creation and active period activation
exports.getAll = async (req, res, next) => {
  try {
    const terms = await AcademicTerm.find();
    return successResponse(res, terms, 'Fetched successfully');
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

exports.create = async (req, res, next) => {
  try {
    const newTerm = await AcademicTerm.create(req.body);
    return successResponse(res, newTerm, 'Academic term created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const updatedTerm = await AcademicTerm.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!updatedTerm) 
      return errorResponse(res, 'Academic term not found', 404);

    return successResponse(res, updatedTerm, 'Updated successfully');
  } catch (err) {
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
