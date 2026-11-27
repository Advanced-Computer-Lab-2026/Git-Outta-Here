const request = require('supertest');
const mongoose = require('mongoose');
const config = require('../../server/config/env'); // Load your environment config
const app = require('../../server/server'); 
const User = require('../../server/models/User');
const Advisor = require('../../server/models/Advisor');
const Student = require('../../server/models/Student');
const Course = require('../../server/models/Course');
const AcademicTerm = require('../../server/models/AcademicTerm');
const ExtraHoursRequest = require('../../server/models/ExtraHoursRequest');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../server/config/env');

jest.setTimeout(45000);

describe('Extra Hours Seeded Workflow Tests (Requirements 83–88)', () => {
  let advisorToken, studentToken, coordinatorToken;
  let preseededStudent, preseededAdvisor, activeTerm, testCourse;

  beforeAll(async () => {

    // Ensure Mongoose is connected to the database before querying seeded docs
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.MONGO_URI);
    }

    // 1. Fetch pre-seeded academic term (Winter 2026)
    activeTerm = await AcademicTerm.findOne({ name: 'Winter 2026' });

    // 2. Fetch pre-seeded advisor (Mina Abdelmassih)
    const advisorUser = await User.findOne({ email: 'mina.abdelmassih@guc.edu.eg' });
    if (advisorUser) {
      preseededAdvisor = await Advisor.findOne({ user: advisorUser._id });
      advisorToken = jwt.sign({ id: advisorUser._id, role: 'ADVISOR' }, JWT_SECRET);
    }

    // 3. Fetch pre-seeded advising student (Ahmed Mohamed Ali)
    const studentUser = await User.findOne({ email: 'ahmed.ali@student.guc.edu.eg' });
    if (studentUser) {
      preseededStudent = await Student.findOne({ user: studentUser._id });
      studentToken = jwt.sign({ id: studentUser._id, role: 'STUDENT' }, JWT_SECRET);
      // Semester 5 (allowance 30) leaves room for 3 extra hours; the seeded semester 3 allowance is already 34.
      preseededStudent.currentSemester = 5;
      await preseededStudent.save();
      // The student's seeded 4 approved hours would use up the limit.
      await ExtraHoursRequest.deleteMany({ student: preseededStudent._id });
    }

    // 4. Fetch or create test coordinator token
    let coordUser = await User.findOne({ role: 'COORDINATOR' });
    // if (!coordUser) {
    //   coordUser = await User.create({
    //     fullName: 'Test Coordinator',
    //     email: 'coord.test@guc.edu.eg',
    //     password: 'hashedpassword',
    //     role: 'COORDINATOR',
    //     status: 'ACTIVE'
    //   });
    // }
    coordinatorToken = jwt.sign({ id: coordUser._id, role: 'COORDINATOR' }, JWT_SECRET);

    // 5. Course used by the tests
    // A 3-hour course: the most extra hours a student can be given is 3 (Req. 83).
    testCourse = await Course.create({ courseCode: 'EXTRA 103', courseName: 'Extra Hours Test Course', creditHours: 3, courseType: 'elective', faculty: 'MET', major: 'BOTH', recommendedSemester: [1], offeringSeason: ['Winter'], prerequisites: [], lectureHours: 3, tutorialHours: 0, labHours: 0 });
  }, 20000);

  afterAll(async () => {
    await mongoose.connection.close();
  });

  // ==========================================
  // Req. 83 Tests
  // ==========================================
  test('TC-149: Req. 83: Seeded advisor successfully submits extra credit hours request', async () => {
    const res = await request(app)
      .post('/api/extra-hours')
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({
        studentId: preseededStudent._id,
        termId: activeTerm._id,
        requestedCourses: [
          { courseId: testCourse._id, isRepeated: false }
        ]
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.requestedCreditHours).toBe(testCourse.creditHours);
    expect(res.body.data.status).toBe('PENDING');
    // Each requested course keeps its real name, not its code a second time.
    expect(res.body.data.courses[0].courseCode).toBe(testCourse.courseCode);
    expect(res.body.data.courses[0].courseName).toBe(testCourse.courseName);
  });

  test('TC-150: Req. 83: Advisor fails to request extra hours for a PROBATION student', async () => {
    preseededStudent.academicStanding = 'PROBATION';
    await preseededStudent.save();

    const res = await request(app)
      .post('/api/extra-hours')
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({
        studentId: preseededStudent._id,
        termId: activeTerm._id,
        requestedCourses: [
          { courseId: testCourse._id, isRepeated: false }
        ]
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/probation/i);

    // Revert standing for subsequent tests
    preseededStudent.academicStanding = 'GOOD_ACADEMIC_STANDING';
    await preseededStudent.save();
  });

  test('TC-496: Req. 60, 83: The bachelor project (BACH801) cannot be requested as extra hours', async () => {
    const bachelor = await Course.findOne({ courseCode: 'BACH801' })
      || await Course.create({ courseCode: 'BACH801', courseName: 'Bachelor Project', creditHours: 8, courseType: 'core', faculty: 'MET', major: 'BOTH', recommendedSemester: [8], offeringSeason: ['Spring'], prerequisites: [], lectureHours: 0, tutorialHours: 0, labHours: 0 });

    const res = await request(app)
      .post('/api/extra-hours')
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({
        studentId: preseededStudent._id,
        termId: activeTerm._id,
        requestedCourses: [{ courseId: bachelor._id, isRepeated: false }],
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/bachelor project/i);
  });

  // ==========================================
  // Req. 84, 85, 86 Tests
  // ==========================================
  test('TC-155, TC-156, TC-157: Req. 84, 85, 86: Seeded coordinator views, searches by student ID, and filters extra-hours requests', async () => {
    const resAll = await request(app)
      .get('/api/extra-hours')
      .set('Authorization', `Bearer ${coordinatorToken}`);

    expect(resAll.status).toBe(200);
    expect(resAll.body.success).toBe(true);
    expect(Array.isArray(resAll.body.data)).toBe(true);

    const resSearch = await request(app)
      .get('/api/extra-hours?studentId=64-10001')
      .set('Authorization', `Bearer ${coordinatorToken}`);

    expect(resSearch.status).toBe(200);
    expect(resSearch.body.success).toBe(true);
  });

  // ==========================================
  // Req. 87 Tests
  // ==========================================
  test('TC-158, TC-288: Req. 87: Seeded coordinator approves a pending extra-hours request with response note', async () => {
    const requestDoc = await ExtraHoursRequest.create({
      student: preseededStudent._id,
      advisor: preseededAdvisor._id,
      term: activeTerm._id,
      courses: [{ course: testCourse._id, courseCode: testCourse.courseCode, courseName: testCourse.courseName, creditHours: testCourse.creditHours, isRepeated: false }],
      requestedCreditHours: testCourse.creditHours,
      itemizedCost: { totalHours: testCourse.creditHours, subtotals: [{ courseCode: testCourse.courseCode, creditHours: testCourse.creditHours, pricePerHour: 800, subtotal: testCourse.creditHours * 800 }], totalCost: testCourse.creditHours * 800 },
      status: 'PENDING'
    });

    const res = await request(app)
      .put(`/api/extra-hours/${requestDoc._id}`)
      .set('Authorization', `Bearer ${coordinatorToken}`)
      .send({
        status: 'APPROVED',
        coordinatorResponse: 'Approved for settlement.'
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('APPROVED');
    expect(res.body.data.coordinatorResponse).toBe('Approved for settlement.');
  });

  test('TC-500: Req. 16, 17, 83, 87: after the advising deadline a pending request cannot be decided and no new request is accepted', async () => {
    const originalDeadline = activeTerm.advisingDeadline;
    const requestDoc = await ExtraHoursRequest.create({
      student: preseededStudent._id,
      advisor: preseededAdvisor._id,
      term: activeTerm._id,
      courses: [{ course: testCourse._id, courseCode: testCourse.courseCode, courseName: testCourse.courseName, creditHours: testCourse.creditHours, isRepeated: false }],
      requestedCreditHours: testCourse.creditHours,
      itemizedCost: { totalHours: testCourse.creditHours, subtotals: [{ courseCode: testCourse.courseCode, creditHours: testCourse.creditHours, pricePerHour: 800, subtotal: testCourse.creditHours * 800 }], totalCost: testCourse.creditHours * 800 },
      status: 'PENDING'
    });
    await AcademicTerm.updateOne({ _id: activeTerm._id }, { advisingDeadline: new Date(Date.now() - 1000) });
    try {
      for (const status of ['APPROVED', 'REJECTED']) {
        const res = await request(app)
          .put(`/api/extra-hours/${requestDoc._id}`)
          .set('Authorization', `Bearer ${coordinatorToken}`)
          .send({ status });
        expect(res.status).toBe(400);
      }
      expect((await ExtraHoursRequest.findById(requestDoc._id)).status).toBe('PENDING');

      const created = await request(app)
        .post('/api/extra-hours')
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ studentId: preseededStudent._id, termId: activeTerm._id, requestedCourses: [{ courseId: testCourse._id, isRepeated: false }] });
      expect(created.status).toBe(400);
    } finally {
      await AcademicTerm.updateOne({ _id: activeTerm._id }, { advisingDeadline: originalDeadline });
      await ExtraHoursRequest.deleteOne({ _id: requestDoc._id });
    }
  });

  // ==========================================
  // Req. 88 Tests
  // ==========================================
  test('TC-160: Req. 88: Seeded advising student views their approved request with itemized costs', async () => {
    const requestDoc = await ExtraHoursRequest.create({
      student: preseededStudent._id,
      advisor: preseededAdvisor._id,
      term: activeTerm._id,
      courses: [{ course: testCourse._id, courseCode: testCourse.courseCode, courseName: testCourse.courseName, creditHours: testCourse.creditHours, isRepeated: false }],
      requestedCreditHours: testCourse.creditHours,
      itemizedCost: { totalHours: testCourse.creditHours, subtotals: [{ courseCode: testCourse.courseCode, creditHours: testCourse.creditHours, pricePerHour: 800, subtotal: testCourse.creditHours * 800 }], totalCost: testCourse.creditHours * 800 },
      status: 'APPROVED'
    });

    const res = await request(app)
      .get(`/api/extra-hours/${requestDoc._id}`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.itemizedCost).toBeDefined();
    expect(res.body.data.itemizedCost.totalCost).toBe(testCourse.creditHours * 800);
  });
});