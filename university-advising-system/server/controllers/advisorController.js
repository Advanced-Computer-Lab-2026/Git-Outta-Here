const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const RegisteredStaff = require('../models/RegisteredStaff');
const isValidUniversityEmail = require('../utils/emailValidator');
const emailService = require('../services/emailService');
const generateOtp = require('../utils/generateOtp');
const { hashPassword } = require('../utils/passwordUtils');
const { successResponse, errorResponse } = require('../utils/responseUtils');
const { getStudentsWithPendingRequests } = require('../utils/requestHelper');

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
      setupTokenExpires: expires,
      registeredStaff: staff._id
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
    .populate({
        path: 'user',
        select: 'fullName email',
      })
      .populate({path: 'advisor', populate: {
        path: 'user',
        select: 'fullName'
      }}).lean();
    const data = allAdvising.map(student => {
      let advisorName = 'Unassigned';
      if (student.advisor && student.advisor.user && student.advisor.user.fullName) {
        advisorName = student.advisor.user.fullName;
      }
      return {
        studentID: student.studentId,
        studentName: student.user ? student.user.fullName: 'N/A',
        gucEmail: student.user ? student.user.email: 'N/A',
        advisor: advisorName,
        workflow: student.scheduleStatus,
        blocking: student.academicStanding === 'PROBATION' ? 'PROBATION' : 'None',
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

// Req 51 - Search for an advising student using student ID, full name, or GUC email
exports.searchAdvisingStudents = async (req, res, next) => {
  try {
    const { query } = req.query;

    if (!query || !query.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Search query parameter is required (e.g., ?query=64-12345)',
      });
    }

    const searchTerm = query.trim();
    const searchRegex = new RegExp(searchTerm, 'i'); // Case-insensitive regex

    //search matching student full names or emails in User
    const matchingUsers = await User.find({
      role: 'STUDENT',
      $or: [{ fullName: searchRegex }, { email: searchRegex }],
    }).select('_id');

    const userIds = matchingUsers.map((u) => u._id);

    // search in Student model matching studentId directly OR referencing any matched User IDs
    const matchingStudents = await Student.find({
      studentType: 'ADVISING',
      enrollmentStatus: 'ACTIVE',
      $or: [
        { studentId: searchRegex },
        { user: { $in: userIds } }
      ],
    })
      .populate({
        path: 'user',
        select: 'fullName email',
      })
      .populate({
        path: 'advisor',
        populate: {
          path: 'user',
          select: 'fullName',
        },
      })
      .lean();

    // Format response payload using the populated User documents
    const data = matchingStudents.map((student) => {
      let advisorName = 'Unassigned';
      if (
        student.advisor &&
        student.advisor.user &&
        student.advisor.user.fullName
      ) {
        advisorName = student.advisor.user.fullName;
      }

      return {
        studentID: student.studentId, // Stored as XX-XXXX
        studentName: student.user ? student.user.fullName : 'N/A',
        gucEmail: student.user ? student.user.email : 'N/A',
        advisor: advisorName,
        workflow: student.academicStanding || 'N/A',
        blocking:
          student.academicStanding === 'PROBATION' ? 'PROBATION' : 'None',
        lastUpdate: student.updatedAt,
      };
    });

    return res.status(200).json({
      success: true,
      count: data.length,
      data: data,
    });
  } catch (error) {
    next(error);
  }
};
// Req 52 - Filter advising students
exports.filterAdvisingStudents = async (req, res, next) => {
  try {
    const { advisor, major, advisingReason, scheduleStatus, pendingRequestType } = req.query;

    // Build dynamic query object for Student collection
    const queryFilter = {
      studentType: 'ADVISING',
      enrollmentStatus: 'ACTIVE'
    };

    // 1. Advisor Filter
    if (advisor) {
      if (advisor === 'me') {
        // Find Advisor record corresponding to the logged-in user
        const currentAdvisor = await Advisor.findOne({ user: req.user._id || req.user.id });
        if (currentAdvisor) {
          queryFilter.advisor = currentAdvisor._id;
        } else {
          // If logged-in user isn't found in Advisor collection, return empty results
          return res.status(200).json({ success: true, count: 0, data: [] });
        }
      } else {
        queryFilter.advisor = advisor; // Directly filter by provided Advisor ObjectId
      }
    }

    // 2. Major Filter
    if (major) {
      queryFilter.major = major.toUpperCase();
    }

    // 3. Advising Reason Filter
    if (advisingReason) {
      queryFilter.advisingReason = { $regex: new RegExp(advisingReason, 'i') };
    }

    // 4. Schedule Status Filter
    if (scheduleStatus) {
      queryFilter.scheduleStatus = scheduleStatus;
    }

    // 5. Pending Request Type Filter (if you have a Request model)
    if (pendingRequestType) {
      // Find students who have matching active requests
      // Optional: Replace 'CourseRequest' with your actual Request model name if applicable
      try {
        const RequestModel = require('../models/CourseRequest');
        const pendingRequests = await RequestModel.find({
          type: pendingRequestType,
          status: 'PENDING'
        }).select('student');

        const studentIdsWithRequests = pendingRequests.map(r => r.student);
        queryFilter._id = { $in: studentIdsWithRequests };
      } catch (err) {
        // If Request model is not defined yet, skip or ignore
      }
    }

    // Execute query with populated User & Advisor models
    const filteredStudents = await Student.find(queryFilter)
      .populate({
        path: 'user',
        select: 'fullName email'
      })
      .populate({
        path: 'advisor',
        populate: {
          path: 'user',
          select: 'fullName'
        }
      })
      .lean();

    // Map output to standardize API response
    const data = filteredStudents.map((student) => {
      let advisorName = 'Unassigned';
      if (student.advisor && student.advisor.user && student.advisor.user.fullName) {
        advisorName = student.advisor.user.fullName;
      }

      return {
        studentID: student.studentId, // Stored as XX-XXXX
        studentName: student.user ? student.user.fullName : 'N/A',
        gucEmail: student.user ? student.user.email : 'N/A',
        major: student.major,
        advisor: advisorName,
        workflow: student.scheduleStatus || student.academicStanding || 'N/A',
        blocking: student.advisingReason || (student.academicStanding === 'PROBATION' ? 'PROBATION' : 'None'),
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

// Req 52 - Filter advising students by Advisor, Major, Advising Reason, Schedule Status, & Pending Requests
exports.filterAdvisingStudents = async (req, res, next) => {
  try {
    const { advisor, major, advisingReason, scheduleStatus, pendingRequestType } = req.query;

    const queryFilter = {
      studentType: 'ADVISING',
      enrollmentStatus: 'ACTIVE',
    };

    // Advisor Filter ('me' or specific Advisor ObjectId)
    if (advisor) {
      if (advisor === 'me') {
        const currentAdvisor = await Advisor.findOne({ user: req.user._id || req.user.id });
        if (currentAdvisor) {
          queryFilter.advisor = currentAdvisor._id;
        } else {
          return res.status(200).json({ success: true, count: 0, data: [] });
        }
      } else {
        queryFilter.advisor = advisor;
      }
    }

    // Major Filter
    if (major) {
      queryFilter.major = major.toUpperCase();
    }

    // Advising Reason Filter (uses advisingReason field from Student model)
    if (advisingReason) {
      queryFilter.advisingReason = { $regex: new RegExp(advisingReason, 'i') };
    }

    // Schedule Status Filter
    if (scheduleStatus) {
      queryFilter.scheduleStatus = scheduleStatus;
    }

    // Pending Request Type Filter using Helper Utility
    if (pendingRequestType) {
      const studentIds = await getStudentsWithPendingRequests(pendingRequestType);

      // If no matching requests were found, force query to return empty results
      if (studentIds.length === 0) {
        return res.status(200).json({ success: true, count: 0, data: [] });
      }

      queryFilter._id = { $in: studentIds };
    }

    // Execute query with double-populated User models
    const filteredStudents = await Student.find(queryFilter)
      .populate({
        path: 'user',
        select: 'fullName email',
      })
      .populate({
        path: 'advisor',
        populate: {
          path: 'user',
          select: 'fullName',
        },
      })
      .lean();

    // Map response output
    const data = filteredStudents.map((student) => {
      let advisorName = 'Unassigned';
      if (student.advisor && student.advisor.user && student.advisor.user.fullName) {
        advisorName = student.advisor.user.fullName;
      }

      return {
        studentID: student.studentId,
        studentName: student.user ? student.user.fullName : 'N/A',
        gucEmail: student.user ? student.user.email : 'N/A',
        major: student.major,
        advisor: advisorName,
        workflow: student.academicStanding || 'N/A',
        blocking: student.academicStanding === 'PROBATION' ? 'PROBATION' : 'None',
        lastUpdate: student.updatedAt,
      };
    });

    return res.status(200).json({
      success: true,
      count: data.length,
      data: data,
    });
  } catch (error) {
    next(error);
  }
};