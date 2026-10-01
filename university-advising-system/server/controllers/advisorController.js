const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const isValidUniversityEmail = require('../utils/emailValidator');
const emailService = require('../services/emailService');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// Controller: Advisor profile and advisee roster

exports.getAll = async (req, res, next) => {

  try {

    const advisors = await Advisor.find().populate('user');
    return successResponse(res, advisors, 'Fetched successfully');

  } catch (err) { next(err) }

};

exports.getById = async (req, res, next) => {

  try {

    const advisor = await Advisor.findById(req.params.id).populate('user');
    if (!advisor) return errorResponse(res, 'Advisor not found', 404);

    return successResponse(res, advisor, 'Fetched record');

  } catch (err) { next(err) }

};

// Req 11: Add an Advisor -> http://localhost:4000/api/advisors

exports.create = async (req, res, next) => {

  try {
    
    const { fullName, email, password } = req.body;

    if (!fullName || !email || !password) { return errorResponse(res, 'Full name, email, and password are required', 400) }
    if (!isValidUniversityEmail(email)) { return errorResponse(res, 'Invalid university email format. Expected xxx.xxx@guc.edu.eg', 400) }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) { return errorResponse(res, 'A user with this email already exists', 400) }

    // 1. Create the User account
    const user = await User.create({ fullName, email, password, role: 'ADVISOR', status: 'ACTIVE' });

    try {

      // 2. Create the Advisor profile linked to the new user
      const advisor = await Advisor.create({ user: user._id });

      await emailService.execute({ template: 'ADVISOR_ASSIGNED', email: user.email, name: user.fullName });
      return successResponse(res, advisor, 'Advisor and User account created successfully', 201);

    } catch (advisorErr) {

      // Cleanup: Remove the User if Advisor profile creation fails
      await User.findByIdAndDelete(user._id);
      throw advisorErr;

    }

  } catch (err) { next(err) }

};

exports.update = async (req, res, next) => {

  try {

    const advisor = await Advisor.findByIdAndUpdate(req.params.id, req.body, { new: true });
    return successResponse(res, advisor, 'Updated successfully');

  } catch (err) { next(err) }

};

exports.remove = async (req, res, next) => {

  try {

    const advisor = await Advisor.findById(req.params.id).populate('user');
    if (!advisor) return errorResponse(res, 'Advisor not found', 404);

    const userEmail = advisor.user.email;
    const userName = advisor.user.fullName;

    // Remove the advisor profile
    await Advisor.findByIdAndDelete(req.params.id);

    // Set advisor to null for all assigned students
    await Student.updateMany({ advisor: req.params.id }, { advisor: null });

    // Notify the advisor
    await emailService.execute({
      template: 'ADVISOR_REMOVED',
      email: userEmail,
      name: userName
    });

    return successResponse(res, { id: req.params.id }, 'Removed successfully');

  } catch (err) { next(err) }

};

exports.lookup = async (req, res, next) => {

  try {

    const { email } = req.query;
    if (!email) return errorResponse(res, 'Email query parameter is required', 400);

    const user = await User.findOne({ email }).select('fullName');
    if (!user) return errorResponse(res, 'User not found', 404);

    return successResponse(res, { fullName: user.fullName }, 'User found');

  } catch (err) { next(err) }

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