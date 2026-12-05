// Requirements: 6–9, 14, 53–56 — student list, details and transcripts

const mongoose = require('mongoose');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');
const ScheduleActivity = require('../models/ScheduleActivity');
const { regularScheduleFilter, currentScheduleFilter } = require('../utils/currentSchedule');
const User = require('../models/User');
const { successResponse, errorResponse } = require('../utils/response');
const AcademicRecord = require('../models/AcademicRecord');
const { createTranscriptPDF } = require('../utils/transcriptPdf');
const { buildTranscriptData } = require('../utils/transcriptData');
const advisingService = require('../services/advisingService');
const Course = require('../models/Course');
const ProcessedSchedule = require('../models/ProcessedSchedule');
// Req. 119 — the newly assigned advisor is notified of the assignment.
const notificationService = require('../services/notificationService');
const notificationTemplates = require('../services/notificationTemplates');

// Controller: Student academic profiles and records
// Req. 6
exports.getAll = async (req, res, next) => {
  try {
    const students = await Student.aggregate([
      // 1. Join with User collection to get fullName and gucEmail
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'userData'
        }
      },
      { $unwind: { path: '$userData', preserveNullAndEmptyArrays: true }  },

      // 2. Join with Advisor collection to get Advisor's name
      {
        $lookup: {
          from: 'advisors',
          localField: 'advisor',
          foreignField: '_id',
          as: 'advisorData'
        }
      },
      { $unwind: { path: '$advisorData', preserveNullAndEmptyArrays: true } },
      //connect advisor to user to get advisor name
      {
        $lookup: {
          from: 'users',
          localField: 'advisorData.user',
          foreignField: '_id',
          as: 'advisorUserData'
        }
      },
      { $unwind: { path: '$advisorUserData', preserveNullAndEmptyArrays: true } },

      // 3. Join with ProcessedSchedule to get dynamic status for normal students
      {
        $lookup: {
          from: 'processedschedules',
          localField: '_id',
          foreignField: 'student',
          as: 'scheduleData'
        }
      },
      { $unwind: { path: '$scheduleData', preserveNullAndEmptyArrays: true } },

      // 4. Project the final fields required by Req 9
      {
        $project: {
          _id: 1,
          fullName: '$userData.fullName',
          gucEmail: '$userData.email',
          studentId: 1,
          studentType: 1,
          academicStanding:1,
          major: 1,
           currentSemester: 1,
           advisorId: '$advisorData._id',
           advisor: { $ifNull: ['$advisorUserData.fullName', 'Not Assigned'] },
          studyGroup: 1,
          workflowStatus: {
            $cond: {
              if: { $eq: ['$studentType', 'NORMAL'] },
              then: {
                $cond: {
                  if: {
                    $and: [
                      { $ne: ['$scheduleData', null] },
                      { $eq: ['$scheduleData.scheduleStatus', 'Processed'] }
                    ]
                  },
                  // A processed normal student is "Schedule Assigned" unless a swap changed it (Swap Request Open,
                  // Swap Completed, Swap Withdrawn, Swap Expired): those stored statuses are kept (Req. 6).
                  then: { $ifNull: ['$workflowStatus', 'Schedule Assigned'] },
                  else: { $ifNull: ['$workflowStatus', null] }
                }
              },
              else: { $ifNull: ['$workflowStatus', 'Not Started'] }
            }
          },
          blockingStep: {
            $ifNull: [
              '$blockingStep',
              {
                $cond: {
                  if: { $eq: ['$studentType', 'NORMAL'] },
                  then: 'None',
                  else: 'Draft not created by advisor'
                }
              }
            ]
          },
          statusUpdatedAt: { $ifNull: ['$statusUpdatedAt', '$updatedAt'] },
          accountStatus: '$userData.status',
          updatedAt: 1
        }
      }
    ]);

    return successResponse(res, students, 'Student workflow list fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 7
exports.search = async (req, res, next) => {
  try {
    const { query } = req.query;

    if (!query) {
      return errorResponse(res, 'Search query is required', 400);
    }

    const students = await Student.aggregate([
      // 1. Join with User collection to get fullName and gucEmail
      {
        $lookup: {
          from: 'users', // Name of the User collection in MongoDB
          localField: 'user',
          foreignField: '_id',
          as: 'userData'
        }
      },
      { $unwind: '$userData' }, // Convert userData array to a single object

      // 2. Search across StudentId, User Full Name, or User Email
      {
        $match: {
          $or: [
            { studentId: query },
            { 'userData.fullName': { $regex: query, $options: 'i' } },
            { 'userData.email': query }
          ]
        }
      },

      // 3. Join with Advisor collection to get Advisor's name
      {
        $lookup: {
          from: 'advisors', // Name of the Advisor collection
          localField: 'advisor',
          foreignField: '_id',
          as: 'advisorData'
        }
      },
      { $unwind: { path: '$advisorData', preserveNullAndEmptyArrays: true } },

      //connect advisor to user to get advisor name
      {
        $lookup: {
          from: 'users',
          localField: 'advisorData.user',
          foreignField: '_id',
          as: 'advisorUserData'
        }
      },
      { $unwind: { path: '$advisorUserData', preserveNullAndEmptyArrays: true } },

      // 4. Project only the fields required by Req 10
      {
        $project: {
          _id: 1,
          fullName: '$userData.fullName',
          gucEmail: '$userData.email',
          studentId: 1,
          studentType: 1,
          major: 1,
          currentSemester: 1,
          advisorId: '$advisorData._id',
          advisor:  { $ifNull: ['$advisorUserData.fullName', 'Not Assigned'] },
          studyGroup: 1,
          workflowStatus: {
            $cond: {
              if: { $eq: ['$studentType', 'NORMAL'] },
              then: {
                $cond: {
                  if: {
                    $and: [
                      { $ne: ['$scheduleData', null] },
                      { $eq: ['$scheduleData.scheduleStatus', 'Processed'] }
                    ]
                  },
                  // A processed normal student is "Schedule Assigned" unless a swap changed it (Swap Request Open,
                  // Swap Completed, Swap Withdrawn, Swap Expired): those stored statuses are kept (Req. 6).
                  then: { $ifNull: ['$workflowStatus', 'Schedule Assigned'] },
                  else: { $ifNull: ['$workflowStatus', null] }
                }
              },
              else: { $ifNull: ['$workflowStatus', 'Not Started'] }
            }
          },
          blockingStep: {
            $ifNull: [
              '$blockingStep',
              {
                $cond: {
                  if: { $eq: ['$studentType', 'NORMAL'] },
                  then: 'None',
                  else: 'Draft not created by advisor'
                }
              }
            ]
          },
          statusUpdatedAt: { $ifNull: ['$statusUpdatedAt', '$updatedAt'] },
          accountStatus: '$userData.status',
          updatedAt: 1
        }
      }
    ]);

    return successResponse(res, students, `Found ${students.length} student(s)`);
  } catch (err) {
    next(err);
  }
};

// Req. 52 — an Advisor opens the profile of an advising student (same payload as Req. 9;
// the coordinator/administrator route stays closed to advisors, and normal students are not shown).
exports.getAdvisingStudentProfile = async (req, res, next) => {
  try {
    const identifier = req.params.studentIdentifier;
    const query = mongoose.Types.ObjectId.isValid(identifier) ? { _id: identifier } : { studentId: identifier };
    const student = await Student.findOne(query).select('studentType').lean();
    if (!student) return errorResponse(res, 'Student not found', 404);
    if (student.studentType !== 'ADVISING') return errorResponse(res, 'Only advising students are available to advisors', 403);
    req.params.id = String(student._id);
    return exports.getById(req, res, next);
  } catch (err) {
    next(err);
  }
};

// Req. 9
exports.getById = async (req, res, next) => {
  try {
    const isObjectId = mongoose.Types.ObjectId.isValid(req.params.id);
    const query = isObjectId ? { _id: req.params.id } : { studentId: req.params.id };
    const student = await Student.findOne(query)
      .populate({
        path: 'user',
        select: 'fullName email'
      })
      .populate({
        path: 'advisor',
        populate: {
          path: 'user',
          select: 'fullName email'
        }
      })
      .populate({
        path: 'advisorHistory.advisor',
        populate: {
          path: 'user',
          select: 'fullName email'
        }
      });

    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    const advisorDetails = student.advisor && student.advisor.user
      ? {
          name: student.advisor.user.fullName,
          email: student.advisor.user.email
        }
      : 'No advisor assigned';

    const processedSchedule = await ProcessedSchedule.findOne(regularScheduleFilter(student._id));
    let resolvedWorkflowStatus = student.workflowStatus;
    if (student.studentType === 'NORMAL') {
      if (processedSchedule && processedSchedule.scheduleStatus === 'Processed') {
        // Keep a swap status (Swap Request Open / Completed / Withdrawn / Expired); otherwise Schedule Assigned (Req. 6).
        resolvedWorkflowStatus = resolvedWorkflowStatus || 'Schedule Assigned';
      } else {
        resolvedWorkflowStatus = (resolvedWorkflowStatus && resolvedWorkflowStatus !== 'Schedule Assigned')
          ? resolvedWorkflowStatus
          : null;
      }
    } else {
      if (!resolvedWorkflowStatus) {
        resolvedWorkflowStatus = 'Not Started';
      }
    }

    return successResponse(res, {
      _id: student._id,
      fullName: student.user?.fullName,
      gucEmail: student.user?.email,
      studentId: student.studentId,
      studentType: student.studentType,
      faculty: student.faculty,
      gpa: student.gpa,
      academicStanding: student.academicStanding,
      enrollmentStatus: student.enrollmentStatus,
      createdAt: student.createdAt,
      updatedAt: student.updatedAt,
      major: student.major,
      currentSemester: student.currentSemester,
      studyGroup: student.studyGroup,
      workflowStatus: resolvedWorkflowStatus,
      blockingStep: student.blockingStep || (student.studentType === 'NORMAL' ? 'None' : 'Draft not created by advisor'),
      statusUpdatedAt: student.statusUpdatedAt || student.updatedAt,
      advisor: advisorDetails,
      currentAdvisorAssignedAt: student.currentAdvisorAssignedAt || (student.advisor ? student.createdAt : null),
      advisorHistory: student.advisorHistory
        .filter((assignment) => assignment.removedAt)
        .map((assignment) => ({
          advisor: assignment.advisor && assignment.advisor.user
            ? {
                id: assignment.advisor._id,
                name: assignment.advisor.user.fullName,
                email: assignment.advisor.user.email
              }
            : null,
          assignedAt: assignment.assignedAt,
          removedAt: assignment.removedAt
        }))
    }, "Student details fetched successfully");
  } catch (err) {
    next(err);
  }
};

const parseFilterList = (raw) =>
  String(raw || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

// Req. 8
exports.filter = async (req, res, next) => {
  try {
    const query = req.query;
    const filters = {};

    const matchStringOrList = (field, raw) => {
      const list = parseFilterList(raw);
      if (list.length === 1) {
        filters[field] = list[0];
      } else if (list.length > 1) {
        filters[field] = { $in: list };
      }
    };

    const matchIntOrList = (field, raw) => {
      const nums = parseFilterList(raw)
        .map((s) => parseInt(s, 10))
        .filter((n) => !Number.isNaN(n));
      if (nums.length === 1) {
        filters[field] = nums[0];
      } else if (nums.length > 1) {
        filters[field] = { $in: nums };
      }
    };

    if (query.studentType) {
      matchStringOrList('studentType', query.studentType);
    }

    if (query.assignedAdvisor) {
      const advisorIds = parseFilterList(query.assignedAdvisor)
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));
      if (advisorIds.length === 1) {
        filters.advisor = advisorIds[0];
      } else if (advisorIds.length > 1) {
        filters.advisor = { $in: advisorIds };
      }
    }

    if (query.major) {
      matchStringOrList('major', query.major);
    }

    if (query.currentSemester) {
      matchIntOrList('currentSemester', query.currentSemester);
    }

    if (query.studyGroup) {
      matchIntOrList('studyGroup', query.studyGroup);
    }

    if (query.academicStanding) {
      matchStringOrList('academicStanding', query.academicStanding);
    }

    if (query.workflowStatus) {
      matchStringOrList('computedWorkflowStatus', query.workflowStatus);
    }

    if (query.blockingStep) {
      matchStringOrList('computedBlockingStep', query.blockingStep);
    }

    if (query.accountStatus) {
      matchStringOrList('userData.status', query.accountStatus);
    }

    const students = await Student.aggregate([
      {
        $lookup: {
          from: "advisors",
          localField: "advisor",
          foreignField: "_id",
          as: "advisorData",
        },
      },
      {
        $unwind: { path: "$advisorData", preserveNullAndEmptyArrays: true }
      },
      {
        $lookup: {
          from: "users",
          localField: "user",
          foreignField: "_id",
          as: "userData",
        },
      },
      {
        $unwind: { path: "$userData", preserveNullAndEmptyArrays: true },
      },
      {
        $lookup: {
          from: "users",
          localField: "advisorData.user",
          foreignField: "_id",
          as: "advisorUserData",
        },
      },
      {
        $unwind: { path: "$advisorUserData", preserveNullAndEmptyArrays: true },
      },
      {
        $lookup: {
          from: 'processedschedules',
          localField: '_id',
          foreignField: 'student',
          as: 'scheduleData'
        }
      },
      { $unwind: { path: '$scheduleData', preserveNullAndEmptyArrays: true } },
      {
        $addFields: {
          computedWorkflowStatus: {
            $cond: {
              if: { $eq: ['$studentType', 'NORMAL'] },
              then: {
                $cond: {
                  if: {
                    $and: [
                      { $ne: ['$scheduleData', null] },
                      { $eq: ['$scheduleData.scheduleStatus', 'Processed'] }
                    ]
                  },
                  // A processed normal student is "Schedule Assigned" unless a swap changed it (Swap Request Open,
                  // Swap Completed, Swap Withdrawn, Swap Expired): those stored statuses are kept (Req. 6).
                  then: { $ifNull: ['$workflowStatus', 'Schedule Assigned'] },
                  else: { $ifNull: ['$workflowStatus', null] }
                }
              },
              else: { $ifNull: ['$workflowStatus', 'Not Started'] }
            }
          },
          computedBlockingStep: {
            $ifNull: [
              '$blockingStep',
              {
                $cond: {
                  if: { $eq: ['$studentType', 'NORMAL'] },
                  then: 'None',
                  else: 'Draft not created by advisor'
                }
              }
            ]
          }
        }
      },
      {
        $match: filters,
      },
      {
        $project: {
          _id: 1,
          fullName: '$userData.fullName',
          gucEmail: '$userData.email',
          studentId: 1,
          studentType: 1,
          academicStanding: 1,
          major: 1,
          currentSemester: 1,
          advisorId: '$advisorData._id',
          advisor: { $ifNull: ['$advisorUserData.fullName', 'Not Assigned'] },
          studyGroup: 1,
          workflowStatus: '$computedWorkflowStatus',
          blockingStep: '$computedBlockingStep',
          accountStatus: '$userData.status',
          statusUpdatedAt: { $ifNull: ['$statusUpdatedAt', '$updatedAt'] },
          updatedAt: 1
        },
      },
    ]);
    return successResponse(
      res,
      students,
      `Found ${students.length} students matching the filters`,
    );
  } catch (err) {
    next(err);
  }
};

