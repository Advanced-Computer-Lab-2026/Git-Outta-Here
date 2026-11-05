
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
const CourseSlot = require('../models/CourseSlot');

const ENGLISH_COURSES = ['AS 102', 'SM 101', 'CPS 402', 'RPW 401'];
const HUMANITIES_COURSE_CODES = ['DE 101', 'DE 202', 'DE 303', 'DE 404', 'HUMA 1001', 'MNGT 601'];

// const REMOVAL_REASONS = {
//   FIRST_MAKEUP: "First makeup eligibility",
//   SECOND_MAKEUP: "Second makeup eligibility (1-2 failed courses)",
//   INCORRECT_DESIGNATION: "Incorrect mandatory designation",
//   HOURS_EXCEEDED: "Completed more than 157 hours",
//   RESTRICTED_PAIR: "Avoid restricted pairs (CS/Math/Physics) in same term"
// };

/**
 * Requirements 59 & 73:
 * "view an advising student's advising reason, system-calculated credit-hour allowance, schedule status..."
 * "view the selected, allowed, extra and remaining credit hours while building an advising student's schedule"
 *
 * Why this is needed:
 * Implements the official credit hour allowance scale based on student's semester progression:
 * - Semesters 1-2: 34 credit hours (freshman standard load)
 * - Semesters 3-4: 34 credit hours
 * - Semesters 5-6: 30 credit hours
 * - Semester 7: 28 credit hours
 * - Semester 8+: 24 credit hours
 *
 * Probation rule (GUC scale):
 * Probation is defined as GPA >= 3.70 (or academicStanding === 'PROBATION').
 * Probation students receive 25% fewer hours than standard allowance (decimals rounded up).
 */
