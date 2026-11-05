const request = require('supertest');
const mongoose = require('mongoose');
const config = require('../config/env');
const app = require('../server');
const User = require('../models/User');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const Course = require('../models/Course');
const AcademicTerm = require('../models/AcademicTerm');
const AcademicRecord = require('../models/AcademicRecord');
const CourseOffering = require('../models/CourseOffering');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const DraftSchedule = require('../models/DraftSchedule');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');

jest.setTimeout(30000);

describe('Advising Schedule Phase 1 Tests (Requirements 70 & 73)', () => {
  let advisorToken, coordinatorToken;
  let preseededStudent, preseededAdvisor, activeTerm;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.MONGO_URI);
    }

    activeTerm = await AcademicTerm.findOne({ name: 'Winter 2026' });
    if (!activeTerm) {
      activeTerm = await AcademicTerm.create({
        name: 'Winter 2026',
        termStart: new Date('2026-10-01'),
        termEnd: new Date('2027-02-01'),
        teachingStart: new Date('2026-10-05'),
        teachingEnd: new Date('2027-01-15'),
        advisingDeadline: new Date('2026-10-10'),
        scheduleSwapDeadline: new Date('2026-10-20'),
        status: 'ACTIVE'
      });
    }

    // Fetch or find advisor
    let advisorUser = await User.findOne({ role: 'ADVISOR' });
    if (advisorUser) {
      preseededAdvisor = await Advisor.findOne({ user: advisorUser._id });
      advisorToken = jwt.sign({ id: advisorUser._id, role: 'ADVISOR' }, JWT_SECRET);
    }

    // Fetch or find coordinator
    let coordUser = await User.findOne({ role: 'COORDINATOR' });
    if (coordUser) {
      coordinatorToken = jwt.sign({ id: coordUser._id, role: 'COORDINATOR' }, JWT_SECRET);
    }

    // Fetch an advising student
    preseededStudent = await Student.findOne({ studentType: 'ADVISING' });
  }, 30000);

  afterAll(async () => {
    await mongoose.connection.close();
  });

  // ====================================================================================
  // Requirement 70 Tests:
  // "view the other courses an advising student is eligible to take in the selected term"
  // Tests authorization, input validation, and verifies all academic eligibility rules:
  // - Excludes completed courses
  // - Enforces prerequisite completion
  // - Enforces term season matching
  // ====================================================================================
  describe('Req 70: View Eligible Other Courses', () => {
    test('Should return 401 if unauthorized', async () => {
      const res = await request(app)
        .get(`/api/advisors/students/${preseededStudent ? preseededStudent.studentId : 'test'}/eligible-courses?term=Winter 2026`);
      expect(res.status).toBe(401);
    });

    test('Should return 404 for non-existent student', async () => {
      const res = await request(app)
        .get('/api/advisors/students/non-existent-9999/eligible-courses?term=Winter 2026')
        .set('Authorization', `Bearer ${advisorToken}`);
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    test('Should fetch eligible other courses for advising student', async () => {
      if (!preseededStudent) {
        console.warn('Skipping test: No advising student found in database');
        return;
      }

      const res = await request(app)
        .get(`/api/advisors/students/${preseededStudent.studentId}/eligible-courses?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.studentDetails).toBeDefined();
      expect(res.body.data.studentDetails.studentId).toBe(preseededStudent.studentId);
      expect(Array.isArray(res.body.data.eligibleCourses)).toBe(true);

      // Verify that no returned course has unmet prerequisites or is not in offering season
      const completedRecords = await AcademicRecord.find({
        student: preseededStudent._id,
        $or: [{ status: 'COMPLETED' }, { grade: { $in: ['A+', 'A', 'B', 'C', 'D', 'P', 'PASS'] } }]
      }).populate('course');
      const completedCodes = new Set(completedRecords.map(r => r.course?.courseCode).filter(Boolean));

      for (const course of res.body.data.eligibleCourses) {
        // Must not be completed
        expect(completedCodes.has(course.courseCode)).toBe(false);
        // Prerequisites must be completed
        for (const prereq of course.prerequisites || []) {
          expect(completedCodes.has(prereq)).toBe(true);
        }
        // Season must match if defined
        if (course.offeringSeason && course.offeringSeason.length > 0) {
          expect(course.offeringSeason).toContain('Winter');
        }
      }
    });
  });

  // ====================================================================================
  // Requirement 73 Tests:
  // "view the selected, allowed, extra and remaining credit hours while building an advising student's schedule"
  // Tests authorization, input validation, and verifies live credit hour tallies:
  // - totalAllowedHours === allowedCreditHours + extraCreditHours
  // - remainingCreditHours === totalAllowedHours - selectedCreditHours
  // - isOverLimit boolean flag
  // ====================================================================================
  describe('Req 73: View Credit Hours Summary', () => {
    test('Should return 401 if unauthorized', async () => {
      const res = await request(app)
        .get(`/api/advisors/students/${preseededStudent ? preseededStudent.studentId : 'test'}/credit-hours?term=Winter 2026`);
      expect(res.status).toBe(401);
    });

    test('Should return 404 for non-existent student', async () => {
      const res = await request(app)
        .get('/api/advisors/students/non-existent-9999/credit-hours?term=Winter 2026')
        .set('Authorization', `Bearer ${advisorToken}`);
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    test('Should fetch credit hours summary with correct calculations', async () => {
      if (!preseededStudent) {
        console.warn('Skipping test: No advising student found in database');
        return;
      }

      const res = await request(app)
        .get(`/api/advisors/students/${preseededStudent.studentId}/credit-hours?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeDefined();

      const {
        allowedCreditHours,
        extraCreditHours,
        totalAllowedHours,
        selectedCreditHours,
        remainingCreditHours,
        isOverLimit
      } = res.body.data;

      expect(typeof allowedCreditHours).toBe('number');
      expect(typeof extraCreditHours).toBe('number');
      expect(totalAllowedHours).toBe(allowedCreditHours + extraCreditHours);
      expect(typeof selectedCreditHours).toBe('number');
      expect(remainingCreditHours).toBe(totalAllowedHours - selectedCreditHours);
      expect(isOverLimit).toBe(selectedCreditHours > totalAllowedHours);
    });
  });
});