// Req. 14
exports.assignAdvisor = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { advisorId } = req.body;

    if (!advisorId) {
      return errorResponse(res, 'Advisor ID is required', 400);
    }
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(advisorId)) {
      return errorResponse(res, 'Student ID or advisor ID is invalid', 400);
    }

    // 1. Validation: Student exists and is active
    const student = await Student.findById(id);
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }
    if (student.enrollmentStatus !== 'ACTIVE') {
      return errorResponse(res, 'Cannot assign advisor to an inactive student', 400);
    }
    // Req. 14 — only advising students have advisors.
    if (student.studentType !== 'ADVISING') {
      return errorResponse(res, 'Advisors can only be assigned to advising students', 400);
    }

    // 2. Validation: Advisor exists and is active
    const advisor = await Advisor.findById(advisorId).populate('user');
    if (!advisor) {
      return errorResponse(res, 'Advisor not found', 404);
    }
    if (
      advisor.status !== 'ACTIVE'
      || advisor.user?.status !== 'ACTIVE'
      || advisor.user?.role !== 'ADVISOR'
      || !advisor.user?.registeredStaff
    ) {
      return errorResponse(res, 'Cannot assign an inactive advisor', 400);
    }

    const previousAdvisorId = student.advisor;
    if (previousAdvisorId?.equals(advisor._id)) {
      return successResponse(res, {
        studentId: id,
        advisorId: advisorId
      }, 'Advisor is already assigned to this student');
    }
    const now = new Date();

    student.advisor = advisorId;

    const history = student.advisorHistory || [];
    const previousAssignment = previousAdvisorId
      && history.find((assignment) => (
        !assignment.removedAt && assignment.advisor?.equals(previousAdvisorId)
      ));

    if (previousAdvisorId) {
      const previousAssignedAt = student.currentAdvisorAssignedAt
        || previousAssignment?.assignedAt
        || student.createdAt
        || now;
      if (previousAssignment) {
        previousAssignment.assignedAt ||= previousAssignedAt;
        previousAssignment.removedAt = now;
      } else {
        history.push({
          advisor: previousAdvisorId,
          assignedAt: previousAssignedAt,
          removedAt: now
        });
      }
    }

    student.currentAdvisorAssignedAt = now;
    student.advisorHistory = history;

    await student.save();

    // 4. Audit Log (ScheduleActivity)
    await ScheduleActivity.create({
      name: 'ADVISOR_ASSIGNMENT',
      status: 'ACTIVE',
      metadata: {
        studentId: id,
        previousAdvisor: previousAdvisorId,
        newAdvisor: advisorId,
        changedBy: req.user._id // Assuming authMiddleware populates req.user
      }
    });

    // 5. Req. 119 — the newly assigned advisor receives an in-app notification.
    await notificationService.notifyAdvisor(
      advisor,
      notificationTemplates.advisorAssignedStudent({ studentId: student.studentId })
    );

    return successResponse(res, {
      studentId: id,
      advisorId: advisorId
    }, 'Advisor assigned successfully');

  } catch (err) {
    next(err);
  }
};
// Req 54 - View Student Academic History
exports.getStudentAcademicHistory = async (req, res, next) => {
  try {
    let { studentIdentifier } = req.params;

    if (!studentIdentifier) {
      return res.status(400).json({
        success: false,
        message: 'Student identifier (studentId or Mongo ID) is required',
      });
    }

    // 1. Identify target student
    let lookupQuery;
    if (studentIdentifier === 'me') {
      const userId = req.user._id || req.user.id;
      lookupQuery = { user: userId };
    } else {
      const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
      lookupQuery = isObjectId
        ? { $or: [{ _id: studentIdentifier }, { studentId: studentIdentifier }] }
        : { studentId: studentIdentifier };
    }

    const student = await Student.findOne(lookupQuery)
      .populate({ path: 'user', select: 'fullName email status role' })
      .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName email' } });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student record not found',
      });
    }

    // 2. Authorization Rules Check:
    // - Target student MUST be an ADVISING student
    // - Advising student may view ONLY their own academic history
    // - Advisors & Coordinators may view ANY advising student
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

