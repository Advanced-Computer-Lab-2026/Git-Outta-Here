
const mongoose = require('mongoose');
const Student = require('../models/Student');
const AcademicRecord = require('../models/AcademicRecord');
const Course = require('../models/Course');
const CourseOffering = require('../models/CourseOffering');
const AcademicTerm = require('../models/AcademicTerm');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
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

const resolveAcademicTerm = async (termIdentifier) => {
  if (!termIdentifier) {
    return await AcademicTerm.findOne({ status: 'ACTIVE' }).sort({ termStart: -1 });
  }
  const isObjectId = mongoose.Types.ObjectId.isValid(termIdentifier);
  if (isObjectId) {
    const term = await AcademicTerm.findById(termIdentifier);
    if (term) return term;
  }
  return await AcademicTerm.findOne({ name: termIdentifier });
};

/**
 * Requirement 70:
 * "view the other courses an advising student is eligible to take in the selected term"
 *
 * Why this is needed:
 * During schedule building, the advisor/coordinator needs to identify all non-mandatory courses
 * that the student can legally register for in the given term.
 *
 * Business Rules & Filters enforced:
 * 1. Exclude Completed Courses: Retrieved from AcademicRecord (status COMPLETED or passing grade).
 * 2. Exclude Unmet Prerequisites: All prerequisite course codes must exist in student's completed courses.
 * 3. Exclude Courses Not Offered in Season: Course offeringSeason must contain the active term season (Winter/Spring/Summer).
 * 4. Published Offerings Only: The course must have an active CourseOffering marked as 'published' for the term.
 * 5. Semester Progression & Major: Course major must align with student's major/faculty and recommended semester must follow progression.
 * 6. Exclude Already Selected Courses: Omit courses already added to the student's DraftSchedule.
 * 7. Exclude Mandatory Courses: Failed courses and unattended core courses are handled as mandatory candidates (Req 61),
 *    so they are omitted here to keep "other eligible courses" strictly non-mandatory.
 */
const getEligibleOtherCourses = async (student, termIdentifier) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');
  const seasonMatch = (termDoc?.name || termName).match(/^(Winter|Spring|Summer)/i);
  const season = seasonMatch
    ? `${seasonMatch[1][0].toUpperCase()}${seasonMatch[1].slice(1).toLowerCase()}`
    : 'Winter';

  // 1. Student Academic Records
  const records = await AcademicRecord.find({ student: student._id }).populate('course').lean();
  const completedCourseCodes = new Set();
  const attemptedCourseIds = new Set();
  const failedCourseCodes = new Set();

  records.forEach((r) => {
    if (!r.course) return;
    const code = r.course.courseCode;
    const idStr = r.course._id.toString();
    attemptedCourseIds.add(idStr);

    const isCompleted =
      r.status === 'COMPLETED' ||
      ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'P', 'PASS'].includes(r.grade);
    const isFailed = r.status === 'FAILED' || ['F', 'FF', 'FAIL'].includes(r.grade);

    if (isCompleted) completedCourseCodes.add(code);
    if (isFailed) failedCourseCodes.add(code);
  });

  // 2. Approved Course Removal Requests
  const approvedRemovals = await MandatoryCourseRemovalRequest.find({
    student: student._id,
    status: 'APPROVED',
  }).lean();
  const approvedRemovalCourseCodes = new Set();
  for (const rem of approvedRemovals) {
    if (rem.course) {
      const c = await Course.findById(rem.course).select('courseCode').lean();
      if (c) approvedRemovalCourseCodes.add(c.courseCode);
    }
  }

  // 3. Courses already in Draft Schedule
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  }).lean();

  const coursesInDraft = new Set();
  if (draft) {
    (draft.courses || []).forEach((c) => coursesInDraft.add(c.courseCode));
    (draft.slots || []).forEach((s) => coursesInDraft.add(s.courseCode));
  }

  // 4. Identify Unattended Mandatory Core Courses (Semesters <= student.currentSemester)
  const curriculumCoreCourses = await Course.find({
    status: 'ACTIVE',
    faculty: student.faculty,
    major: { $in: [student.major, 'BOTH'] },
    courseType: 'core',
  }).lean();

  const unattendedMandatoryCodes = new Set();
  curriculumCoreCourses.forEach((c) => {
    const idStr = c._id.toString();
    const notAttempted = !attemptedCourseIds.has(idStr);
    const notRemoved = !approvedRemovalCourseCodes.has(c.courseCode);
    const semMatch = (c.recommendedSemester || []).some((sem) => sem <= student.currentSemester);
    if (notAttempted && notRemoved && semMatch) {
      unattendedMandatoryCodes.add(c.courseCode);
    }
  });

  // 5. Query Published Offerings for the selected term
  const offeringQuery = { publicationStatus: 'published' };
  if (termDoc) {
    offeringQuery.term = termDoc._id;
  }
  const publishedOfferings = await CourseOffering.find(offeringQuery).populate('course').lean();

  const eligibleCourses = [];
  const seenCourseCodes = new Set();

  for (const offering of publishedOfferings) {
    const course = offering.course;
    if (!course || course.status === 'INACTIVE') continue;
    if (seenCourseCodes.has(course.courseCode)) continue;

    // Exclude completed courses
    if (completedCourseCodes.has(course.courseCode)) continue;

    // Exclude courses already added to current draft
    if (coursesInDraft.has(course.courseCode)) continue;

    // Exclude mandatory course candidates (failed or unattended core, unless removal approved)
    const isFailedMandatory =
      failedCourseCodes.has(course.courseCode) && !approvedRemovalCourseCodes.has(course.courseCode);
    const isUnattendedMandatory = unattendedMandatoryCodes.has(course.courseCode);
    if (isFailedMandatory || isUnattendedMandatory) continue;

    // Exclude courses not offered in the selected season
    if (course.offeringSeason && course.offeringSeason.length > 0 && !course.offeringSeason.includes(season)) {
      continue;
    }

    // Exclude courses with unmet prerequisites
    const unmetPrereqs = (course.prerequisites || []).filter(
      (prereq) => !completedCourseCodes.has(prereq)
    );
    if (unmetPrereqs.length > 0) continue;

    // Check semester progression and offering eligibility
    const matchesGroup = offering.eligibleGroups?.some(
      (g) => (g.major === student.major || g.major === 'BOTH') && g.semester === student.currentSemester
    );
    const matchesProgression = (course.recommendedSemester || []).some(
      (sem) => sem <= student.currentSemester
    );
    const matchesMajor = ['BOTH', student.major].includes(course.major);

    if (!matchesGroup && !(matchesProgression && matchesMajor)) {
      continue;
    }

    seenCourseCodes.add(course.courseCode);
    eligibleCourses.push({
      courseId: course._id,
      offeringId: offering._id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      creditHours: course.creditHours,
      courseType: course.courseType,
      lectureHours: course.lectureHours || 0,
      tutorialHours: course.tutorialHours || 0,
      labHours: course.labHours || 0,
      offeringSeason: course.offeringSeason || [],
      prerequisites: course.prerequisites || [],
      recommendedSemester: course.recommendedSemester || [],
      instructors: offering.instructors || [],
    });
  }

  return {
    term: termName,
    season,
    totalEligibleCourses: eligibleCourses.length,
    eligibleCourses,
  };
};