const calculateCreditHourAllowance = (student) => {
  let allowance = 0;
  const sem = student.currentSemester;

  // Standard Allowances by semester progression
  if (sem >= 3 && sem <= 4) allowance = 34;
  else if (sem >= 5 && sem <= 6) allowance = 30;
  else if (sem === 7) allowance = 28;
  else if (sem >= 8) allowance = 24;
  else allowance = 34; // Default for semesters 1-2 (standard freshman load)

  // Probation Adjustment: GPA 3.70 or above receives 25% reduction rounded up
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
 * Requirements 69 & 71:
 * "getUnresolvedMandatoryCourses(student, termIdentifier)"
 *
 * Why this is needed:
 * Determines which mandatory courses for the student (failed core courses or unattended core
 * curriculum courses up to the student's current semester that are offered in the active term)
 * have NOT yet been scheduled into the student's draft schedule and do NOT have an approved
 * MandatoryCourseRemovalRequest.
 * Enforces that an advisor cannot add non-mandatory courses until mandatory requirements are satisfied.
 */
const getUnresolvedMandatoryCourses = async (student, termIdentifier) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Student Academic Records
  const records = await AcademicRecord.find({ student: student._id }).populate('course').lean();
  const attemptedCourseIds = new Set();
  const failedCourses = [];

  records.forEach((r) => {
    if (!r.course) return;
    const idStr = r.course._id.toString();
    attemptedCourseIds.add(idStr);

    const isFailed = r.status === 'FAILED' || ['F', 'FF', 'FAIL'].includes(r.grade);
    if (isFailed) {
      failedCourses.push({
        courseId: r.course._id,
        courseCode: r.course.courseCode,
        courseName: r.course.courseName,
        creditHours: r.course.creditHours || 0,
        reason: 'Failed in previous semester',
      });
    }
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

  // 4. Published Offerings in current term (mandatory courses must be offered in this term)
  const offeringQuery = { publicationStatus: 'published' };
  if (termDoc) {
    offeringQuery.term = termDoc._id;
  }
  const publishedOfferings = await CourseOffering.find(offeringQuery).populate('course').lean();
  const offeredCourseMap = new Map();
  for (const off of publishedOfferings) {
    if (off.course && off.course.status !== 'INACTIVE') {
      offeredCourseMap.set(off.course.courseCode, off.course);
    }
  }

  // 5. Unresolved failed courses (must be offered, not waived, and not in draft)
  const unresolvedFailed = failedCourses.filter(
    (c) =>
      offeredCourseMap.has(c.courseCode) &&
      !approvedRemovalCourseCodes.has(c.courseCode) &&
      !coursesInDraft.has(c.courseCode)
  );

  // 6. Unattended core courses (recommendedSemester <= currentSemester, offered, not attempted, not waived, not in draft)
  const curriculumCoreCourses = await Course.find({
    status: 'ACTIVE',
    faculty: student.faculty,
    major: { $in: [student.major, 'BOTH'] },
    courseType: 'core',
  }).lean();

  const unattendedCourses = [];
  curriculumCoreCourses.forEach((c) => {
    const idStr = c._id.toString();
    const notAttempted = !attemptedCourseIds.has(idStr);
    const notRemoved = !approvedRemovalCourseCodes.has(c.courseCode);
    const notInDraft = !coursesInDraft.has(c.courseCode);
    const isOffered = offeredCourseMap.has(c.courseCode);
    const semMatch = (c.recommendedSemester || []).some((sem) => sem <= student.currentSemester);

    if (notAttempted && notRemoved && notInDraft && isOffered && semMatch) {
      unattendedCourses.push({
        courseId: c._id,
        courseCode: c.courseCode,
        courseName: c.courseName,
        creditHours: c.creditHours || 0,
        reason: 'Required core course not yet attended',
      });
    }
  });

  return [...unresolvedFailed, ...unattendedCourses];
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

  const unresolvedMandatory = await getUnresolvedMandatoryCourses(student, termIdentifier);

  return {
    term: termName,
    season,
    totalEligibleCourses: eligibleCourses.length,
    eligibleCourses,
    unresolvedMandatoryCourses: unresolvedMandatory,
    hasUnresolvedMandatory: unresolvedMandatory.length > 0,
    canAddNonMandatory: unresolvedMandatory.length === 0,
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

/**
 * Requirement 71:
 * "add an eligible non-mandatory course to an advising student's draft schedule"
 *
 * Why this is needed:
 * Allows Advisors and Coordinators to enrich a student's draft schedule with eligible elective
 * or non-mandatory core courses. Verifies that the course is strictly eligible, non-mandatory,
 * and does not breach the student's credit hour ceiling.
 */
const addNonMandatoryCourse = async (student, termIdentifier, courseIdentifier) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Locate Course
  const isObjectId = mongoose.Types.ObjectId.isValid(courseIdentifier);
  const courseQuery = isObjectId
    ? { $or: [{ _id: courseIdentifier }, { courseCode: courseIdentifier }] }
    : { courseCode: courseIdentifier };
  const course = await Course.findOne(courseQuery);
  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  // 2. Fetch or initialize DraftSchedule
  let draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    draft = await DraftSchedule.create({
      student: student._id,
      term: termName,
      courses: [],
      slots: [],
      status: 'ACTIVE',
    });
  }

  // 3. Ensure course is not already present in the draft
  const alreadyInDraft =
    (draft.courses || []).some((c) => c.courseCode === course.courseCode) ||
    (draft.slots || []).some((s) => s.courseCode === course.courseCode);
  if (alreadyInDraft) {
    const error = new Error(`Course ${course.courseCode} is already included in this draft schedule`);
    error.statusCode = 400;
    throw error;
  }

  // 4. Verify eligibility (prerequisites, season, offerings, non-mandatory)
  const eligibilityResult = await getEligibleOtherCourses(student, termIdentifier);
  const isEligible = eligibilityResult.eligibleCourses.some((c) => c.courseCode === course.courseCode);
  if (!isEligible) {
    const error = new Error(`Course ${course.courseCode} is not eligible for this student in term ${termName}`);
    error.statusCode = 400;
    throw error;
  }

  // 5. Enforce mandatory courses completion first (Requirements 69 & 71)
  // Non-mandatory courses cannot be added until all mandatory courses for the term are finished
  // (added to draft schedule) or have an approved removal request.
  const unresolvedMandatory = await getUnresolvedMandatoryCourses(student, termIdentifier);
  if (unresolvedMandatory.length > 0) {
    const codes = [...new Set(unresolvedMandatory.map((c) => c.courseCode))].join(', ');
    const error = new Error(
      `Cannot add non-mandatory course '${course.courseCode}'. All mandatory courses must be added to the draft schedule or have an approved removal request first. Unresolved mandatory courses: ${codes}`
    );
    error.statusCode = 400;
    throw error;
  }

  // 6. Enforce credit hour ceiling
  const creditSummary = await getCreditHoursSummary(student, termIdentifier);
  const newTotalSelected = creditSummary.selectedCreditHours + (course.creditHours || 0);
  if (newTotalSelected > creditSummary.totalAllowedHours) {
    const error = new Error(
      `Credit hour limit exceeded. Allowed: ${creditSummary.totalAllowedHours}, Requested: ${newTotalSelected}`
    );
    error.statusCode = 400;
    throw error;
  }

  // 6. Append course to draft schedule
  draft.courses.push({
    course: course._id,
    courseCode: course.courseCode,
    courseName: course.courseName,
    creditHours: course.creditHours || 0,
    isMandatory: false,
  });
  await draft.save();

  // 7. Progress student workflow status to Draft
  if (['Not Started', 'Not Opened'].includes(student.workflowStatus)) {
    student.workflowStatus = 'Draft';
    await student.save();
  }

  const updatedSummary = await getCreditHoursSummary(student, termIdentifier);

  return {
    draft,
    addedCourse: {
      courseId: course._id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      creditHours: course.creditHours,
    },
    creditHoursSummary: updatedSummary,
  };
};

/**
 * Requirement 72:
 * "remove a non-mandatory course from an advising student's draft schedule"
 *
 * Why this is needed:
 * Allows Advisors and Coordinators to remove an elective/non-mandatory course from the draft
 * schedule. Verifies that mandatory courses cannot be bypassed here (they require the formal
 * removal request flow). Also atomically releases seats for any assigned slots of that course.
 */
const removeNonMandatoryCourse = async (student, termIdentifier, courseIdentifier) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Locate Course
  const isObjectId = mongoose.Types.ObjectId.isValid(courseIdentifier);
  const courseQuery = isObjectId
    ? { $or: [{ _id: courseIdentifier }, { courseCode: courseIdentifier }] }
    : { courseCode: courseIdentifier };
  const course = await Course.findOne(courseQuery);
  const targetCode = course ? course.courseCode : courseIdentifier;

  // 2. Fetch DraftSchedule
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // 3. Verify course is in draft
  const courseEntry = (draft.courses || []).find((c) => c.courseCode === targetCode);
  const hasSlots = (draft.slots || []).some((s) => s.courseCode === targetCode);
  if (!courseEntry && !hasSlots) {
    const error = new Error(`Course ${targetCode} is not in the student's draft schedule`);
    error.statusCode = 404;
    throw error;
  }

  // 4. Check mandatory restriction
  if (courseEntry && courseEntry.isMandatory) {
    const error = new Error(
      `Course ${targetCode} is mandatory and cannot be removed directly. Please submit a mandatory course removal request.`
    );
    error.statusCode = 400;
    throw error;
  }

  // Check if course is a failed course not approved for removal
  const records = await AcademicRecord.find({ student: student._id }).populate('course').lean();
  const failedCodes = new Set(
    records
      .filter((r) => r.status === 'FAILED' || ['F', 'FF'].includes(r.grade))
      .map((r) => r.course?.courseCode)
      .filter(Boolean)
  );
  const approvedRemovals = await MandatoryCourseRemovalRequest.find({
    student: student._id,
    status: 'APPROVED',
  }).lean();
  const approvedRemovalCodes = new Set();
  for (const rem of approvedRemovals) {
    if (rem.course) {
      const c = await Course.findById(rem.course).select('courseCode').lean();
      if (c) approvedRemovalCodes.add(c.courseCode);
    }
  }

  if (failedCodes.has(targetCode) && !approvedRemovalCodes.has(targetCode)) {
    const error = new Error(
      `Course ${targetCode} is mandatory due to prior failure. Submit a mandatory course removal request instead.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 5. Atomically release seats for any assigned slots of this course
  const slotsToRemove = (draft.slots || []).filter((s) => s.courseCode === targetCode);
  for (const slot of slotsToRemove) {
    if (slot.slotId) {
      await CourseSlot.findByIdAndUpdate(slot.slotId, { $inc: { assignedCount: -1 } });
    }
  }

  // 6. Remove course and its slots from draft
  draft.courses = (draft.courses || []).filter((c) => c.courseCode !== targetCode);
  draft.slots = (draft.slots || []).filter((s) => s.courseCode !== targetCode);
  await draft.save();

  const updatedSummary = await getCreditHoursSummary(student, termIdentifier);

  return {
    draft,
    removedCourseCode: targetCode,
    releasedSlotsCount: slotsToRemove.length,
    creditHoursSummary: updatedSummary,
  };
};

/**
 * Requirement 74:
 * "save an advising student's incomplete schedule as a draft and continue editing it later"
 *
 * Why this is needed:
 * Allows Advisors and Coordinators to view and save an incomplete draft schedule at any point
 * without requiring full validation or complete slot assignments, so work can be resumed later.
 */
const getDraftSchedule = async (student, termIdentifier) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  let draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });

  if (!draft) {
    draft = await DraftSchedule.create({
      student: student._id,
      term: termName,
      courses: [],
      slots: [],
      status: 'ACTIVE',
    });
  }

  const creditHoursSummary = await getCreditHoursSummary(student, termIdentifier);

  return {
    draft,
    studentDetails: {
      studentId: student.studentId,
      studentName: student.user ? student.user.fullName : 'N/A',
      workflowStatus: student.workflowStatus,
      currentSemester: student.currentSemester,
      major: student.major,
      faculty: student.faculty,
    },
    creditHoursSummary,
  };
};

const saveDraftSchedule = async (student, termIdentifier, draftData = {}) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  let draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });

  if (!draft) {
    draft = new DraftSchedule({
      student: student._id,
      term: termName,
      courses: [],
      slots: [],
      status: 'ACTIVE',
    });
  }

  if (Array.isArray(draftData.courses)) {
    draft.courses = draftData.courses;
  }
  if (Array.isArray(draftData.slots)) {
    draft.slots = draftData.slots;
  }
  draft.status = 'ACTIVE';
  await draft.save();

  student.workflowStatus = 'Draft';
  await student.save();

  const creditHoursSummary = await getCreditHoursSummary(student, termIdentifier);

  return {
    draft,
    creditHoursSummary,
  };
};

/**
 * Helper: Detect whether two timetable slots overlap in day and time range.
 * Two slots on the same day clash if slotA.startTime < slotB.endTime AND slotB.startTime < slotA.endTime.
 */
const doSlotsOverlap = (slotA, slotB) => {
  if (!slotA.day || !slotB.day || slotA.day !== slotB.day) return false;
  if (!slotA.startTime || !slotA.endTime || !slotB.startTime || !slotB.endTime) return false;
  return slotA.startTime < slotB.endTime && slotB.startTime < slotA.endTime;
};

/**
 * Requirement 75:
 * "select a chosen course and view its available lecture, tutorial and lab slots with remaining capacities"
 *
 * Why this is needed:
 * Allows Advisors and Coordinators to view all scheduled slots for a chosen course in the active term,
 * categorized into lecture, tutorial, and lab groups, with live remaining seat counts and availability flags
 * so they can select feasible, non-full slots for an advising student.
 */
const getCourseSlotsWithCapacity = async (courseIdentifier, termIdentifier, student = null) => {
  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Locate Course
  const isObjectId = mongoose.Types.ObjectId.isValid(courseIdentifier);
  const courseQuery = isObjectId
    ? { $or: [{ _id: courseIdentifier }, { courseCode: courseIdentifier }] }
    : { courseCode: courseIdentifier };
  const course = await Course.findOne(courseQuery).lean();
  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  // Requirement 75: "select a chosen course and view its available lecture, tutorial and lab slots"
  // If an advising student context is provided, ensure this course is selected in the student's draft schedule first
  if (student) {
    const draft = await DraftSchedule.findOne({
      student: student._id,
      term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
    });
    const isCourseSelected = (draft?.courses || []).some(
      (c) =>
        (c.course && c.course.toString() === course._id.toString()) ||
        c.courseCode === course.courseCode
    );
    if (!isCourseSelected) {
      const error = new Error(
        `Course ${course.courseCode} must be selected in the advising student's draft schedule first before viewing its slots.`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // 2. Locate Offering for this course and term
  const offeringQuery = { course: course._id };
  if (termDoc) {
    offeringQuery.term = termDoc._id;
  }
  let offering = await CourseOffering.findOne({ ...offeringQuery, publicationStatus: 'published' }).lean();
  if (!offering) {
    offering = await CourseOffering.findOne(offeringQuery).lean();
  }
  if (!offering) {
    const error = new Error(`No course offering found for ${course.courseCode} in term ${termName}`);
    error.statusCode = 404;
    throw error;
  }

  // 3. Fetch all slots for this offering
  const slots = await CourseSlot.find({ offering: offering._id })
    .sort({ type: 1, groupNumber: 1 })
    .lean();

  const formattedSlots = slots.map((s) => {
    const remaining = Math.max(0, s.maxCapacity - (s.assignedCount || 0));
    return {
      slotId: s._id,
      offeringId: s.offering,
      termId: s.term,
      type: s.type,
      groupNumber: s.groupNumber,
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room,
      maxCapacity: s.maxCapacity,
      assignedCount: s.assignedCount || 0,
      remainingCapacity: remaining,
      isAvailable: remaining > 0,
      instructor: offering.instructors?.[0] || 'TBA',
    };
  });

  const categorized = {
    lectures: formattedSlots.filter((s) => s.type === 'lecture'),
    tutorials: formattedSlots.filter((s) => s.type === 'tutorial'),
    labs: formattedSlots.filter((s) => s.type === 'lab'),
  };

  return {
    course: {
      courseId: course._id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      creditHours: course.creditHours,
      lectureHours: course.lectureHours || 0,
      tutorialHours: course.tutorialHours || 0,
      labHours: course.labHours || 0,
    },
    term: termName,
    offeringId: offering._id,
    slots: categorized,
    allSlots: formattedSlots,
    totalSlotsCount: formattedSlots.length,
  };
};

/**
 * Requirement 76:
 * "assign a student's lecture, tutorial and lab slots for a selected course.
 *  The action must prevent overlapping slots and must update remaining capacity atomically
 *  so two users cannot take the same final seat."
 *
 * Why this is needed:
 * Allows Advisors/Coordinators to assign the student to specific lecture, tutorial, and lab groups.
 * Enforces two critical constraints:
 * 1. Timetable collision prevention: No two assigned slots on the student's timetable may overlap in day and time.
 * 2. Atomic concurrency control: Uses conditional updates ($expr: { $lt: ['$assignedCount', '$maxCapacity'] })
 *    to prevent overbooking the last seat when concurrent users attempt to register simultaneously.
 *    If any slot fails, a rollback mechanism reverses previous increments.
 */
const assignCourseSlots = async (student, termIdentifier, slotIds = [], courseIdentifier = null) => {
  if (!Array.isArray(slotIds) || slotIds.length === 0) {
    const error = new Error('At least one slotId must be provided');
    error.statusCode = 400;
    throw error;
  }

  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Fetch student's DraftSchedule
  let draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    draft = await DraftSchedule.create({
      student: student._id,
      term: termName,
      courses: [],
      slots: [],
      status: 'ACTIVE',
    });
  }

  // 2. Fetch all requested CourseSlots with offering & course
  const incomingSlots = await CourseSlot.find({ _id: { $in: slotIds } })
    .populate({ path: 'offering', populate: { path: 'course' } });

  if (incomingSlots.length !== slotIds.length) {
    const error = new Error('One or more requested course slots could not be found');
    error.statusCode = 404;
    throw error;
  }

  // Requirement 76: "assign a student's lecture, tutorial and lab slots for a selected course"
  // (a) Verify all requested slots belong to the same course
  const firstCourse = incomingSlots[0].offering?.course;
  if (!firstCourse) {
    const error = new Error('Course associated with the requested slots could not be found');
    error.statusCode = 404;
    throw error;
  }

  for (const s of incomingSlots) {
    const sCourse = s.offering?.course;
    if (!sCourse || sCourse._id.toString() !== firstCourse._id.toString()) {
      const error = new Error('All assigned slots in a batch must belong to the same selected course');
      error.statusCode = 400;
      throw error;
    }
  }

  // (b) If courseIdentifier was explicitly provided, verify it matches the slots' course
  if (courseIdentifier) {
    const matchesExplicit =
      firstCourse.courseCode === courseIdentifier ||
      firstCourse._id.toString() === courseIdentifier.toString();
    if (!matchesExplicit) {
      const error = new Error(
        `Requested slots belong to course ${firstCourse.courseCode}, but courseIdentifier was specified as ${courseIdentifier}`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // (c) Crucial check: Ensure that the course is selected and added to the student's draft schedule first
  const isCourseSelected = (draft.courses || []).some(
    (c) =>
      (c.course && c.course.toString() === firstCourse._id.toString()) ||
      c.courseCode === firstCourse.courseCode
  );

  if (!isCourseSelected) {
    const error = new Error(
      `Course ${firstCourse.courseCode} must be selected and added to the draft schedule first before assigning its slots.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 3. Collision check among incoming slots themselves
  for (let i = 0; i < incomingSlots.length; i++) {
    for (let j = i + 1; j < incomingSlots.length; j++) {
      if (doSlotsOverlap(incomingSlots[i], incomingSlots[j])) {
        const error = new Error(
          `Timetable clash between requested slots: ${incomingSlots[i].offering?.course?.courseCode} (${incomingSlots[i].type} on ${incomingSlots[i].day} ${incomingSlots[i].startTime}-${incomingSlots[i].endTime}) overlaps with ${incomingSlots[j].offering?.course?.courseCode} (${incomingSlots[j].type} on ${incomingSlots[j].day} ${incomingSlots[j].startTime}-${incomingSlots[j].endTime})`
        );
        error.statusCode = 400;
        throw error;
      }
    }
  }

  // 4. Collision check against already assigned slots in draft
  for (const newSlot of incomingSlots) {
    for (const existingSlot of draft.slots || []) {
      if (existingSlot.slotId && existingSlot.slotId.toString() === newSlot._id.toString()) {
        const error = new Error(`Slot ${newSlot.groupNumber} for ${newSlot.type} is already assigned to this draft schedule`);
        error.statusCode = 400;
        throw error;
      }
      if (doSlotsOverlap(newSlot, existingSlot)) {
        const error = new Error(
          `Timetable clash: Slot for ${newSlot.offering?.course?.courseCode} (${newSlot.type} on ${newSlot.day} ${newSlot.startTime}-${newSlot.endTime}) overlaps with already assigned slot ${existingSlot.courseCode} (${existingSlot.componentType} on ${existingSlot.day} ${existingSlot.startTime}-${existingSlot.endTime})`
        );
        error.statusCode = 400;
        throw error;
      }
    }
  }

  // 5. Atomic Capacity Reservation with Rollback on Contention
  const reservedSlots = [];
  try {
    for (const slotDoc of incomingSlots) {
      const atomicUpdate = await CourseSlot.findOneAndUpdate(
        {
          _id: slotDoc._id,
          $expr: { $lt: ['$assignedCount', '$maxCapacity'] },
        },
        { $inc: { assignedCount: 1 } },
        { new: true }
      );

      if (!atomicUpdate) {
        const error = new Error(
          `Slot ${slotDoc.groupNumber} for ${slotDoc.type} of ${slotDoc.offering?.course?.courseCode || 'course'} is full. Capacity reached.`
        );
        error.statusCode = 400;
        throw error;
      }
      reservedSlots.push(slotDoc._id);
    }
  } catch (err) {
    for (const reservedId of reservedSlots) {
      await CourseSlot.findByIdAndUpdate(reservedId, { $inc: { assignedCount: -1 } });
    }
    throw err;
  }

  // 6. Append reserved slots to draft.slots and ensure course is tracked in draft.courses
  for (const slotDoc of incomingSlots) {
    const course = slotDoc.offering?.course;
    draft.slots.push({
      slotId: slotDoc._id,
      courseCode: course?.courseCode || 'UNKNOWN',
      courseName: course?.courseName || '',
      componentType: slotDoc.type,
      groupNumber: slotDoc.groupNumber,
      day: slotDoc.day,
      startTime: slotDoc.startTime,
      endTime: slotDoc.endTime,
      room: slotDoc.room,
      instructor: slotDoc.offering?.instructors?.[0] || 'TBA',
    });
  }

  await draft.save();

  if (['Not Started', 'Not Opened'].includes(student.workflowStatus)) {
    student.workflowStatus = 'Draft';
    await student.save();
  }

  const creditHoursSummary = await getCreditHoursSummary(student, termIdentifier);

  return {
    draft,
    assignedSlotsCount: incomingSlots.length,
    creditHoursSummary,
  };
};

/**
 * Requirement 77:
 * "change a student's assigned lecture, tutorial or lab slot.
 *  The action must prevent overlapping slots and must update remaining capacity atomically
 *  so two users cannot take the same final seat."
 *
 * Why this is needed:
 * Allows Advisors/Coordinators to move a student from one group slot to another (e.g. changing
 * tutorial group 1 to tutorial group 2). Must verify no collision with other slots on the timetable,
 * atomically reserve the new seat, release the old seat, and update the draft schedule.
 */
const changeAssignedSlot = async (student, termIdentifier, oldSlotId, newSlotId) => {
  if (!oldSlotId || !newSlotId) {
    const error = new Error('Both oldSlotId and newSlotId are required');
    error.statusCode = 400;
    throw error;
  }
  if (oldSlotId.toString() === newSlotId.toString()) {
    const error = new Error('New slot must be different from the currently assigned slot');
    error.statusCode = 400;
    throw error;
  }

  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Locate DraftSchedule
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // 2. Locate Old Slot in Draft
  const oldSlotIndex = (draft.slots || []).findIndex(
    (s) => s.slotId && s.slotId.toString() === oldSlotId.toString()
  );
  if (oldSlotIndex === -1) {
    const error = new Error('Current slot is not assigned in the student draft schedule');
    error.statusCode = 404;
    throw error;
  }
  const oldSlotEntry = draft.slots[oldSlotIndex];

  // 3. Locate Target New Slot
  const newSlot = await CourseSlot.findById(newSlotId).populate({
    path: 'offering',
    populate: { path: 'course' },
  });
  if (!newSlot) {
    const error = new Error('Target new slot not found');
    error.statusCode = 404;
    throw error;
  }

  // 4. Ensure same component type
  if (newSlot.type !== oldSlotEntry.componentType) {
    const error = new Error(
      `Cannot change slot of component type '${oldSlotEntry.componentType}' to '${newSlot.type}'. Types must match.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 5. Timetable collision check against all draft slots EXCLUDING oldSlot
  const otherDraftSlots = draft.slots.filter(
    (s) => !s.slotId || s.slotId.toString() !== oldSlotId.toString()
  );
  for (const existingSlot of otherDraftSlots) {
    if (doSlotsOverlap(newSlot, existingSlot)) {
      const error = new Error(
        `Timetable clash: New slot on ${newSlot.day} ${newSlot.startTime}-${newSlot.endTime} overlaps with already assigned slot ${existingSlot.courseCode} (${existingSlot.componentType} on ${existingSlot.day} ${existingSlot.startTime}-${existingSlot.endTime})`
      );
      error.statusCode = 400;
      throw error;
    }
  }

  // 6. Atomic Reservation on New Slot
  const reservedNew = await CourseSlot.findOneAndUpdate(
    {
      _id: newSlotId,
      $expr: { $lt: ['$assignedCount', '$maxCapacity'] },
    },
    { $inc: { assignedCount: 1 } },
    { new: true }
  );

  if (!reservedNew) {
    const error = new Error(
      `Target slot ${newSlot.groupNumber} (${newSlot.type}) is full. Capacity reached.`
    );
    error.statusCode = 400;
    throw error;
  }

  // 7. Atomic Release on Old Slot
  await CourseSlot.findByIdAndUpdate(oldSlotId, { $inc: { assignedCount: -1 } });

  // 8. Update DraftSchedule
  const course = newSlot.offering?.course;
  draft.slots[oldSlotIndex] = {
    slotId: newSlot._id,
    courseCode: course?.courseCode || oldSlotEntry.courseCode,
    courseName: course?.courseName || oldSlotEntry.courseName,
    componentType: newSlot.type,
    groupNumber: newSlot.groupNumber,
    day: newSlot.day,
    startTime: newSlot.startTime,
    endTime: newSlot.endTime,
    room: newSlot.room,
    instructor: newSlot.offering?.instructors?.[0] || 'TBA',
  };

  await draft.save();

  return {
    draft,
    message: 'Slot changed successfully',
    updatedSlot: draft.slots[oldSlotIndex],
  };
};

/**
 * Requirement 78:
 * "remove a student's assigned lecture, tutorial or lab slot.
 *  The action must prevent overlapping slots and must update remaining capacity atomically
 *  so two users cannot take the same final seat."
 *
 * Why this is needed:
 * Allows Advisors/Coordinators to de-assign a specific time slot from a student's draft schedule.
 * Automatically releases the occupied seat atomically ($inc: { assignedCount: -1 }) on the CourseSlot,
 * immediately freeing it up for other students in the registration system.
 */
const removeAssignedSlot = async (student, termIdentifier, slotId) => {
  if (!slotId) {
    const error = new Error('slotId is required');
    error.statusCode = 400;
    throw error;
  }

  const termDoc = await resolveAcademicTerm(termIdentifier);
  const termName = termDoc ? termDoc.name : (termIdentifier || 'Winter 2026');

  // 1. Locate DraftSchedule
  const draft = await DraftSchedule.findOne({
    student: student._id,
    term: { $in: [termName, termDoc ? termDoc._id.toString() : ''] },
  });
  if (!draft) {
    const error = new Error('Draft schedule not found');
    error.statusCode = 404;
    throw error;
  }

  // 2. Check if slot exists in draft
  const slotIndex = (draft.slots || []).findIndex(
    (s) => s.slotId && s.slotId.toString() === slotId.toString()
  );
  if (slotIndex === -1) {
    const error = new Error('Slot is not assigned in the student draft schedule');
    error.statusCode = 404;
    throw error;
  }

  const removedSlot = draft.slots[slotIndex];

  // 3. Atomically release the seat on CourseSlot
  await CourseSlot.findByIdAndUpdate(slotId, { $inc: { assignedCount: -1 } });

  // 4. Remove from draft.slots
  draft.slots.splice(slotIndex, 1);
  await draft.save();

  const creditHoursSummary = await getCreditHoursSummary(student, termIdentifier);

  return {
    draft,
    removedSlot,
    message: 'Slot removed and seat capacity released successfully',
    creditHoursSummary,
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
  getUnresolvedMandatoryCourses,
  getCreditHoursSummary,
  addNonMandatoryCourse,
  removeNonMandatoryCourse,
  getDraftSchedule,
  saveDraftSchedule,
  doSlotsOverlap,
  getCourseSlotsWithCapacity,
  assignCourseSlots,
  changeAssignedSlot,
  removeAssignedSlot,
};