/**
 * Req 55 - View Academic Year Transcript
 * Endpoint: GET /api/students/transcript/:studentIdentifier/:academicYear
 */
exports.getStudentTranscriptByYear = async (req, res, next) => {
  try {
    const { studentIdentifier, academicYear } = req.params;
    
    // Build raw transcript data
    const rawData = await buildTranscriptData(studentIdentifier, academicYear, req.user);

    // Correctly map keys from rawData.studentDetails
    const transcriptData = {
      studentName: rawData.studentDetails?.studentName || 'N/A', // Fixed from fullName
      studentId: rawData.studentDetails?.studentId || studentIdentifier,
      major: rawData.studentDetails?.major || 'N/A',
      currentSemester: rawData.studentDetails?.currentSemester || 'N/A', // Now present in helper
      gpa: rawData.studentDetails?.cumulativeGPA ?? 'N/A', // Fixed from gpa
      academicYear: academicYear,
      transcript: rawData.transcript, // Preserve seasonal term buckets
      summary: rawData.summary,
    };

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

/**
 * Req 56 - Download Transcript as PDF
 * Endpoint: GET /api/students/transcript/:studentIdentifier/:academicYear/pdf
 */
exports.downloadStudentTranscriptPDF = async (req, res, next) => {
  try {
    const { studentIdentifier, academicYear } = req.params;

    // Build common transcript data
    const transcriptData = await buildTranscriptData(studentIdentifier, academicYear, req.user);

    const studentId = transcriptData.studentDetails?.studentId || studentIdentifier;
    const filename = `Transcript_${studentId}_${academicYear}.pdf`;

    // Set PDF attachment response headers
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

// Req. 53
exports.getAdvisingDetails = async (req, res, next) => {
  try {
    const { id } = req.params;

    // 1. Fetch student profile
    const student = mongoose.Types.ObjectId.isValid(id)
      ? await Student.findById(id)
      : await Student.findOne({ studentId: id });
    if (!student) {
      return errorResponse(res, 'Student not found', 404);
    }

    // 2. Use the advising service to calculate derived values
    const creditHourAllowance = advisingService.calculateCreditHourAllowance(student);
    const isEligibleForBachelorProject = await advisingService.checkBachelorProjectEligibility(student);
    const scheduleStatus = student.workflowStatus || 'Not Started';

    // 3. Consolidate data
    const advisingDetails = {
      studentId: student.studentId,
      advisingReason: student.advisingReason || 'No reason specified',
      creditHourAllowance,
      scheduleStatus,
      bachelorProjectEligibility: isEligibleForBachelorProject,
    };

    return successResponse(res, advisingDetails, 'Advising details fetched successfully');
  } catch (err) {
    next(err);
  }
};
