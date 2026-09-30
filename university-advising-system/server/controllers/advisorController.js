const User = require('../models/User');

const { successResponse, errorResponse } = require('../utils/responseUtils');

// Controller: Advisor profile and advisee roster
exports.getAll = async (req, res, next) => {
  try {
    return successResponse(res, [], 'Fetched successfully');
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
// ====================
// Req. 49 — advisor views ALL advising students
// ====================
exports.getAdvisingStudents = async (req, res, next) => {
  try {
    const students = await User.find({ studentType: 'advising' })
      .populate('assignedAdvisor', 'name email')
      .lean();

    const result = students.map(s => ({
      studentId: s.studentId,
      fullName: s.name,
      email: s.email,
      major: s.major,
      currentSemester: s.currentSemester,
      assignedAdvisor: s.assignedAdvisor
        ? { fullName: s.assignedAdvisor.name, email: s.assignedAdvisor.email }
        : null,
      workflowStatus: s.workflowStatus || 'Not Started',
      blockingStep: s.blockingStep || null,
      lastUpdateTime: s.updatedAt,
    }));

    return successResponse(res, result, 'Fetched advising students');
  } catch (e) { next(e); }
};

// Requirement 50 - view a list of advising students
export async function getAllAdvising(req, res, next) {
  try{
    const allAdvising= await User.find({studentType:'advising', accountStatus:'ACTIVE'}).populate('advisor','name');
    const data = allAdvising.map(student=>({
      studentID:student.studentId,
      studentName:student.fullName,
      gucmail:student.gucmail,
      advisor:student.advisor ? student.advisor.name:'Unassigned',
      workflow:student.scheduleStatus,
      blocking:student.academicStanding === 'Regular' ? 'None' : student.academicStanding,
      lastUpdate:student.updatedAt

    }));
    return res.status(200).json({
      success:true,
      count: formattedData.length,
      data: formattedData
    });
  } catch (error){ 
    next(error);
  }

}