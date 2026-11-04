
const Student = require('../models/Student');
const AcademicRecord = require('../models/AcademicRecord');
const Course = require('../models/Course');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const SwapRequest = require('../models/SwapRequest');
const MandatoryCourseRemovalRequest = require('../models/MandatoryCourseRemovalRequest');
const DraftSchedule = require('../models/DraftSchedule');

const ENGLISH_COURSES = ['AS 102', 'SM 101', 'CPS 402', 'RPW 401'];
const HUMANITIES_COURSE_CODES = ['DE 101', 'DE 202', 'DE 303', 'DE 404', 'HUMA 1001', 'MNGT 601'];

// const REMOVAL_REASONS = {
//   FIRST_MAKEUP: "First makeup eligibility",
//   SECOND_MAKEUP: "Second makeup eligibility (1-2 failed courses)",
//   INCORRECT_DESIGNATION: "Incorrect mandatory designation",
//   HOURS_EXCEEDED: "Completed more than 157 hours",
//   RESTRICTED_PAIR: "Avoid restricted pairs (CS/Math/Physics) in same term"
// };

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

const validateBachelorProjectConstraints = (slots) => {
  if (slots.length >= 4) {
    return { valid: false, message: "A student may take up to four courses total including the project. The schedule is already full." };
  }

  let coreCount = 0;
  let humanitiesCount = 0;

  slots.forEach(slot => {
    if (slot.courseType === 'core') coreCount++;

    const isHumanities = HUMANITIES_COURSE_CODES.includes(slot.courseCode) ||
                         (slot.courseName && slot.courseName.toLowerCase().includes('seminar'));

    if (isHumanities) humanitiesCount++;
  });

  if (coreCount > 2) {
    return { valid: false, message: "Maximum of two core courses allowed with the bachelor project." };
  }
  if (humanitiesCount > 2) {
    return { valid: false, message: "Maximum of two humanities courses allowed with the bachelor project." };
  }

  return { valid: true };
};

// const validateRemovalRequest = async (student, reasonKey) => {
//   if (!REMOVAL_REASONS[reasonKey]) {
//     return { valid: false, message: "Invalid removal reason selected." };
//   }

//   if (reasonKey === 'SECOND_MAKEUP') {
//     const sem1to6Courses = await Course.find({
//       recommendedSemester: { $elemMatch: { $gte: 1, $lte: 6 } }
//     });
//     const requiredCourseCodes = sem1to6Courses.map(c => c.courseCode);

//     const records = await AcademicRecord.find({ student: student._id });
//     const recordCourseIds = records.map(r => r.course);
//     const recordCourses = await Course.find({ _id: { $in: recordCourseIds } });

//     const failedCount = records
//       .filter(r => (r.status === 'FAILED' || r.grade === 'F' || r.grade === 'FF'))
//       .map(r => recordCourses.find(c => c._id.equals(r.course))?.courseCode)
//       .filter(code => code && requiredCourseCodes.includes(code)).length;

//     if (failedCount > 2) {
//       return { valid: false, message: "Second makeup is only available for students with 1 or 2 failed courses in semesters 1-6." };
//     }
//   }

//   return { valid: true };
// };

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

const processRemovalRequest = async (requestId, status, note) => {
  const request = await MandatoryCourseRemovalRequest.findById(requestId);
  if (!request) throw new Error('Request not found');

  // 1. Update request status and note
  request.status = status;
  request.responseNote = note;
  await request.save();

  if (status === 'APPROVED') {
    // 2. Remove the course from any unprocessed draft schedules
    const course = await Course.findById(request.course);
    if (!course) throw new Error('Course not found');

    const draft = await DraftSchedule.findOne({ student: request.student });
    if (draft) {
      const initialLength = draft.slots.length;
      draft.slots = draft.slots.filter(slot => slot.courseCode !== course.courseCode);

      if (draft.slots.length !== initialLength) {
        await draft.save();
      }
    }
  }

  return request;
};

module.exports = {
  calculateCreditHourAllowance,
  checkBachelorProjectEligibility,
  validateBachelorProjectConstraints,
  // validateRemovalRequest,
  // REMOVAL_REASONS,
  calculateScheduleStatus,
  processRemovalRequest
};