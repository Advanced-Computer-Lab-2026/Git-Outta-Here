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
exports.getAllAdvising = async (req, res, next) => {
  try{
    const Student = require('../models/Student'); 
    const advisor = require('../models/Advisor');
    const User = require('../models/User');
    
    const allAdvising = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' })
    .populate({path: 'advisor', populate: {
        path: 'user',
        select: 'fullName' 
      }});    
    const data = allAdvising.map(student=>{
      let advisorName = 'Unassigned';
      if (student.advisor && student.advisor.user && student.advisor.user.fullName) {
        advisorName = student.advisor.user.fullName;
      }
      return{
        studentID:student.studentId,
        studentName:student.fullName,
        gucEmail:student.gucEmail,
        advisor:student.advisor ? student.advisor.name:'Unassigned',
        workflow:student.scheduleStatus,
        blocking:student.academicStanding === 'Regular' ? 'None' : student.academicStanding,
        lastUpdate:student.updatedAt
      };

    });
    return res.status(200).json({
      success:true,
      count: data.length,
      data: data
    });
  } catch (error){ 
    next(error);
  }

}