/**
 * Requirement 73:
 * "view the selected, allowed, extra and remaining credit hours while building an advising student's schedule"
 *
 * Why this is needed:
 * While creating or updating a draft schedule, advisors and coordinators must have live visibility into:
 * 1. Allowed credit hours: The student's semester allowance (34 for sem 3-4, 30 for sem 5-6, 28 for sem 7, 24 for sem 8+),
 *    with a 25% reduction (rounded up) applied if the student is on probation (GPA >= 3.70 on the GUC scale).
 * 2. Extra credit hours: Sum of hours approved by the coordinator via ExtraHoursRequest for this term.
 * 3. Total allowed: allowed hours + approved extra hours.
 * 4. Selected credit hours: Sum of credit hours of courses currently included in the student's DraftSchedule.
 * 5. Remaining credit hours: totalAllowedHours - selectedCreditHours (and flag if over limit).
 */
const getCreditHoursSummary = async (student, termIdentifier) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Allowed credit hours
  const allowedCreditHours = calculateCreditHourAllowance(student);

  // 2. Extra credit hours from approved ExtraHoursRequest
  let extraCreditHours = 0;
  const extraQuery = {
    student: student._id,
    status: 'APPROVED',
  };
  if (termDoc) {
    extraQuery.term = termDoc._id;
  }
  const approvedExtra = await ExtraHoursRequest.find(extraQuery).lean();
  extraCreditHours = approvedExtra.reduce((sum, r) => sum + (r.requestedCreditHours || 0), 0);

  const totalAllowedHours = allowedCreditHours + extraCreditHours;

  // 3. Current selected hours in draft schedule
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  }).lean();

  let selectedCreditHours = 0;
  const selectedCourses = [];

  if (draft) {
    if (draft.courses && draft.courses.length > 0) {
      for (const c of draft.courses) {
        selectedCreditHours += c.creditHours || 0;
        selectedCourses.push({
          courseId: c.course,
          courseCode: c.courseCode,
          courseName: c.courseName,
          creditHours: c.creditHours || 0,
          isMandatory: Boolean(c.isMandatory),
        });
      }
    } else if (draft.slots && draft.slots.length > 0) {
      const uniqueCodes = [...new Set(draft.slots.map((s) => s.courseCode).filter(Boolean))];
      const catalogCourses = await Course.find({ courseCode: { $in: uniqueCodes } }).lean();
      const catalogMap = new Map(catalogCourses.map((c) => [c.courseCode, c]));

      for (const code of uniqueCodes) {
        const cat = catalogMap.get(code);
        const hours = cat?.creditHours || 0;
        selectedCreditHours += hours;
        selectedCourses.push({
          courseId: cat?._id,
          courseCode: code,
          courseName: cat?.courseName || code,
          creditHours: hours,
          isMandatory: false,
        });
      }
    }
  }

  const remainingCreditHours = totalAllowedHours - selectedCreditHours;

  return {
    studentId: student.studentId,
    term: termName,
    allowedCreditHours,
    extraCreditHours,
    totalAllowedHours,
    selectedCreditHours,
    remainingCreditHours,
    isOverLimit: selectedCreditHours > totalAllowedHours,
    selectedCourses,
  };
};

module.exports = {
  calculateCreditHourAllowance,
  checkBachelorProjectEligibility,
  validateBachelorProjectConstraints,
  calculateScheduleStatus,
  processRemovalRequest,
  resolveAcademicTerm,
  getEligibleOtherCourses,
  getCreditHoursSummary,
};