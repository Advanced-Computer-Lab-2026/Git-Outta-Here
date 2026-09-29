const Student = require('../models/Student');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// Controller: Student academic profiles and records
exports.getAll = async (req, res, next) => {
  try {
    // Fetch all students and populate the advisor's name
    const students = await Student.find({})
      .populate('advisor', 'fullName')
      .select('fullName gucEmail studentId studentType major currentSemester advisor scheduleStatus updatedAt');

    // Map the data to include the specific fields requested in Req 9
    const workflowList = students.map(student => ({
      fullName: student.fullName,
      gucEmail: student.gucEmail,
      studentId: student.studentId,
      studentType: student.studentType,
      major: student.major,
      currentSemester: student.currentSemester,
      advisor: student.advisor ? student.advisor.fullName : 'Not Assigned',
      workflowStatus: student.scheduleStatus,
      // Blocking step is a calculated value; adding placeholder as per Req 9
      blockingStep: student.blockingStep || 'None',
      lastUpdate: student.updatedAt
    }));

    return successResponse(res, workflowList, 'Student workflow list fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Updated successfully');
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Removed successfully');
  } catch (err) {
    next(err);
  }
};
