// Requirements: 11, 12, 13, 50–64, 70–82 — advisor management and advising schedules

const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const Course = require('../models/Course');
const mongoose = require('mongoose');
const RegisteredStaff = require('../models/RegisteredStaff');
const isValidUniversityEmail = require('../utils/emailValidator');
const emailService = require('../services/emailService');
const generateOtp = require('../utils/otp');
const { hashPassword } = require('../utils/password');
const { successResponse, errorResponse } = require('../utils/response');
const { getStudentsWithPendingRequests } = require('../utils/pendingRequests');
const { createTranscriptPDF } = require('../utils/transcriptPdf');
const { buildTranscriptData } = require('../utils/transcriptData');
const AcademicRecord = require('../models/AcademicRecord');
const SchedulingPreference = require('../models/SchedulingPreference');
const MandatoryCourseRemovalRequest = require('../models/MandatoryCourseRemovalRequest');
const crypto = require('crypto');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const DraftSchedule = require('../models/DraftSchedule');
const CourseSlot = require('../models/CourseSlot');
const CourseOffering = require('../models/CourseOffering');
const AcademicTerm = require('../models/AcademicTerm');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const { currentScheduleFilter } = require('../utils/currentSchedule');
const advisingService = require('../services/advisingService');
// Req. 120 — coordinator notifications for actionable requests.
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');
const { setWorkflowStatus } = require('../utils/workflowStatus');

// Controller: Advisor profile and advisee roster

exports.getAll = async (req, res, next) => {
  try {
    const advisors = await Advisor.find().populate('user');
    return successResponse(res, advisors, 'Fetched successfully');
  } catch (err) { next(err) }
};

// Req. 11
exports.getUnlinkedRegisteredStaff = async (req, res, next) => {
  try {
    const staff = await RegisteredStaff.find().select('fullName email').lean();
    const existingUsers = await User.find({
      email: { $in: staff.map((entry) => entry.email) }
    }).select('email').lean();
    const userEmails = new Set(existingUsers.map((user) => user.email.toLowerCase()));
    const unlinkedStaff = staff.filter((entry) => !userEmails.has(entry.email.toLowerCase()));
    return successResponse(res, unlinkedStaff, 'Fetched registered staff without user accounts');
  } catch (err) { next(err) }
};

exports.getById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return errorResponse(res, 'Advisor not found', 404);
    }
    const advisor = await Advisor.findById(req.params.id).populate('user');
    if (!advisor) return errorResponse(res, 'Advisor not found', 404);
    return successResponse(res, advisor, 'Fetched record');
  } catch (err) { next(err) }
};

// Req 11: Add an Advisor -> http://localhost:4000/api/advisors

// Salma
// Req. 11, 13
exports.create = async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';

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

    // Keep pending invitations on RegisteredStaff; accounts are created only
    // after the invitee chooses a password.
    const setupToken = crypto.randomBytes(32).toString('hex');
    const setupTokenHash = crypto.createHash('sha256').update(setupToken).digest('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    staff.setupInvitationTokenHash = setupTokenHash;
    staff.setupInvitationExpiresAt = expires;
    await staff.save();

    const emailResult = await emailService.execute({
      template: 'ADVISOR_INVITATION',
      email: staff.email,
      name: staff.fullName,
      token: setupToken
    });

    if (!emailResult.success) {
      staff.setupInvitationTokenHash = undefined;
      staff.setupInvitationExpiresAt = undefined;
      await staff.save();
      return errorResponse(res, 'Could not send the advisor invitation email. Please try again.', 502);
    }

    return successResponse(res, { fullName: staff.fullName }, 'Advisor invitation sent successfully', 201);
  } catch (err) { next(err) }
};

exports.update = async (req, res, next) => {
  try {
    const advisor = await Advisor.findByIdAndUpdate(req.params.id, req.body, { new: true });
    return successResponse(res, advisor, 'Updated successfully');
  } catch (err) { next(err) }
};

// Req 12: Remove an Advisor -> http://localhost:4000/api/advisors/:id

// Req. 12, 13
exports.remove = async (req, res, next) => {
  try {
    const advisor = await Advisor.findById(req.params.id).populate('user');
    if (!advisor) return errorResponse(res, 'Advisor not found', 404);

    const userEmail = advisor.user.email;
    const userName = advisor.user.fullName;

    const now = new Date();
    const assignedStudents = await Student.find({ advisor: advisor._id });
    for (const student of assignedStudents) {
      const history = student.advisorHistory || [];
      const currentAssignment = history.find((assignment) => (
        !assignment.removedAt && assignment.advisor?.equals(advisor._id)
      ));
      const assignedAt = student.currentAdvisorAssignedAt
        || currentAssignment?.assignedAt
        || student.createdAt
        || now;

      if (currentAssignment) {
        currentAssignment.assignedAt ||= assignedAt;
        currentAssignment.removedAt = now;
      } else {
        history.push({
          advisor: advisor._id,
          assignedAt,
          removedAt: now
        });
      }

      student.advisor = null;
      student.currentAdvisorAssignedAt = undefined;
      student.advisorHistory = history;
      await student.save();
    }

    // Soft remove the advisor profile and deactivate its linked user.
    await Advisor.updateOne({ _id: req.params.id }, { status: 'REMOVED' });
    await User.updateOne({ _id: advisor.user._id }, { status: 'INACTIVE' });

    // Notify the advisor
    await emailService.execute({
      template: 'ADVISOR_REMOVED',
      email: userEmail,
      name: userName
    });

    return successResponse(res, { id: req.params.id }, 'Removed successfully');
  } catch (err) { next(err) }
};

// Req. 11
exports.lookup = async (req, res, next) => {
  try {
    const { email } = req.query;
    if (!email) return errorResponse(res, 'Email query parameter is required', 400);
    const user = await User.findOne({ email }).select('fullName');
    if (user) return successResponse(res, { fullName: user.fullName }, 'User found');
    // Req. 11 — a registered staff member who has no account yet is shown by the registry name.
    const staff = await RegisteredStaff.findOne({ email: String(email).trim().toLowerCase() }).select('fullName');
    if (!staff) return errorResponse(res, 'User not found', 404);
    return successResponse(res, { fullName: staff.fullName }, 'User found');
  } catch (err) { next(err) }
};

// Requirement 50 - view a list of advising students

// Req. 50
// Open requests per student, for the advisor list's "Pending request" filter (Req. 52): the request types a student has
// that still wait for a decision. Returns Map<studentObjectId, string[]>.
const openRequestTypesByStudent = async () => {
  const SlotChangeRequest = require('../models/SlotChangeRequest');
  const ExitExamRequest = require('../models/ExitExamRequest');
  const sources = [
    ['SLOT_CHANGE', SlotChangeRequest, 'Pending'],
    ['EXTRA_HOURS', ExtraHoursRequest, 'PENDING'],
    ['EXIT_EXAM', ExitExamRequest, 'PENDING'],
    ['COURSE_REMOVAL', MandatoryCourseRemovalRequest, 'PENDING'],
  ];
  const map = new Map();
  await Promise.all(sources.map(async ([type, Model, status]) => {
    const rows = await Model.find({ status }).select('student').lean();
    rows.forEach((r) => {
      const key = String(r.student);
      if (!map.has(key)) map.set(key, new Set());
      map.get(key).add(type);
    });
  }));
  return map;
};

