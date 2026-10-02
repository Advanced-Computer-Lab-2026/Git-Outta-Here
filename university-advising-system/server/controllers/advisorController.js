const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const mongoose = require('mongoose');
const RegisteredStaff = require('../models/RegisteredStaff');
const isValidUniversityEmail = require('../utils/emailValidator');
const emailService = require('../services/emailService');
const generateOtp = require('../utils/generateOtp');
const { hashPassword } = require('../utils/passwordUtils');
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

// Salma
exports.create = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) { return errorResponse(res, 'Email is required', 400) }

    // Extra safety: Ensure it is specifically a staff email, not a student email
    const emailValidator = require('../utils/emailValidator');
    if (!emailValidator.isGucStaffEmail(email)) {
      return errorResponse(res, 'Invalid staff email format. Expected xxx.xxx@guc.edu.eg', 400)
    }

    // 1. Look up in Registered Staff
    const staff = await RegisteredStaff.findOne({ email });
    if (!staff) { return errorResponse(res, 'Staff member not found in university registry', 404) }

    // 2. Check if user already exists
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      // Check if they have an advisor profile that was removed
      const advisorProfile = await Advisor.findOne({ user: existingUser._id });

      if (advisorProfile && advisorProfile.status === 'REMOVED') {
        await Advisor.updateOne({ _id: advisorProfile._id }, { status: 'ACTIVE' });
        await User.updateOne({ _id: existingUser._id }, { status: 'ACTIVE' });

        await emailService.execute({ template: 'ADVISOR_REACTIVATED', email: existingUser.email, name: existingUser.fullName });
        return successResponse(res, { fullName: staff.fullName }, 'Advisor reactivated successfully');
      }

      return errorResponse(res, 'A user with this email already exists and is active', 400);
    }

    // 3. Create new advisor flow
    const setupToken = generateOtp(6);
    const tempPassword = generateOtp(12); // Temporary password to satisfy schema
    const expires = new Date();
    expires.setHours(expires.getHours() + 24); // Token valid for 24 hours

    const user = await User.create({
      fullName: staff.fullName,
      email,
      password: tempPassword,
      role: 'ADVISOR',
      status: 'INACTIVE',
      setupToken,
      setupTokenExpires: expires
    });

    try {
      const advisor = await Advisor.create({ user: user._id, status: 'ACTIVE' });

      await emailService.execute({
        template: 'ADVISOR_INVITATION',
        email: user.email,
        name: user.fullName,
        token: setupToken
      });

      return successResponse(res, { fullName: staff.fullName }, 'Advisor invitation sent successfully', 201);
    } catch (advisorErr) {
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

// Req 12: Remove an Advisor -> http://localhost:4000/api/advisors/:id

exports.remove = async (req, res, next) => {
  try {
    const advisor = await Advisor.findById(req.params.id).populate('user');
    if (!advisor) return errorResponse(res, 'Advisor not found', 404);

    const userEmail = advisor.user.email;
    const userName = advisor.user.fullName;

    // Soft remove the advisor profile
    await Advisor.updateOne({ _id: req.params.id }, { status: 'REMOVED' });

    // Set linked user to inactive
    await User.updateOne({ _id: advisor.user._id }, { status: 'INACTIVE' });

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
  try {
    const allAdvising = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' })
    .populate({path: 'advisor', populate: {
        path: 'user',
        select: 'fullName'
      }});
    const data = allAdvising.map(student => {
      let advisorName = 'Unassigned';
      if (student.advisor && student.advisor.user && student.advisor.user.fullName) {
        advisorName = student.advisor.user.fullName;
      }
      return {
        studentID: student.studentId,
        studentName: student.fullName,
        gucEmail: student.gucEmail,
        advisor: advisorName,
        workflow: student.scheduleStatus,
        blocking: student.academicStanding === 'Regular' ? 'None' : student.academicStanding,
        lastUpdate: student.updatedAt
      };
    });
    return res.status(200).json({
      success: true,
      count: data.length,
      data: data
    });
  } catch (error) {
    next(error);
  }
};

// Req 53 - View specific advising student details
exports.getAdvisingStudentDetails = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: 'Student identifier (ID or studentId) is required',
      });
    }

    // Build lookup condition: match either Mongo _id OR studentId (e.g., 64-12345)
    const isObjectId = mongoose.Types.ObjectId.isValid(id);
    const lookupQuery = {
      studentType: 'ADVISING',
      $or: isObjectId ? [{ _id: id }, { studentId: id }] : [{ studentId: id }],
    };

    const student = await Student.findOne(lookupQuery)
      .populate({
        path: 'user',
        select: 'fullName email status createdAt',
      })
      .populate({
        path: 'advisor',
        populate: {
          path: 'user',
          select: 'fullName email',
        },
      })
      .lean();

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Advising student not found',
      });
    }

    // Resolve assigned advisor details
    let assignedAdvisor = null;
    if (student.advisor) {
      assignedAdvisor = {
        advisorId: student.advisor._id,
        name:
          student.advisor.user && student.advisor.user.fullName
            ? student.advisor.user.fullName
            : 'Unassigned',
        email:
          student.advisor.user && student.advisor.user.email
            ? student.advisor.user.email
            : 'N/A',
      };
    }

    // Format advising details response
    const studentDetails = {
      studentId: student.studentId,
      mongoId: student._id,
      fullName: student.user ? student.user.fullName : 'N/A',
      gucEmail: student.user ? student.user.email : 'N/A',
      accountStatus: student.user ? student.user.status : 'INACTIVE',
      faculty: student.faculty,
      major: student.major,
      studyGroup: student.studyGroup || 'N/A',
      currentSemester: student.currentSemester || 1,
      gpa: student.gpa,
      academicStanding: student.academicStanding || 'GOOD_ACADEMIC_STANDING',
      enrollmentStatus: student.enrollmentStatus,
      assignedAdvisor: assignedAdvisor,
      lastUpdated: student.updatedAt,
      createdAt: student.createdAt,
    };

    return res.status(200).json({
      success: true,
      data: studentDetails,
    });
  } catch (error) {
    next(error);
  }
};