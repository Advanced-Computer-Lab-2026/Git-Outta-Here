
const Student = require('../models/Student');
const AcademicRecord = require('../models/AcademicRecord');
const Course = require('../models/Course');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const SwapRequest = require('../models/SwapRequest');

const ENGLISH_COURSES = ['AS 102', 'SM 101', 'CPS 402', 'RPW 401'];

const calculateCreditHourAllowance = (student) => {
  let allowance = 0;
  const sem = student.currentSemester;

  // Standard Allowances
  if (sem >= 3 && sem <= 4) allowance = 34;
  else if (sem >= 5 && sem <= 6) allowance = 30;
  else if (sem === 7) allowance = 28;
  else if (sem >= 8) allowance = 24;
  else allowance = 0; // Default for semesters 1-2

  // Probation Adjustment: GPA 3.70 or above
  // "probation students receive 25% less hours than normal student (any decimal points to be rounded up)"
  if (student.academicStanding === 'PROBATION' || (student.gpa && student.gpa >= 3.70)) {
    allowance = Math.ceil(allowance * 0.75);
  }

  return allowance;
};

const checkBachelorProjectEligibility = async (student) => {
  // 1. Get all courses recommended for semesters 1-6
  const sem1to6Courses = await Course.find({
    recommendedSemester: { $elemMatch: { $gte: 1, $lte: 6 } }
  });
  const requiredCourseCodes = sem1to6Courses.map(c => c.courseCode);

  // 2. Get student's academic records
  const records = await AcademicRecord.find({ student: student._id });

  // Since AcademicRecord stores course as ObjectId, we need to fetch the actual courses to get their codes
  const recordCourseIds = records.map(r => r.course);
  const recordCourses = await Course.find({ _id: { $in: recordCourseIds } });

  const studentCompletedCodes = records
    .filter(r => r.status === 'COMPLETED')
    .map(r => {
      const course = recordCourses.find(c => c._id.equals(r.course));
      return course ? course.courseCode : null;
    })
    .filter(Boolean);

  const studentFailedCodes = records
    .filter(r => r.status === 'FAILED')
    .map(r => {
      const course = recordCourses.find(c => c._id.equals(r.course));
      return course ? course.courseCode : null;
    })
    .filter(Boolean);

  // Check English Courses completion
  const allEnglishCompleted = ENGLISH_COURSES.every(code =>
    studentCompletedCodes.includes(code)
  );

  if (!allEnglishCompleted) return false;

  // Check courses from semesters 1-6
  const failedInSem1to6 = studentFailedCodes.filter(code =>
    requiredCourseCodes.includes(code)
  );

  // "A student with only one or two failed courses from semesters 1-6 remains eligible if all English courses including RPW are complete."
  if (failedInSem1to6.length <= 2) {
    return true;
  }

  return false;
};

const calculateScheduleStatus = async (student) => {
  // Workflow status is calculated automatically from:
  // student's draft, pending approvals, settlement decision and processing actions

  const pendingSlotChanges = await SlotChangeRequest.findOne({
    student: student._id,
    status: 'Pending'
  });

  const openSwaps = await SwapRequest.findOne({
    requester: student._id,
    status: 'Open'
  });

  if (pendingSlotChanges || openSwaps) {
    return 'Pending Approval';
  }

  return 'Processed'; // Default status
};

module.exports = {
  calculateCreditHourAllowance,
  checkBachelorProjectEligibility,
  calculateScheduleStatus
};