exports.getAllAdvising = async (req, res, next) => {
  try {
    // Deactivated student accounts are not listed for advisors and coordinators (same as the search).
    const allAdvising = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' })
    .populate({
        path: 'user',
        select: 'fullName email',
      })
      .populate({path: 'advisor', populate: {
        path: 'user',
        select: 'fullName'
      }}).lean();
    const openRequests = await openRequestTypesByStudent();
    const data = allAdvising.map(student => {
      let advisorName = 'Unassigned';
      if (student.advisor && student.advisor.user && student.advisor.user.fullName) {
        advisorName = student.advisor.user.fullName;
      }
      return {
        studentID: student.studentId,
        studentName: student.user ? student.user.fullName: 'N/A',
        gucEmail: student.user ? student.user.email: 'N/A',
        major: student.major || '',
        advisor: advisorName,
        advisorId: student.advisor ? String(student.advisor._id) : null,
        advisingReason: student.advisingReason || '',
        academicStanding: student.academicStanding || '',
        pendingRequestTypes: [...(openRequests.get(String(student._id)) || [])],
        workflow: student.workflowStatus || 'Not Started',
        blocking: student.blockingStep || 'None',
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
        major: student.major || '',
        advisor: advisorName,
        workflow: student.workflowStatus || 'Not Started',
        blocking: student.blockingStep || 'None',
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

// Req 52 - Filter advising students by Advisor, Major, Advising Reason, Schedule Status, & Pending Requests
exports.filterAdvisingStudents = async (req, res, next) => {
  try {
    const { advisor, major, advisingReason, scheduleStatus, pendingRequestType } = req.query;

    const queryFilter = {
      studentType: 'ADVISING',
      enrollmentStatus: 'ACTIVE', // deactivated accounts are not listed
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
      queryFilter.workflowStatus = scheduleStatus;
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
      const workflowStatus = student.workflowStatus || 'Not Started';

      return {
        studentID: student.studentId,
        studentName: student.user ? student.user.fullName : 'N/A',
        gucEmail: student.user ? student.user.email : 'N/A',
        major: student.major,
        advisor: advisorName,
        workflow: workflowStatus,
        blocking: student.blockingStep || 'None',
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
      currentSemester: student.currentSemester,
      studyGroup: student.studyGroup || 'N/A',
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
// Req 54 - View Student Academic History

// Req 4 / 54 - View Student Academic History (Advisor Controller)
exports.getStudentAcademicHistory = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;

    if (!studentIdentifier) {
      return res.status(400).json({
        success: false,
        message: 'Student identifier (studentId or Mongo ID) is required',
      });
    }

    // 1. Find Student
    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery)
      .populate({ path: 'user', select: 'fullName email status role' })
      .populate({
        path: 'advisor',
        populate: { path: 'user', select: 'fullName email' },
      });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student record not found',
      });
    }

    // 2. Authorization Rules Check:
    // Target student MUST be an ADVISING student
    if (student.studentType !== 'ADVISING') {
      return res.status(403).json({
        success: false,
        message: 'Academic history is accessible for advising students only',
      });
    }

    const loggedInUserId = (req.user._id || req.user.id).toString();
    const studentUserId = student.user ? student.user._id.toString() : '';

    if (req.user.role === 'STUDENT') {
      if (loggedInUserId !== studentUserId) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Students are only allowed to view their own academic history',
        });
      }
    } else if (!['ADVISOR', 'COORDINATOR', 'ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Unauthorized access to student academic history',
      });
    }

    // 3. Fetch All Academic Records for this student
    const records = await AcademicRecord.find({ student: student._id })
      .populate('course')
      .lean();

    const completedCourses = [];
    const completedCourseIds = new Set();
    let completedHours = 0;

    records.forEach((rec) => {
      if (!rec.course || !['COMPLETED', 'FAILED', 'UNATTENDED'].includes(rec.status)) return;
      const courseData = {
        courseCode: rec.course.courseCode,
        courseName: rec.course.courseName,
        creditHours: rec.course.creditHours || 0,
        courseType: rec.course.courseType,
      };
      completedCourses.push({
        ...courseData,
        grade: rec.grade || (rec.status === 'FAILED' ? 'F' : rec.status === 'UNATTENDED' ? 'FA' : 'P'),
        semesterTaken: rec.semester,
        academicYear: rec.academicYear,
        termSeason: rec.termSeason,
      });
      if (rec.status === 'COMPLETED' && !['F', 'FF', 'FA'].includes(rec.grade)) {
        completedCourseIds.add(rec.course._id.toString());
        completedHours += rec.course.creditHours || 0;
      }
    });

    // 4. Current courses: from latest processed/completed schedule (grades "-")
    let currentCourses = [];
    let latestProcessed = await ProcessedSchedule.findOne(await currentScheduleFilter(student._id))
      .sort({ updatedAt: -1, createdAt: -1 })
      .lean();
    // Reqs. 16, 17: a schedule not processed by the advising deadline gives the student no current courses.
    if (req.user?.role === 'STUDENT' && await require('../utils/scheduleVisibility').isHiddenFromStudent(latestProcessed)) {
      latestProcessed = null;
    }
    if (latestProcessed && Array.isArray(latestProcessed.slots) && latestProcessed.slots.length > 0) {
      const seen = new Set();
      latestProcessed.slots.forEach((slot) => {
        const code = slot && slot.courseCode;
        if (!code || seen.has(code)) return;
        seen.add(code);
        currentCourses.push({
          courseCode: code,
          courseName: slot.courseName || code,
          creditHours: 0,
          grade: '-',
          semester: student.currentSemester || null,
        });
      });
      const codes = currentCourses.map((x) => x.courseCode);
      if (codes.length) {
        const currentCourseDocs = await Course.find({ courseCode: { $in: codes } })
          .select('courseCode courseName creditHours courseType')
          .lean();
        const byCode = new Map(currentCourseDocs.map((x) => [x.courseCode, x]));
        currentCourses = currentCourses.map((x) => {
          const doc = byCode.get(x.courseCode);
          return doc
            ? { ...x, courseName: doc.courseName || x.courseName, creditHours: doc.creditHours || 0, courseType: doc.courseType }
            : x;
        });
      }
    } else {
      currentCourses = records
        .filter((rec) => rec.status === 'CURRENT' && rec.course)
        .map((rec) => ({
          courseCode: rec.course.courseCode,
          courseName: rec.course.courseName,
          creditHours: rec.course.creditHours || 0,
          courseType: rec.course.courseType,
          grade: '-',
          semester: rec.semester || student.currentSemester || null,
          academicYear: rec.academicYear,
          termSeason: rec.termSeason,
        }));
    }

    // 5. Remaining courses: every course in the student's entire curriculum
    // (faculty + major, or BOTH) that has not been passed yet. Failed/unattended
    // courses are included automatically because they are not in completedCourseIds.
    // Courses the student is currently enrolled in are excluded.
    const eligibleCourses = await Course.find({
      faculty: student.faculty,
      major: { $in: [student.major, 'BOTH'] },
    }).lean();

    const currentCourseCodeSet = new Set(currentCourses.map((c) => c.courseCode));
    const firstRecommendedSemester = (c) => {
      const sems = (Array.isArray(c.recommendedSemester) ? c.recommendedSemester : []).map(Number).filter(Number.isFinite);
      return sems.length ? Math.min(...sems) : 99;
    };

    const remainingCourses = eligibleCourses
      .filter((c) => !completedCourseIds.has(c._id.toString()) && !currentCourseCodeSet.has(c.courseCode))
      .sort((x, y) => firstRecommendedSemester(x) - firstRecommendedSemester(y) || String(x.courseCode).localeCompare(String(y.courseCode)))
      .map((c) => ({
        courseCode: c.courseCode,
        courseName: c.courseName,
        creditHours: c.creditHours || 0,
        prerequisites: c.prerequisites || [],
        offeringSeason: c.offeringSeason || [],
        recommendedSemester: c.recommendedSemester || [],
      }));

    // 6. Group completed courses by academic year and transcript slots for UI
    const normYear = (y) => String(y || '').replace(/\//g, '-');
    const yearParts = (y) => {
      const n = normYear(y);
      const m = n.match(/^(\d{4})-(\d{4})$/);
      return m ? { start: m[1], end: m[2] } : { start: n, end: n };
    };
    const transcriptLabels = (y) => {
      const { start, end } = yearParts(y);
      return [
        { key: 'winter', label: `Winter ${start}` },
        { key: 'springMakeup', label: `Spring ${end} Makeup` },
        { key: 'spring', label: `Spring ${end}` },
        { key: 'summerRound1', label: `Summer ${end} Round 1` },
        { key: 'summerRound2', label: `Summer ${end} Round 2` },
        { key: 'summerSeptemberMakeup', label: `Summer ${end} September Makeup` },
      ];
    };
    const slotForRecord = (rec) => {
      const v = String(rec.termSeason || '').toUpperCase();
      if (v === 'WINTER') return 'winter';
      if (v === 'SPRING') return 'spring';
      if (v === 'FIRST_MAKEUP') return 'springMakeup';
      if (v === 'SECOND_MAKEUP') return 'summerSeptemberMakeup';
      if (v === 'SUMMER') return 'summerRound1';
      return 'winter';
    };
    const gradePoints = { 'A+': 0.7, A: 1.0, 'A-': 1.3, 'B+': 1.7, B: 2.0, 'B-': 2.3, 'C+': 2.7, C: 3.0, 'C-': 3.3, 'D+': 3.7, D: 4.0, F: 5.0, FF: 5.0, FA: 5.0 };
    const completedByYearMap = new Map();
    completedCourses.forEach((x) => {
      const year = normYear(x.academicYear) || 'Unknown';
      if (!completedByYearMap.has(year)) {
        const slots = {};
        transcriptLabels(year).forEach((s) => { slots[s.key] = { label: s.label, courses: [] }; });
        completedByYearMap.set(year, { academicYear: year, slots });
      }
      const bucket = completedByYearMap.get(year);
      const key = slotForRecord(x);
      if (!bucket.slots[key]) bucket.slots[key] = { label: key, courses: [] };
      bucket.slots[key].courses.push(x);
    });
    const calcTotals = (courses) => {
      let attempted = 0, earned = 0, qp = 0, graded = 0;
      (courses || []).forEach((c) => {
        const hrs = Number(c.creditHours) || 0;
        attempted += hrs;
        if (c.grade !== 'F' && c.grade !== 'FF' && c.grade !== 'FA') earned += hrs;
        const gp = gradePoints[c.grade];
        if (gp !== undefined) { qp += gp * hrs; graded += hrs; }
      });
      return {
        totalCreditsAttempted: attempted,
        totalCreditsEarned: earned,
        gpa: graded > 0 ? Number((qp / graded).toFixed(2)) : 0,
      };
    };

    const completedByYear = Array.from(completedByYearMap.values())
      .sort((a, b) => String(b.academicYear).localeCompare(String(a.academicYear)))
      .map((y) => ({
        academicYear: y.academicYear,
        transcripts: transcriptLabels(y.academicYear).map((s) => {
          const slot = y.slots[s.key] || { label: s.label, courses: [] };
          return { ...slot, key: s.key, label: s.label, totals: calcTotals(slot.courses || []) };
        }),
      }));

    // Totals (GPA/credit hours) for transcript summary
    let totalCreditsAttempted = 0;
    let totalCreditsEarned = 0;
    let qualityPoints = 0;
    let gradedCredits = 0;
    completedCourses.forEach((c) => {
      const hrs = Number(c.creditHours) || 0;
      totalCreditsAttempted += hrs;
      if (c.grade !== 'F' && c.grade !== 'FF') totalCreditsEarned += hrs;
      const gp = gradePoints[c.grade];
      if (gp !== undefined) { qualityPoints += gp * hrs; gradedCredits += hrs; }
    });
    const calculatedGPA = gradedCredits > 0 ? Number((qualityPoints / gradedCredits).toFixed(2)) : (student.gpa || 0);

    // 7. Structure Output
    const advisorName =
      student.advisor && student.advisor.user && student.advisor.user.fullName
        ? student.advisor.user.fullName
        : 'Unassigned';

    return res.status(200).json({
      success: true,
      data: {
        summary: {
          studentId: student.studentId,
          studentName: student.user ? student.user.fullName : 'N/A',
          gucEmail: student.user ? student.user.email : 'N/A',
          major: student.major,
          advisor: advisorName,
          gpa: student.gpa || 0,
          cumulativeGPA: calculatedGPA,
          completedHours: completedHours,
          totalCreditsAttempted,
          totalCreditsEarned,
          currentSemester: student.currentSemester || 1,
          studyGroup: student.studyGroup || null,
        },
        completedCourses,
        completedByYear,
        currentCourses,
        remainingCourses,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Req 55 - View Academic Year Transcript
exports.getStudentTranscriptByYear = async (req, res, next) => {
  try {
    const { studentIdentifier, academicYear } = req.params;
    const transcriptData = await buildTranscriptData(studentIdentifier, academicYear, req.user);

    return res.status(200).json({
      success: true,
      data: transcriptData,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

// Req 56 - Download Transcript as PDF
exports.downloadStudentTranscriptPDF = async (req, res, next) => {
  try {
    const { studentIdentifier, academicYear } = req.params;

    // Build common transcript data
    const transcriptData = await buildTranscriptData(studentIdentifier, academicYear, req.user);

    // Set PDF attachment response headers
    const filename = `Transcript_${transcriptData.studentDetails.studentId}_${academicYear}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    // Stream PDF directly to HTTP response
    createTranscriptPDF(transcriptData, res);
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

// Req 58 - View Advising Student's Submitted Scheduling Preferences
exports.getStudentSchedulingPreferences = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;

    if (!studentIdentifier) {
      return res.status(400).json({
        success: false,
        message: 'Student identifier is required',
      });
    }

    // Find Student
    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery)
      .populate({ path: 'user', select: 'fullName email' })
      .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found',
      });
    }

    // Fetch Latest Submitted Preference Record for Student
    const preferenceRecord = await SchedulingPreference.findOne({
      student: student._id,
      status: { $in: ['ACTIVE', 'SUBMITTED'] },
    })
      .sort({ updatedAt: -1 }) // Get most recently updated submission
      .lean();

    // Construct Standardized Response Payload
    const advisorName = student.advisor?.user?.fullName || 'Unassigned';

    // Fallback response when student has submitted NO preferences
    if (!preferenceRecord) {
      return res.status(200).json({
        success: true,
        message: 'No scheduling preferences submitted by this student. Schedule can be created/updated using standard academic rules.',
        data: {
          studentDetails: {
            studentId: student.studentId,
            studentName: student.user ? student.user.fullName : 'N/A',
            major: student.major,
            faculty: student.faculty,
            advisor: advisorName,
          },
          hasSubmittedPreferences: false,
          preferences: null,
          lastUpdated: null,
        },
      });
    }

    // Also check seed fallback if the existing DB document was seeded before all fields were mapped
    let seedFallback = null;
    try {
      const seedPrefs = require('../seed/data/schedulingPreferences.json');
      const studentEmail = (student.user?.email || '').toLowerCase();
      if (studentEmail) {
        seedFallback = seedPrefs.find((sp) => (sp.studentEmail || '').toLowerCase() === studentEmail) || null;
      }
    } catch (_) {
      seedFallback = null;
    }

    const pickArr = (primary, metaVal, fallbackVal) => {
      if (Array.isArray(primary) && primary.length > 0) return primary;
      if (Array.isArray(metaVal) && metaVal.length > 0) return metaVal;
      if (Array.isArray(fallbackVal) && fallbackVal.length > 0) return fallbackVal;
      return [];
    };

    const priorityOrder = pickArr(
      preferenceRecord.priorityOrder,
      preferenceRecord.metadata?.priorityOrder || preferenceRecord.metadata?.priorities,
      seedFallback?.priorityOrder || seedFallback?.metadata?.priorityOrder
    );

    const resolvedNotes =
      preferenceRecord.notes ||
      preferenceRecord.metadata?.notes ||
      seedFallback?.notes ||
      seedFallback?.metadata?.notes ||
      '';

    return res.status(200).json({
      success: true,
      data: {
        studentDetails: {
          studentId: student.studentId,
          studentName: student.user ? student.user.fullName : 'N/A',
          major: student.major,
          faculty: student.faculty,
          advisor: advisorName,
        },
        hasSubmittedPreferences: true,
        lastUpdated: preferenceRecord.updatedAt,
        preferences: {
          preferredDaysOff: pickArr(
            preferenceRecord.preferredDaysOff,
            preferenceRecord.metadata?.preferredDaysOff,
            seedFallback?.preferredDaysOff
          ),
          preferredDaysToAttend: pickArr(
            preferenceRecord.preferredDaysToAttend,
            preferenceRecord.metadata?.preferredDaysToAttend,
            seedFallback?.preferredDaysToAttend
          ),
          avoidedDays: pickArr(
            preferenceRecord.avoidedDays,
            preferenceRecord.metadata?.avoidedDays,
            seedFallback?.avoidedDays
          ),
          preferredTimeSlots: pickArr(
            preferenceRecord.preferredTimeSlots,
            preferenceRecord.metadata?.preferredTimeSlots,
            seedFallback?.preferredTimeSlots
          ),
          avoidedTimeRanges: pickArr(
            preferenceRecord.avoidedTimeRanges,
            preferenceRecord.metadata?.avoidedTimeRanges,
            seedFallback?.avoidedTimeRanges
          ),
          preferredGroups: pickArr(
            preferenceRecord.preferredGroups,
            preferenceRecord.metadata?.preferredGroups,
            seedFallback?.preferredGroups
          ),
          priorityOrder,
          notes: resolvedNotes,
          status: preferenceRecord.status,
          rawMetadata: preferenceRecord.metadata || {},
        },
        advisingGuidance:
          'Preferences should be satisfied when feasible, but preserving prerequisite, capacity, and academic rules takes precedence.',
      },
    });
  } catch (error) {
    next(error);
  }
};

// Req 61 - View Advising Student's Failed & Unattended Courses as Mandatory Candidates
exports.getMandatoryCourseCandidates = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    // Reqs. 16, 17 — a removal request still pending at the advising deadline shows as expired.
    await require('../services/removalRequestExpiryService').expirePastDeadlineRemovalRequests();

    if (!studentIdentifier) {
      return res.status(400).json({
        success: false,
        message: 'Student identifier is required',
      });
    }

    // 1. Locate Student
    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    // The student and the active term do not depend on each other.
    const [student, activeTermDoc] = await Promise.all([
      Student.findOne(lookupQuery)
        .populate('user', 'fullName email')
        .lean(),
      AcademicTerm.findOne({ status: 'ACTIVE' }).sort({ termStart: -1 }).lean(),
    ]);

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found',
      });
    }

    // 2-5. Fetch Draft, Removals, Records, Curriculum, Published Offerings and the removal history in parallel
    const offeringFilter = { publicationStatus: 'published' };
    if (activeTermDoc) {
      offeringFilter.term = activeTermDoc._id;
    }

    const [draft, approvedRemovals, academicRecords, curriculumCourses, publishedOfferings, removalByCourse] = await Promise.all([
      DraftSchedule.findOne({ student: student._id }).lean(),
      // The removed courses' details come with the removals, so no second query is needed for them.
      MandatoryCourseRemovalRequest.find({
        student: student._id,
        status: 'APPROVED',
        restoredAt: null,
      }).populate('course', 'courseCode courseName creditHours').lean(),
      AcademicRecord.find({ student: student._id })
        .populate('course')
        .lean(),
      Course.find({
        status: 'ACTIVE',
        faculty: student.faculty,
        major: { $in: [student.major, 'BOTH'] },
        courseType: { $in: advisingService.MANDATORY_COURSE_TYPES },
      }).lean(),
      CourseOffering.find(offeringFilter).populate('course', 'courseCode status').lean(),
      advisingService.getRemovalStatusByCourse(student._id),
    ]);

    const offeredCourseCodes = new Set(
      (publishedOfferings || [])
        .filter((off) => off.course && off.course.status !== 'INACTIVE')
        .map((off) => off.course.courseCode)
    );
    const hasPublishedOfferings = offeredCourseCodes.size > 0;
    const coursesInDraft = new Set();

    const excludedCourseIds = new Set();
    approvedRemovals.forEach((removal) => {
      if (removal.course) {
        excludedCourseIds.add((removal.course._id || removal.course).toString());
      } else if (removal.metadata?.courseId) {
        excludedCourseIds.add(removal.metadata.courseId.toString());
      }
    });

    // Prerequisites not completed yet (Req. 63, 71): such a course cannot be taken this term, so the builder lists it
    // with what it needs, without an add button, and does not count it as required.
    const completedCodes = advisingService.completedCodesOf(academicRecords);
    const failedCourses = [];
    const attemptedOrCurrentCourseIds = new Set();

    academicRecords.forEach((record) => {
      if (!record.course) return;

      const courseIdStr = record.course._id.toString();
      // Req. 61: a course recorded as UNATTENDED was not attended, so it stays a mandatory candidate.
      if (record.status !== 'UNATTENDED') attemptedOrCurrentCourseIds.add(courseIdStr);

      const isFailed =
        record.status === 'FAILED' || record.grade === 'F' || record.grade === 'FF';

      // If failed, offered in current term, and NOT excluded by an approved removal
      const isFailedOffered = !hasPublishedOfferings || offeredCourseCodes.has(record.course.courseCode);
      if (isFailed && isFailedOffered && !excludedCourseIds.has(courseIdStr) && !coursesInDraft.has(record.course.courseCode)) {
        failedCourses.push({
          courseId: record.course._id,
          courseCode: record.course.courseCode,
          courseName: record.course.courseName,
          creditHours: record.course.creditHours,
          failedSemester: record.semester,
          grade: record.grade || 'F',
          unmetPrerequisites: advisingService.unmetPrerequisitesOf(record.course, completedCodes),
          reason: 'Failed in previous semester',
        });
      }
    });

    const unattendedCourses = [];

    curriculumCourses.forEach((course) => {
      const courseIdStr = course._id.toString();
      const semList = course.recommendedSemester || course.recommendedSemesters || [];
      const isForStudentSemester = semList.length === 0 || semList.some((sem) => sem <= (student.currentSemester || 1));

      // Unattended = core curriculum course up to current semester, offered in current term, not attempted, not removed
      const isUnattendedOffered = !hasPublishedOfferings || offeredCourseCodes.has(course.courseCode);
      if (
        isForStudentSemester &&
        isUnattendedOffered &&
        !attemptedOrCurrentCourseIds.has(courseIdStr) &&
        !excludedCourseIds.has(courseIdStr) &&
        !coursesInDraft.has(course.courseCode)
      ) {
        unattendedCourses.push({
          courseId: course._id,
          courseCode: course.courseCode,
          courseName: course.courseName,
          creditHours: course.creditHours,
          recommendedSemesters: semList,
          semester: semList[0] || student.currentSemester || 1,
          prerequisites: course.prerequisites || [],
          offeringSeason: course.offeringSeason || [],
          unmetPrerequisites: advisingService.unmetPrerequisitesOf(course, completedCodes),
          reason: 'Required core course not yet attended',
        });
      }
    });

    // Reqs. 64, 69 — each listed course carries its latest removal request (pending or rejected),
    // and approved removals are returned separately so the builder can keep them in the list.
    [...failedCourses, ...unattendedCourses].forEach((c) => {
      c.removal = removalByCourse.get(String(c.courseId)) || null;
    });
    const removedCourseDocs = [
      ...new Map(
        approvedRemovals.filter((r) => r.course && r.course._id).map((r) => [String(r.course._id), r.course])
      ).values(),
    ];
    const failedCourseIds = new Set(
      academicRecords
        .filter((r) => r.course && (r.status === 'FAILED' || r.grade === 'F' || r.grade === 'FF'))
        .map((r) => r.course._id.toString())
    );
    const removedCourses = removedCourseDocs.map((c) => ({
      courseId: c._id,
      courseCode: c.courseCode,
      courseName: c.courseName,
      creditHours: c.creditHours,
      reason: failedCourseIds.has(c._id.toString()) ? 'Failed in previous semester' : 'Required core course not yet attended',
      removal: removalByCourse.get(c._id.toString()) || null,
    }));

    // 6. Build Response Payload
    const advisorName = student.advisor?.user?.fullName || 'Unassigned';

    return res.status(200).json({
      success: true,
      data: {
        studentDetails: {
          studentId: student.studentId,
          studentName: student.user ? student.user.fullName : 'N/A',
          major: student.major,
          faculty: student.faculty,
          advisor: advisorName,
          currentSemester: student.currentSemester,
        },
        summary: {
          totalFailedCandidates: failedCourses.length,
          totalUnattendedCandidates: unattendedCourses.length,
          totalApprovedRemovalsCount: approvedRemovals.length,
        },
        mandatoryCandidates: {
          failedCourses,
          unattendedCourses,
        },
        removedCourses,
        // Codes of every course the student failed, so the builder can label a draft course that is
        // marked mandatory (but is not a listed candidate) as Failed or Unattended.
        failedCourseCodes: [
          ...new Set(
            academicRecords
              .filter((r) => r.course && (r.status === 'FAILED' || r.grade === 'F' || r.grade === 'FF'))
              .map((r) => r.course.courseCode)
          ),
        ],
      },
    });
  } catch (error) {
    next(error);
  }
};

// Req. 62
exports.createDraftSchedule = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const { term } = req.body;

    if (!studentIdentifier) {
      return res.status(400).json({ success: false, message: 'Student identifier is required' });
    }
    if (!term) {
      return res.status(400).json({ success: false, message: 'Term is required in the request body' });
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    setWorkflowStatus(student, 'Draft');
    student.blockingStep = 'Draft under revision by advisor';
    student.statusUpdatedAt = new Date();
    await student.save();

    const preferenceRecord = await SchedulingPreference.findOne({
      student: student._id,
      status: { $in: ['ACTIVE', 'SUBMITTED'] },
    })
    .sort({ updatedAt: -1 })
    .lean();

    const draft = await DraftSchedule.findOneAndUpdate(
      { student: student._id, term: term },
      {
        $setOnInsert: {
          slots: [],
          status: 'Draft'
        }
      },
      { upsert: true, new: true }
    );

    // Courses the student already paid for (or deferred) as extra hours start in the new draft.
    const synced = await advisingService.syncPurchasedCourses(student._id, term);

    const responseData = {
      draft: synced.draft || draft,
      studentDetails: {
        studentId: student.studentId,
        fullName: student.user ? student.user.fullName : 'N/A',
        workflowStatus: student.workflowStatus,
        blockingStep: student.blockingStep,
      },
      preferences: preferenceRecord ? {
        hasSubmittedPreferences: true,
        lastUpdated: preferenceRecord.updatedAt,
        preferredDaysOff: preferenceRecord.preferredDaysOff || [],
        preferredTimeSlots: preferenceRecord.preferredTimeSlots || [],
        priorityOrder: preferenceRecord.metadata?.priorityOrder || ['Preferred Days Off', 'Preferred Time Slots'],
        notes: preferenceRecord.metadata?.notes || 'None',
      } : {
        hasSubmittedPreferences: false,
        message: 'No scheduling preferences submitted by this student.',
        preferences: null,
      }
    };

    return successResponse(res, responseData, 'Draft schedule initialized successfully');
  } catch (error) {
    next(error);
  }
};

// Req. 63
exports.addMandatoryCourses = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.body?.term || req.body?.academicTerm || req.query?.term || req.query?.academicTerm;
    let slotIds = req.body?.slotIds;
    if (!slotIds || !Array.isArray(slotIds) || slotIds.length === 0) {
      const singleId = req.body?.slotId || req.body?.lectureSlotId || req.body?.tutorialSlotId || req.body?.labSlotId;
      if (singleId) slotIds = [singleId];
    }

    if (!studentIdentifier) return errorResponse(res, 'Student identifier is required', 400);
    if (!term) return errorResponse(res, 'Term is required', 400);
    if (!slotIds || !Array.isArray(slotIds) || slotIds.length === 0) {
      return errorResponse(res, 'At least one slot ID must be provided', 400);
    }

    // 1. Locate Student
    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery);
    if (!student) return errorResponse(res, 'Advising student not found', 404);

    const approvedRemovals = await MandatoryCourseRemovalRequest.find({
      student: student._id,
      status: 'APPROVED',
      restoredAt: null,
    }).select('course').lean();
    const blockedCourseIds = new Set(
      approvedRemovals.map((r) => r.course?.toString()).filter(Boolean)
    );

    // 2. Retrieve/Create Draft Schedule
    const draft = await DraftSchedule.findOneAndUpdate(
      { student: student._id, term: term },
      { $setOnInsert: { slots: [], status: 'Draft' } },
      { upsert: true, new: true }
    );

    // 3. Calculate Credit Hour Allowance
    const allowance = advisingService.calculateCreditHourAllowance(student);

    // 4. Calculate Current Credit Hours in Draft
    let currentHours = 0;
    if (draft.slots && draft.slots.length > 0) {
      const uniqueCoursesInDraft = [...new Set(draft.slots.map(s => s.courseCode))];
      const courses = await Course.find({ courseCode: { $in: uniqueCoursesInDraft } });
      const courseMap = Object.fromEntries(courses.map(c => [c.courseCode, c.creditHours]));
      
      currentHours = Object.values(courseMap).reduce((sum, hrs) => sum + hrs, 0);
    }

    // 5. Validate New Slots and Calculate Additional Hours
    const slotsToAdd = [];
    let additionalHours = 0;
    const coursesToAdd = new Set();

    for (const slotId of slotIds) {
      const slot = await CourseSlot.findById(slotId).populate({
        path: 'offering',
        populate: { path: 'course' }
      });

      if (!slot) return errorResponse(res, `Course slot ${slotId} not found`, 404);
      if (slot.offering?.publicationStatus !== 'published') {
        return errorResponse(res, `Cannot add slot for ${slot.offering?.course?.courseCode || 'course'}: Course offering is not published`, 400);
      }
      if (slot.assignedCount >= slot.maxCapacity) {
        return errorResponse(res, `Slot ${slot.groupNumber} for ${slot.offering.course.courseCode} is full`, 400);
      }
      
      if (blockedCourseIds.has(slot.offering.course._id.toString())) {
        return errorResponse(
          res,
          `Course ${slot.offering.course.courseCode} has an approved removal request and cannot be re-added to this schedule.`,
          400
        );
      }
      const course = slot.offering.course;
      if (!coursesToAdd.has(course._id.toString())) {
        coursesToAdd.add(course._id.toString());
        additionalHours += course.creditHours || 0;
      }

      slotsToAdd.push({
        courseCode: course.courseCode,
        courseName: course.courseName,
        componentType: slot.type,
        groupNumber: slot.groupNumber,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        instructor: slot.offering.instructors?.[0] || 'TBA'
      });
    }

    // 6. Final Allowance Check
    if (currentHours + additionalHours > allowance) {
      return errorResponse(res, `Credit hour allowance exceeded. Allowed: ${allowance}, Requested: ${currentHours + additionalHours}`, 400);
    }

    // 7. Commit Changes (Update DraftSchedule)
    const updatedDraft = await DraftSchedule.findByIdAndUpdate(
      draft._id,
      { $push: { slots: { $each: slotsToAdd } } },
      { new: true }
    );

    // Update student workflow status to Draft if not yet started
    if (student.workflowStatus === 'Not Started' || !student.workflowStatus) {
      setWorkflowStatus(student, 'Draft');
      student.blockingStep = 'Draft under revision by advisor';
      await student.save();
    }

    return successResponse(res, {
      draft: updatedDraft,
      workflowStatus: student.workflowStatus,
      remainingAllowance: allowance - (currentHours + additionalHours)
    }, 'Mandatory courses added successfully');
  } catch (error) {
    next(error);
  }
};

//Might change it later once the ta answers my email - Carol

// Req. 60
exports.addBachelorProject = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const { term } = req.body;

    if (!term) return errorResponse(res, 'Term is required', 400);
    // Req. 60 — the project can only be taken in a Winter or Spring term.
    if (!/^(Winter|Spring)/i.test(String(term).trim())) {
      const termDoc = mongoose.Types.ObjectId.isValid(term) ? await AcademicTerm.findById(term).select('name').lean() : null;
      if (!termDoc || !/^(Winter|Spring)/i.test(termDoc.name)) {
        return errorResponse(res, 'The bachelor project can only be added in a Winter or Spring term', 400);
      }
    }

    // ---- Student lookup (restored) ----
    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery);
    if (!student) return errorResponse(res, 'Student not found', 404);

    // ---- Eligibility check (restored) ----
    const isEligible = await advisingService.checkBachelorProjectEligibility(student);
    if (!isEligible) {
      return errorResponse(res, 'Student is not eligible for the bachelor project', 403);
    }

    // ---- Draft lookup ----
    const draft = await DraftSchedule.findOne({ student: student._id, term: term });
    if (!draft) {
      return errorResponse(res, 'No draft schedule found for this term. Please create one first.', 404);
    }

    // ---- Bachelor-project constraints ----
    const validation = await advisingService.validateBachelorProjectConstraints(draft.slots);
    if (!validation.valid) return errorResponse(res, validation.message, 400);

    // ---- Duplicate guard on BOTH arrays ----
    const alreadyInSlots = (draft.slots || []).some(
      (s) => (s.courseCode || '').toUpperCase() === 'BACH801'
    );
    const alreadyInCourses = (draft.courses || []).some((c) => {
      const code = (c.course?.courseCode || c.courseCode || '').toUpperCase();
      return code === 'BACH801';
    });
    if (alreadyInSlots || alreadyInCourses) {
      return errorResponse(res, 'Bachelor project is already added to this schedule', 400);
    }

    // ---- Look up the BACH801 catalogue entry so courses[] has a real ObjectId ----
    const bachCourse = await Course.findOne({ courseCode: 'BACH801' });

    const projectSlot = {
      courseCode: 'BACH801',
      courseName: 'Bachelor Project',
      componentType: 'bachelor project',
      groupNumber: 'N/A',
      day: 'N/A',
      startTime: 'N/A',
      endTime: 'N/A',
      room: 'N/A',
      instructor: 'TBA',
    };

    draft.slots.push(projectSlot);

    if (bachCourse) {
      draft.courses.push({
        course: bachCourse._id,
        courseCode: bachCourse.courseCode,
        courseName: bachCourse.courseName,
        creditHours: bachCourse.creditHours || 8,
        isMandatory: true,
      });
    }

    await draft.save();

    // Req. 60 — the project itself is the student's normal load (the allowance becomes its hours), so it
    // is not billed. The courses taken with it are extra hours: see advisingService.syncBachelorExtraHours.
    await advisingService.syncBachelorExtraHours(student, draft, undefined, { canRaise: req.user?.role === 'COORDINATOR' });

    if (student.workflowStatus === 'Not Started' || !student.workflowStatus) {
      setWorkflowStatus(student, 'Draft');
      student.blockingStep = 'Draft under revision by advisor';
      await student.save();
    }

    return successResponse(
      res,
      { draft, workflowStatus: student.workflowStatus },
      'Bachelor project added successfully'
    );
  } catch (error) {
    next(error);
  }
};

// Req. 64
exports.requestMandatoryCourseRemoval = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const { courseId, reason } = req.body;

    if (!courseId || !reason) return errorResponse(res, 'Course ID and reason are required', 400);

    const advisor = await Advisor.findOne({ user: req.user._id || req.user.id });
    if (!advisor) return errorResponse(res, 'Advisor profile not found for the current user', 403);

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery);
    if (!student) return errorResponse(res, 'Student not found', 404);

    const reasonCheck = await advisingService.validateRemovalReason(student, reason);
    if (!reasonCheck.valid) return errorResponse(res, reasonCheck.message, 400);

    // Req. 64 — one open request per course. A new request is allowed after a rejection
    // (the course is mandatory again), but not while one is pending or the course is already removed.
    if (!mongoose.Types.ObjectId.isValid(courseId)) return errorResponse(res, 'A valid course ID is required', 400);
    const [pendingRequest, activeRemoval] = await Promise.all([
      MandatoryCourseRemovalRequest.findOne({ student: student._id, course: courseId, status: 'PENDING' }).select('_id').lean(),
      MandatoryCourseRemovalRequest.findOne({ student: student._id, course: courseId, status: 'APPROVED', restoredAt: null }).select('_id').lean(),
    ]);
    if (pendingRequest) return errorResponse(res, 'A removal request for this course is already pending', 409);
    if (activeRemoval) return errorResponse(res, 'This course is already removed from the mandatory courses', 409);

    const removalRequest = await MandatoryCourseRemovalRequest.create({
      student: student._id,
      course: courseId,
      advisor: advisor._id,
      reason: reason,
      status: 'PENDING',
    });
    await advisingService.refreshWorkflowStatus(student);

    // Req. 120 — a pending removal request is coordinator work. Notification
    // failures must never roll back the request.
    try {
      const course = mongoose.Types.ObjectId.isValid(courseId)
        ? await Course.findById(courseId).select('courseCode').lean()
        : null;
      const advisorWithUser = await Advisor.findById(advisor._id).populate('user', 'fullName').lean();
      await notificationService.notifyCoordinators(
        notificationTemplates.coordinatorMandatoryRemovalSubmitted({
          studentId: student.studentId,
          advisorName: advisorWithUser?.user?.fullName || null,
          courseCode: course?.courseCode || String(courseId),
        })
      );
    } catch (notificationError) {
      console.error('[notifications] Coordinator removal dispatch failed:', notificationError.message);
    }

    return successResponse(res, removalRequest, 'Removal request submitted successfully');
  } catch (error) {
    next(error);
  }
};

const findStudentByIdentifier = (identifier) => {
  const query = mongoose.Types.ObjectId.isValid(identifier)
    ? { $or: [{ _id: identifier }, { studentId: identifier }] }
    : { studentId: identifier };
  return Student.findOne(query);
};

// Req. 69 — Coordinator removes a mandatory course directly (stored as an approved removal request)
exports.removeMandatoryCourseDirectly = async (req, res, next) => {
  try {
    const { courseId, note } = req.body || {};
    if (!courseId) return errorResponse(res, 'Course ID is required', 400);
    const student = await findStudentByIdentifier(req.params.studentIdentifier);
    if (!student) return errorResponse(res, 'Student not found', 404);

    const request = await advisingService.removeMandatoryCourseDirectly(student, courseId, req.user?.id, note);
    return successResponse(res, request, 'Mandatory course removed');
  } catch (error) {
    if (error.statusCode) return errorResponse(res, error.message, error.statusCode);
    next(error);
  }
};

// Reqs. 63, 69 — Advisor or Coordinator puts a removed course back on the mandatory list
exports.restoreMandatoryCourse = async (req, res, next) => {
  try {
    const { courseId } = req.body || {};
    if (!courseId) return errorResponse(res, 'Course ID is required', 400);
    const student = await findStudentByIdentifier(req.params.studentIdentifier);
    if (!student) return errorResponse(res, 'Student not found', 404);

    const removal = await advisingService.restoreRemovedMandatoryCourse(student, courseId, req.user?.id);
    return successResponse(res, removal, 'Course is mandatory again');
  } catch (error) {
    if (error.statusCode) return errorResponse(res, error.message, error.statusCode);
    next(error);
  }
};

// Reqs. 59, 60 — Bachelor-project eligibility with the reasons a student is not eligible
exports.getBachelorEligibility = async (req, res, next) => {
  try {
    const student = await findStudentByIdentifier(req.params.studentIdentifier);
    if (!student) return errorResponse(res, 'Student not found', 404);
    const result = await advisingService.getBachelorProjectEligibility(student);
    return successResponse(res, result, 'Bachelor project eligibility');
  } catch (error) {
    next(error);
  }
};

// Req. 60 — Save whether the bachelor project is planned for the draft, and in which term
exports.saveBachelorDecision = async (req, res, next) => {
  try {
    const { term, takeProject, projectTerm } = req.body || {};
    if (!term) return errorResponse(res, 'Term is required', 400);
    if (typeof takeProject !== 'boolean') return errorResponse(res, 'takeProject must be true or false', 400);

    const student = await findStudentByIdentifier(req.params.studentIdentifier);
    if (!student) return errorResponse(res, 'Student not found', 404);

    if (takeProject) {
      const eligibility = await advisingService.getBachelorProjectEligibility(student);
      if (!eligibility.eligible) {
        return errorResponse(res, `Student is not eligible for the bachelor project: ${eligibility.reasons.join('; ')}`, 403);
      }
    }

    const draft = await DraftSchedule.findOne({ student: student._id, term });
    if (!draft) return errorResponse(res, 'No draft schedule found for this term. Please create one first.', 404);
    if (student.workflowStatus === 'Processed') {
      return errorResponse(res, 'Schedule is processed and locked. Reopen the schedule with a reason before making edits.', 400);
    }

    // Req. 60: the project is taken in the draft's term or the term after it (Winter or Spring only).
    const termDoc = mongoose.Types.ObjectId.isValid(draft.term) ? await AcademicTerm.findById(draft.term).select('name').lean() : null;
    const draftTermName = termDoc ? termDoc.name : draft.term;
    if (takeProject) {
      const options = advisingService.bachelorTermOptions(draftTermName);
      if (!options.includes(String(projectTerm || '').trim())) {
        return errorResponse(res, `The bachelor project can be taken in ${options.join(' or ') || 'a Winter or Spring term'}`, 400);
      }
    }

    draft.bachelorDecision = {
      takeProject,
      projectTerm: takeProject ? String(projectTerm).trim() : null,
      decidedAt: new Date(),
      decidedBy: req.user?.id || null,
    };
    // The switch puts BACH801 in the draft when the project is planned for this term, and takes it out when
    // it is dropped or moved to the next term (there is no separate Add to draft step).
    const projectChanged = await advisingService.placeBachelorProjectInDraft(
      draft,
      takeProject && draft.bachelorDecision.projectTerm === draftTermName
    );
    if (projectChanged) {
      draft.status = 'Draft';
      draft.markModified('courses');
      draft.markModified('slots');
    }
    await draft.save();
    if (projectChanged) await advisingService.refreshWorkflowStatus(student);
    // The allowance and the extra hours of the courses taken with the project follow the decision; only a
    // coordinator's decision raises the automatic request (an advisor requests the hours themselves).
    await advisingService.syncBachelorExtraHours(student, draft, undefined, { canRaise: req.user?.role === 'COORDINATOR' });
    return successResponse(res, draft.bachelorDecision, 'Bachelor project decision saved');
  } catch (error) {
    next(error);
  }
};

// Requirement 70:
// "view the other courses an advising student is eligible to take in the selected term"
//
// Why this is needed:
// Allows Advisors and Coordinators to retrieve all catalog courses an advising student
// can legally register for in the specified term. Enforces exclusions for completed courses,
// unmet prerequisites, courses not offered in the active season, and mandatory candidates.
exports.getEligibleOtherCourses = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.query.term || req.query.termId || req.body?.term;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery)
      .populate('user', 'fullName email')
      .lean();

    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.getEligibleOtherCourses(student, term);

    return successResponse(
      res,
      {
        studentDetails: {
          studentId: student.studentId,
          studentName: student.user ? student.user.fullName : 'N/A',
          major: student.major,
          faculty: student.faculty,
          currentSemester: student.currentSemester,
        },
        ...result,
      },
      'Eligible courses fetched successfully'
    );
  } catch (error) {
    next(error);
  }
};

// Requirement 73:
// "view the selected, allowed, extra and remaining credit hours while building an advising student's schedule"
//
// Why this is needed:
// Provides Advisors and Coordinators with live calculations of credit hours while constructing
// or modifying a student's draft schedule. Reflects base allowance, probation reduction (25%),
// approved extra hours, current draft consumption, and remaining capacity.
exports.getCreditHoursSummary = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.query.term || req.query.termId || req.body?.term;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');

    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const summary = await advisingService.getCreditHoursSummary(student, term);

    return successResponse(res, summary, 'Credit hour summary fetched successfully');
  } catch (error) {
    next(error);
  }
};

// Requirement 71:
// "add an eligible non-mandatory course to an advising student's draft schedule"
//
// Why this is needed:
// Enables Advisors/Coordinators to add elective or eligible non-mandatory courses to an
// advising student's draft schedule while enforcing prerequisites, term season, offerings,
// and credit-hour ceilings.
exports.addNonMandatoryCourse = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const { courseId, courseCode, term } = req.body;
    const courseIdentifier = courseId || courseCode;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }
    if (!courseIdentifier) {
      return errorResponse(res, 'courseId or courseCode is required in the request body', 400);
    }
    if (!term) {
      return errorResponse(res, 'term is required in the request body', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.addNonMandatoryCourse(student, term, courseIdentifier, { actorRole: req.user?.role });

    return successResponse(res, result, 'Non-mandatory course added to draft schedule successfully', 201);
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Requirement 72:
// "remove a non-mandatory course from an advising student's draft schedule"
//
// Why this is needed:
// Enables Advisors/Coordinators to remove non-mandatory courses from an advising student's
// draft schedule, automatically cleaning up assigned slots and releasing seats atomically.
// Prevents direct removal of mandatory courses.
exports.removeNonMandatoryCourse = async (req, res, next) => {
  try {
    const { studentIdentifier, courseIdentifier } = req.params;
    const term = req.query.term || req.query.termId || req.body?.term;
    const targetCourse = courseIdentifier || req.body?.courseId || req.body?.courseCode;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }
    if (!targetCourse) {
      return errorResponse(res, 'courseIdentifier is required', 400);
    }
    if (!term) {
      return errorResponse(res, 'term is required (query parameter or body)', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.removeNonMandatoryCourse(student, term, targetCourse);

    return successResponse(res, result, 'Non-mandatory course removed from draft schedule successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Requirement 74:
// "save an advising student's incomplete schedule as a draft and continue editing it later"
//
// Why this is needed:
// Allows Advisors/Coordinators to fetch or save a draft schedule at any incomplete state so
// advising progress is preserved across sessions without blocking validations.
exports.getDraftSchedule = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.query.term || req.query.termId;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    // The student and the term do not depend on each other.
    const [student, termDoc] = await Promise.all([
      Student.findOne(lookupQuery).populate('user', 'fullName email'),
      advisingService.resolveAcademicTerm(term),
    ]);
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    // ?offerings=false skips the term's offerings and slots (offeringsByCourse), which only the previous
    // builder's weekly view reads; the new builder's course pages do not need them.
    const withOfferings = String(req.query.offerings ?? 'true').toLowerCase() !== 'false';
    const result = await advisingService.getDraftSchedule(student, term, termDoc, { withOfferings });

    return successResponse(res, result, 'Draft schedule fetched successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Req. 74
exports.saveDraftSchedule = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const { term, draftData, saveCopy } = req.body;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }
    if (!term) {
      return errorResponse(res, 'term is required in the request body', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.saveDraftSchedule(student, term, draftData || req.body, {
      actorRole: req.user?.role,
      saveCopy: saveCopy === true,
      actorUserId: req.user?.id || null,
    });

    return successResponse(res, result, 'Draft schedule saved successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Requirement 75:
// "select a chosen course and view its available lecture, tutorial and lab slots with remaining capacities"
//
// Why this is needed:
// Allows Advisors and Coordinators to view all published class slots (lectures, tutorials, labs)
// for a selected course in a given term, along with live remaining seating capacities, room assignments,
// and schedules to make informed timetable selections.
exports.getCourseSlotsWithCapacity = async (req, res, next) => {
  try {
    const { courseIdentifier, studentIdentifier } = req.params;
    const term = req.query.term || req.query.termId;
    const courseId = courseIdentifier || req.query.courseId || req.query.courseCode;
    const studentLookup = studentIdentifier || req.query.studentIdentifier || req.query.studentId;

    if (!courseId) {
      return errorResponse(res, 'courseIdentifier is required', 400);
    }

    let student = null;
    if (studentLookup) {
      const isObjectId = mongoose.Types.ObjectId.isValid(studentLookup);
      const query = isObjectId
        ? { $or: [{ _id: studentLookup }, { studentId: studentLookup }] }
        : { studentId: studentLookup };
      student = await Student.findOne(query);
    }

    const result = await advisingService.getCourseSlotsWithCapacity(courseId, term, student);

    return successResponse(res, result, 'Course slots with capacity fetched successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Requirement 76:
// "assign a student's lecture, tutorial and lab slots for a selected course.
//  The action must prevent overlapping slots and must update remaining capacity atomically
//  so two users cannot take the same final seat."
//
// Why this is needed:
// Allows Advisors and Coordinators to allocate specific lecture, tutorial, and lab slots to a student's
// draft schedule while preventing timetable overlaps and atomically locking seats in MongoDB
// to prevent overselling the final seat to multiple users under high concurrency.
// Enforces that the course must be selected and added to the draft schedule first.
exports.assignCourseSlots = async (req, res, next) => {
  try {
    const { studentIdentifier, courseIdentifier } = req.params;
    const { term, slotIds } = req.body;
    const targetCourse = courseIdentifier || req.body?.courseIdentifier || req.body?.courseId || req.body?.courseCode;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }
    if (!slotIds || !Array.isArray(slotIds) || slotIds.length === 0) {
      return errorResponse(res, 'slotIds array is required and must not be empty', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.assignCourseSlots(student, term, slotIds, targetCourse);

    return successResponse(res, result, 'Course slots assigned successfully', 201);
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Requirement 77:
// "change a student's assigned lecture, tutorial or lab slot.
//  The action must prevent overlapping slots and must update remaining capacity atomically
//  so two users cannot take the same final seat."
//
// Why this is needed:
// Allows Advisors and Coordinators to change an existing assigned slot (e.g. switching tutorial groups)
// ensuring matching component types, validating non-overlapping schedules with other assigned courses,
// atomically reserving the new slot, and safely returning capacity for the old slot.
exports.changeAssignedSlot = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.body?.term || req.body?.academicTerm || req.query?.term;
    const oldSlotId = req.body?.oldSlotId || req.body?.currentSlotId || req.body?.oldSlot;
    const newSlotId = req.body?.newSlotId || req.body?.targetSlotId || req.body?.newSlot;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }
    if (!oldSlotId || !newSlotId) {
      return errorResponse(res, 'Both oldSlotId and newSlotId are required in the request body', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const allowCrossCourse = Boolean(req.body?.allowCrossCourse);
    const result = await advisingService.changeAssignedSlot(student, term, oldSlotId, newSlotId, allowCrossCourse);

    return successResponse(res, result, 'Assigned slot changed successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Requirement 78:
// "remove a student's assigned lecture, tutorial or lab slot.
//  The action must prevent overlapping slots and must update remaining capacity atomically
//  so two users cannot take the same final seat."
//
// Why this is needed:
// Allows Advisors and Coordinators to de-assign a slot from an advising student's draft schedule,
// automatically and atomically decrementing the assigned seat count so that capacity is instantly
// freed up for other students in the system.
exports.removeAssignedSlot = async (req, res, next) => {
  try {
    const { studentIdentifier, slotId } = req.params;
    const targetSlotId = slotId || req.body?.slotId || req.query?.slotId;
    const term = req.query?.term || req.body?.term || req.body?.academicTerm;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }
    if (!targetSlotId) {
      return errorResponse(res, 'slotId is required', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.removeAssignedSlot(student, term, targetSlotId);

    return successResponse(res, result, 'Assigned slot removed and capacity released successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Clear all slots of the draft in one call (the trash icon of the Schedule card on the Slots page).
exports.clearAssignedSlots = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.query?.term || req.body?.term || req.body?.academicTerm;
    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.clearAssignedSlots(student, term);
    return successResponse(res, result, 'All slots removed and capacity released successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Requirement 79:
// "view all validation issues in a draft schedule before processing it so that all conflicts,
//  unmet prerequisites, missing mandatory courses, unpublished offerings, capacity issues,
//  and credit-hour overages are identified."
//
// Why this is needed:
// Provides Advisors and Coordinators with a comprehensive, unified validation audit of an advising
// student's draft schedule before moving forward in the workflow.
exports.validateDraftSchedule = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.query.term || req.query.termId || req.body?.term;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.validateDraftSchedule(student, term);

    return successResponse(res, result, 'Draft schedule validation completed');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// Requirement 80:
// "mark a completed and valid advising schedule as Ready for Student Review so that
//  the advising student can view their full schedule and submit any slot-change requests before processing.
//  Marking as Ready for Student Review is only permitted when every required course and lecture, tutorial,
//  and lab slot is assigned, and no blocking validation issue remains."
//
// Why this is needed:
// Advances the advising schedule workflow to 'Ready for Student Review', grants read-only visibility
// to the student, and unlocks the student's ability to request slot modifications before finalizing.
exports.markScheduleReadyForReview = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.body?.term || req.body?.academicTerm || req.query?.term;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.markScheduleReadyForReview(student, term, req.user?.id || null);

    return successResponse(res, result, 'Advising schedule marked Ready for Student Review successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode, { validationIssues: error.validationIssues });
    }
    next(error);
  }
};

// Requirement 81:
// "process a valid advising schedule so that the schedule is finalized, seat counts are confirmed,
//  and the student's registration is completed. Blocked while any slot-change request is Pending or
//  while a required approval or payment choice remains unresolved."
//
// Why this is needed:
// Authoritatively finalizes an advising schedule, locks seat counts, updates workflow status to Processed,
// clears the blockingStep, prevents new pre-processing change requests, and writes an immutable audit record.
exports.processAdvisingSchedule = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const term = req.body?.term || req.body?.academicTerm || req.query?.term;
    const advisorUserId = req.user ? (req.user.id || req.user._id) : null;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.processAdvisingSchedule(student, term, advisorUserId);

    return successResponse(res, result, 'Advising schedule processed and finalized successfully');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode, {
        validationIssues: error.validationIssues,
        pendingSlotChanges: error.pendingSlotChanges,
        unresolvedExtraHours: error.unresolvedExtraHours,
      });
    }
    next(error);
  }
};

// Requirement 82:
// "reopen a processed advising schedule and provide a reason so that needed adjustments can be made.
//  Returns schedule to Draft status, hides it from student until completed, validated, and marked
//  Ready for Student Review again. Reason is strictly required."
//
// Why this is needed:
// Enables Advisors and Coordinators to reopen a finalized schedule for adjustments while enforcing
// a mandatory written justification, bumping version, returning status to Draft, and creating an audit trail.
exports.reopenAdvisingSchedule = async (req, res, next) => {
  try {
    const { studentIdentifier } = req.params;
    const { reason } = req.body || {};
    const term = req.body?.term || req.body?.academicTerm || req.query?.term;
    const advisorUserId = req.user ? (req.user.id || req.user._id) : null;

    if (!studentIdentifier) {
      return errorResponse(res, 'Student identifier is required', 400);
    }
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return errorResponse(res, 'A valid reason is strictly required to reopen a schedule.', 400);
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
    const lookupQuery = isObjectId
      ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
      : { studentId: studentIdentifier };

    const student = await Student.findOne(lookupQuery).populate('user', 'fullName email');
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const result = await advisingService.reopenAdvisingSchedule(student, term, reason, advisorUserId);

    return successResponse(res, result, 'Advising schedule reopened successfully and returned to draft');
  } catch (error) {
    if (error.statusCode) {
      return errorResponse(res, error.message, error.statusCode);
    }
    next(error);
  }
};

// In your advisorController.js or studentController.js
exports.getAdvisorStudents = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?._id || req.user?.userId;
    const isCoordinator = req.user && req.user.role === 'COORDINATOR';

    if (isCoordinator) {
      // Coordinators have visibility over all advising students across the department
      const students = await Student.find({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' })
        .populate({ path: 'user', select: 'fullName email' })
        .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName email' } })
        .lean();
      return successResponse(res, students, 'All advising students fetched successfully');
    }

    // For Advisors (e.g. Mina): MUST strictly return only students assigned to this specific advisor
    let advisor = null;
    if (userId) {
      advisor = await Advisor.findOne({ user: userId });
    }
    if (!advisor && req.user?.email) {
      const userDoc = await User.findOne({ email: req.user.email });
      if (userDoc) {
        advisor = await Advisor.findOne({ user: userDoc._id });
      }
    }

    if (!advisor) {
      // If advisor profile is not linked, return empty array — NEVER expose other advisors' advisees
      return successResponse(res, [], 'No advisees found for this advisor');
    }

    const students = await Student.find({ advisor: advisor._id, enrollmentStatus: 'ACTIVE' })
      .populate({ path: 'user', select: 'fullName email' })
      .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName email' } })
      .lean();

    return successResponse(res, students, 'Advisor students fetched successfully');
  } catch (err) {
    next(err);
  }
};