// Requirements: 54, 55, 56 — transcript data

const Student = require('../models/Student');
const AcademicRecord = require('../models/AcademicRecord');
const mongoose = require('mongoose');

const GRADE_POINTS = {
  'A+': 0.7, 'A': 1.0, 'A-': 1.3, 'B+': 1.7, 'B': 2.0, 'B-': 2.3,
  'C+': 2.7, 'C': 3.0, 'C-': 3.3, 'D+': 3.7, 'D': 4.0, 'F': 5.0, 'FF': 5.0,
};

const normalizeAcademicYear = (year) => year.replace(/[/-]/g, '-');

/**
 * Fetches and structures transcript data with cumulative GPA and term breakdowns
 */
const buildTranscriptData = async (studentIdentifier, academicYear, requestingUser) => {
  if (!studentIdentifier || !academicYear) {
    const err = new Error('Student identifier and academic year are required');
    err.statusCode = 400;
    throw err;
  }

  // 1. Locate Student Record
  const isObjectId = mongoose.Types.ObjectId.isValid(studentIdentifier);
  const lookupQuery = isObjectId
    ? { $or: [{ _id: studentIdentifier },{ user: studentIdentifier }, { studentId: studentIdentifier }] }
    : { studentId: studentIdentifier };

  const student = await Student.findOne(lookupQuery)
    .populate({ path: 'user', select: 'fullName email' })
    .populate({ path: 'advisor', populate: { path: 'user', select: 'fullName' } });

  if (!student) {
    const err = new Error('Student record not found');
    err.statusCode = 404;
    throw err;
  }

  // 2. Access Enforcement: Advising Students can ONLY view/download their OWN transcript
  if (requestingUser.role === 'STUDENT') {
    const loggedInUserId = (requestingUser._id || requestingUser.id).toString();
    const studentUserId = student.user ? student.user._id.toString() : '';

    if (loggedInUserId !== studentUserId) {
      const err = new Error('Forbidden: You are only allowed to access your own transcript');
      err.statusCode = 403;
      throw err;
    }

    if (student.studentType !== 'ADVISING') {
      const err = new Error('Access restricted to advising students');
      err.statusCode = 403;
      throw err;
    }
  }

  // 3. Query All Academic Records
  const allStudentRecords = await AcademicRecord.find({ student: student._id })
    .populate('course')
    .populate('term')
    .lean();

  // 4. Group by Term Seasons
  const terms = {
    WINTER: [],
    SPRING: [],
    SUMMER: [],
    FIRST_MAKEUP: [],
    SECOND_MAKEUP: [],
  };

  let yearCreditsAttempted = 0;
  let yearCreditsEarned = 0;
  let yearQualityPoints = 0;
  let totalGradedYearCredits = 0;

  allStudentRecords.forEach((rec) => {
    if (!rec.course) return;

    const isCurrentSelectedYear =
      normalizeAcademicYear(rec.academicYear) === normalizeAcademicYear(academicYear);
    const creditHours = rec.course.creditHours || 0;
    const numericGrade = GRADE_POINTS[rec.grade];

    if (isCurrentSelectedYear) {
      const coursePayload = {
        courseCode: rec.course.courseCode,
        courseName: rec.course.courseName,
        creditHours: creditHours,
        grade: rec.grade || 'N/A',
        status: rec.status,
        semester: rec.semester,
      };

      const season = rec.termSeason ? rec.termSeason.toUpperCase() : 'WINTER';
      if (terms[season]) {
        terms[season].push(coursePayload);
      }

      yearCreditsAttempted += creditHours;
      if (rec.status === 'COMPLETED' && rec.grade !== 'F' && rec.grade !== 'FF') {
        yearCreditsEarned += creditHours;
      }

      if (numericGrade !== undefined && rec.status === 'COMPLETED') {
        yearQualityPoints += numericGrade * creditHours;
        totalGradedYearCredits += creditHours;
      }
    }
  });

  const academicYearGPA =
    totalGradedYearCredits > 0
      ? parseFloat((yearQualityPoints / totalGradedYearCredits).toFixed(2))
      : 0;

  const cumulativeGPA = student.gpa !== undefined ? student.gpa : 0.0;
  const advisorName = student.advisor?.user?.fullName || 'Unassigned';

  return {
    studentDetails: {
      studentId: student.studentId,
      studentName: student.user ? student.user.fullName : 'N/A',
      gucEmail: student.user ? student.user.email : 'N/A',
      major: student.major,
      faculty: student.faculty,
      advisor: advisorName,
      cumulativeGPA: cumulativeGPA,
      currentSemester: student.currentSemester || 'N/A',
    },
    academicYear,
    summary: {
      academicYearGPA: academicYearGPA,
      totalCreditsAttempted: yearCreditsAttempted,
      totalCreditsEarned: yearCreditsEarned,
    },
    transcript: {
      winter: terms.WINTER,
      spring: terms.SPRING,
      summer: terms.SUMMER,
      firstMakeup: terms.FIRST_MAKEUP,
      secondMakeup: terms.SECOND_MAKEUP,
    },
    slots: [
      { key: 'winter', label: `Winter ${String(academicYear).split('-')[0] || academicYear}`, courses: terms.WINTER },
      { key: 'springMakeup', label: `Spring ${String(academicYear).split('-')[1] || academicYear} Makeup`, courses: terms.FIRST_MAKEUP },
      { key: 'spring', label: `Spring ${String(academicYear).split('-')[1] || academicYear}`, courses: terms.SPRING },
      { key: 'summerRound1', label: `Summer ${String(academicYear).split('-')[1] || academicYear} Round 1`, courses: terms.SUMMER },
      { key: 'summerRound2', label: `Summer ${String(academicYear).split('-')[1] || academicYear} Round 2`, courses: [] },
      { key: 'summerSeptemberMakeup', label: `Summer ${String(academicYear).split('-')[1] || academicYear} September Makeup`, courses: terms.SECOND_MAKEUP },
    ],
  };
};

module.exports = { buildTranscriptData };
