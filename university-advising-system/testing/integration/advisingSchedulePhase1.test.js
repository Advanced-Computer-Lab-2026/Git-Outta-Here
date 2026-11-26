const request = require('supertest');
const mongoose = require('mongoose');
const config = require('../../server/config/env');
const app = require('../../server/server');
const User = require('../../server/models/User');
const Advisor = require('../../server/models/Advisor');
const Student = require('../../server/models/Student');
const Course = require('../../server/models/Course');
const AcademicTerm = require('../../server/models/AcademicTerm');
const AcademicRecord = require('../../server/models/AcademicRecord');
const CourseOffering = require('../../server/models/CourseOffering');
const ExtraHoursRequest = require('../../server/models/ExtraHoursRequest');
const DraftSchedule = require('../../server/models/DraftSchedule');
const MandatoryCourseRemovalRequest = require('../../server/models/MandatoryCourseRemovalRequest');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../server/config/env');
const advisingService = require('../../server/services/advisingService');

jest.setTimeout(30000);

describe('Advising Schedule Phase 1 Tests (Requirements 70 & 73)', () => {
  let advisorToken, coordinatorToken;
  let preseededStudent, preseededAdvisor, activeTerm, eligibleCourse;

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

    // Fetch an advising student with valid semester progression
    // Workflow status is derived, so pick a student with no open (pending or approved) extra-hours request.
    // A cancelled or refunded request from a past term does not change the status.
    const studentsWithExtraHours = await ExtraHoursRequest.distinct('student', { status: { $in: ['PENDING', 'APPROVED'] } });
    preseededStudent = (await Student.findOne({ studentType: 'ADVISING', currentSemester: { $gte: 3 }, _id: { $nin: studentsWithExtraHours } }))
      || (await Student.findOne({ studentType: 'ADVISING' }));
    // An advisor only edits the drafts of their own students (Req. 14), so the student is assigned to this advisor.
    if (preseededAdvisor && preseededStudent) {
      await Student.updateOne({ _id: preseededStudent._id }, { advisor: preseededAdvisor._id });
    }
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

    test('TC-131, TC-273, TC-274: Should fetch eligible other courses for advising student', async () => {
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

    test('TC-134, TC-275: Should fetch credit hours summary with correct calculations', async () => {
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

  // ====================================================================================
  // Requirement 71 Tests:
  // "add an eligible non-mandatory course to an advising student's draft schedule"
  // Verifies adding an eligible course increases selected hours, stores non-mandatory flag,
  // prevents duplicate course additions, and rejects ineligible courses.
  // ====================================================================================
  describe('Req 71: Add Eligible Non-Mandatory Course', () => {
    beforeAll(async () => {
      if (!preseededStudent) return;
      const res = await request(app)
        .get(`/api/advisors/students/${preseededStudent.studentId}/eligible-courses?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      if (res.body?.data?.eligibleCourses?.length > 0) {
        eligibleCourse = res.body.data.eligibleCourses[0];
      }
    });

    test('Should return 401 if unauthorized', async () => {
      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent ? preseededStudent.studentId : 'test'}/draft/courses`)
        .send({ courseCode: 'CSEN 102', term: 'Winter 2026' });
      expect(res.status).toBe(401);
    });

    test('Should return 400 if course identifier or term missing', async () => {
      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent.studentId}/draft/courses`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({});
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('TC-123, TC-413: Should reject adding non-mandatory course if mandatory courses are unresolved', async () => {
      if (!preseededStudent || !eligibleCourse) return;

      // Ensure student draft has no mandatory courses added yet
      await DraftSchedule.findOneAndUpdate(
        { student: preseededStudent._id, term: 'Winter 2026' },
        { $set: { courses: [], slots: [] } },
        { upsert: true }
      );

      const unresolved = await advisingService.getUnresolvedMandatoryCourses(preseededStudent, 'Winter 2026');
      if (unresolved.length > 0) {
        const res = await request(app)
          .post(`/api/advisors/students/${preseededStudent.studentId}/draft/courses`)
          .set('Authorization', `Bearer ${advisorToken}`)
          .send({
            courseCode: eligibleCourse.courseCode,
            term: 'Winter 2026',
          });

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
        expect(res.body.message).toMatch(/mandatory courses must be added to the draft schedule/i);
      }
    });

    test('TC-132: Should add eligible non-mandatory course to draft schedule after mandatory courses are scheduled', async () => {
      if (!preseededStudent || !eligibleCourse) {
        console.warn('Skipping test: No eligible course found');
        return;
      }

      // Resolve mandatory courses by creating approved removal requests (per Req 71 rule: mandatory removal request accepted)
      const unresolved = await advisingService.getUnresolvedMandatoryCourses(preseededStudent, 'Winter 2026');
      for (const m of unresolved) {
        await MandatoryCourseRemovalRequest.findOneAndUpdate(
          { student: preseededStudent._id, course: m.courseId },
          { $set: { status: 'APPROVED', reason: 'Waived for elective testing' } },
          { upsert: true }
        );
      }

      // Reset draft schedule so credit hours start clean
      await DraftSchedule.findOneAndUpdate(
        { student: preseededStudent._id, term: 'Winter 2026' },
        { $set: { courses: [], slots: [] } },
        { upsert: true }
      );

      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent.studentId}/draft/courses`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          courseCode: eligibleCourse.courseCode,
          term: 'Winter 2026'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.addedCourse.courseCode).toBe(eligibleCourse.courseCode);
      expect(res.body.data.draft.courses.some(c => c.courseCode === eligibleCourse.courseCode)).toBe(true);
      expect(res.body.data.creditHoursSummary).toBeDefined();
    });

    test('TC-425: Should reject adding duplicate course already in draft', async () => {
      if (!preseededStudent || !eligibleCourse) return;

      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent.studentId}/draft/courses`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          courseCode: eligibleCourse.courseCode,
          term: 'Winter 2026'
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('already included');
    });
  });

  // ====================================================================================
  // Requirement 74 Tests:
  // "save an advising student's incomplete schedule as a draft and continue editing it later"
  // Verifies retrieving partial draft and saving incomplete draft state across sessions.
  // ====================================================================================
  describe('Req 74: Save & Retrieve Incomplete Draft Schedule', () => {
    test('TC-135: Should fetch current draft schedule state', async () => {
      if (!preseededStudent) return;

      const res = await request(app)
        .get(`/api/advisors/students/${preseededStudent.studentId}/draft?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.draft).toBeDefined();
      expect(res.body.data.draft.status).toBe('Draft');
      expect(res.body.data.studentDetails.workflowStatus).toBe('Draft');
      expect(res.body.data.creditHoursSummary).toBeDefined();
    });

    test('TC-135: Should save incomplete draft schedule successfully', async () => {
      if (!preseededStudent) return;

      const res = await request(app)
        .put(`/api/advisors/students/${preseededStudent.studentId}/draft`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          draftData: {}
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.draft.status).toBe('Draft');
    });
  });

  // ====================================================================================
  // Requirement 72 Tests:
  // "remove a non-mandatory course from an advising student's draft schedule"
  // Verifies removing course removes it from draft, updates credit tallies, and prevents
  // duplicate removal or unauthorized removal of mandatory courses.
  // ====================================================================================
  describe('Req 72: Remove Non-Mandatory Course', () => {
    let courseToRemove;

    beforeAll(async () => {
      if (!preseededStudent) return;
      const draftRes = await request(app)
        .get(`/api/advisors/students/${preseededStudent.studentId}/draft?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      const nonMandatory = draftRes.body?.data?.draft?.courses?.find(c => !c.isMandatory);
      courseToRemove = nonMandatory ? nonMandatory.courseCode : (eligibleCourse ? eligibleCourse.courseCode : null);
    });

    test('Should return 401 if unauthorized', async () => {
      const res = await request(app)
        .delete(`/api/advisors/students/${preseededStudent ? preseededStudent.studentId : 'test'}/draft/courses/CSEN 102?term=Winter 2026`);
      expect(res.status).toBe(401);
    });

    test('TC-133: Should remove non-mandatory course from draft schedule', async () => {
      if (!preseededStudent || !courseToRemove) {
        console.warn('Skipping test: No non-mandatory course found to remove');
        return;
      }

      const res = await request(app)
        .delete(`/api/advisors/students/${preseededStudent.studentId}/draft/courses/${courseToRemove}?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.removedCourseCode).toBe(courseToRemove);
      expect(res.body.data.draft.courses.some(c => c.courseCode === courseToRemove)).toBe(false);
    });

    test('Should return 404 when trying to remove course not in draft', async () => {
      if (!preseededStudent) return;

      const res = await request(app)
        .delete(`/api/advisors/students/${preseededStudent.studentId}/draft/courses/NON_EXISTENT_999?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });
});
