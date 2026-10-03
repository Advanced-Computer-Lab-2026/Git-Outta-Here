const { successResponse, errorResponse } = require('../utils/responseUtils');
const Course = require('../models/Course');

// Controller: Course catalog management and CSV import
exports.getAll = async (req, res, next) => {
  try {
    const courses = await Course.find({ status: 'ACTIVE' });
    return successResponse(res, courses, 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) 
      return errorResponse(res, 'Course not found', 404);
    
    return successResponse(res, course, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { courseCode, courseName, creditHours, courseType } = req.body;

    if (!courseCode || !courseName || !creditHours || !courseType)
      return errorResponse(res, 'Missing required fields: courseCode, courseName, creditHours, courseType', 400);

    const existing = await Course.findOne({ courseCode });

    if (existing)
      return errorResponse(res, 'Course code already exists', 409);

    const course = await Course.create(req.body);
    return successResponse(res, course, 'Course created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { courseCode } = req.body;

    // If courseCode is being updated, check if the new code already exists for another course
    if (courseCode) {
      const existing = await Course.findOne({ courseCode, _id: { $ne: id } });
      if (existing)
        return errorResponse(res, 'Course code already exists', 409);
    }

    const course = await Course.findByIdAndUpdate(id, req.body, { new: true, runValidators: true });

    if (!course)
      return errorResponse(res, 'Course not found', 404);

    return successResponse(res, course, 'Updated successfully');
  } catch (err) {
    next(err);
  } 
};

exports.remove = async (req, res, next) => {
  try {
    const { id } = req.params;
    const course = await Course.findByIdAndDelete(id);
    if (!course) 
      return errorResponse(res, "Course not found", 404);
    return successResponse(res, course, "Removed successfully");
  } catch (err) {
    next(err);
  }
};