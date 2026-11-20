const request = require('supertest');
const mongoose = require('mongoose');
const config = require('../../server/config/env');
const app = require('../../server/server');
const User = require('../../server/models/User');
const Advisor = require('../../server/models/Advisor');
const Student = require('../../server/models/Student');
const Course = require('../../server/models/Course');
const AcademicTerm = require('../../server/models/AcademicTerm');
const CourseOffering = require('../../server/models/CourseOffering');
const CourseSlot = require('../../server/models/CourseSlot');
const DraftSchedule = require('../../server/models/DraftSchedule');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../server/config/env');

jest.setTimeout(30000);

/**
 * ====================================================================================
 * Test Suite: Advising Schedule Phase 2 (Requirements 75, 76, 77, 78)
 *
 * Requirements Covered:
 * - Req 75: Select a chosen course and view its available lecture, tutorial and lab slots with remaining capacities
 * - Req 76: Assign a student's lecture, tutorial and lab slots for a selected course (atomic capacity & overlap prevention)
 * - Req 77: Change a student's assigned lecture, tutorial or lab slot (atomic capacity & overlap prevention)
 * - Req 78: Remove a student's assigned lecture, tutorial or lab slot (atomic capacity release)
 * ====================================================================================
 */
describe('Advising Schedule Phase 2 Tests (Requirements 75 - 78)', () => {
  let advisorToken;
  let preseededStudent, activeTerm, testCourse, testOffering;
  let testLecture1, testLecture2, testTutorial1, testTutorial2, testLab1, fullLecture;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.MONGO_URI);
    }

    // 1. Resolve or create active term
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
        status: 'ACTIVE',
      });
    }

    // 2. Resolve Advisor Token
    let advisorUser = await User.findOne({ role: 'ADVISOR' });
    if (advisorUser) {
      advisorToken = jwt.sign({ id: advisorUser._id, role: 'ADVISOR' }, JWT_SECRET);
    } else {
      advisorUser = await User.create({
        fullName: 'Test Advisor Phase2',
        email: `advisor_phase2_${Date.now()}@guc.edu.eg`,
        password: 'Password123!',
        role: 'ADVISOR',
        status: 'ACTIVE',
      });
      await Advisor.create({ user: advisorUser._id, department: 'CSEN', officeNumber: 'C6.202' });
      advisorToken = jwt.sign({ id: advisorUser._id, role: 'ADVISOR' }, JWT_SECRET);
    }

    // 3. Resolve Advising Student
    preseededStudent = await Student.findOne({ studentType: 'ADVISING' });
    if (!preseededStudent) {
      const studentUser = await User.create({
        fullName: 'Advising Student Phase2',
        email: `student_phase2_${Date.now()}@student.guc.edu.eg`,
        password: 'Password123!',
        role: 'STUDENT',
        status: 'ACTIVE',
      });
      preseededStudent = await Student.create({
        user: studentUser._id,
        studentId: `99-${Math.floor(1000 + Math.random() * 9000)}`,
        faculty: 'MET',
        major: 'Computer Science',
        currentSemester: 4,
        studentType: 'ADVISING',
        workflowStatus: 'Draft',
        gpa: 1.8,
      });
    }

    // The seeded student may already be Processed (locked); these tests edit a draft.
    await Student.updateOne({ _id: preseededStudent._id }, { workflowStatus: 'Draft', blockingStep: 'None' });
    preseededStudent.workflowStatus = 'Draft';

    // 4. Setup Test Course and Offering for Slots testing
    testCourse = await Course.findOne({ courseCode: 'TEST_PH2_101' });
    if (!testCourse) {
      testCourse = await Course.create({
        courseCode: 'TEST_PH2_101',
        courseName: 'Software Engineering Slot Test',
        creditHours: 4,
        courseType: 'elective',
        recommendedSemester: [5],
        offeringSeason: ['Winter'],
        faculty: 'MET',
        major: 'CS',
      });
    }

    testOffering = await CourseOffering.findOne({
      course: testCourse._id,
      term: activeTerm._id,
    });
    if (!testOffering) {
      testOffering = await CourseOffering.create({
        course: testCourse._id,
        term: activeTerm._id,
        instructors: ['Dr. System Test'],
        eligibleGroups: [{ major: 'CS', semester: 5 }],
        publicationStatus: 'published',
      });
    }

    // Clean up old test slots if any
    await CourseSlot.deleteMany({ offering: testOffering._id });

    // Create test slots:
    // Lecture 1: Sunday 08:30 - 10:00 (Room C7.01, Capacity 2)
    testLecture1 = await CourseSlot.create({
      offering: testOffering._id,
      term: activeTerm._id,
      type: 'lecture',
      groupNumber: 1,
      day: 'Sunday',
      startTime: '08:30',
      endTime: '10:00',
      room: 'C7.01',
      maxCapacity: 2,
      assignedCount: 0,
    });

    // Lecture 2: Sunday 10:15 - 11:45 (Room C7.01, Capacity 2)
    testLecture2 = await CourseSlot.create({
      offering: testOffering._id,
      term: activeTerm._id,
      type: 'lecture',
      groupNumber: 2,
      day: 'Sunday',
      startTime: '10:15',
      endTime: '11:45',
      room: 'C7.01',
      maxCapacity: 2,
      assignedCount: 0,
    });

    // Full Lecture: Sunday 08:30 - 10:00 (Room C7.02, Capacity 1, assignedCount 1)
    fullLecture = await CourseSlot.create({
      offering: testOffering._id,
      term: activeTerm._id,
      type: 'lecture',
      groupNumber: 3,
      day: 'Sunday',
      startTime: '08:30',
      endTime: '10:00',
      room: 'C7.02',
      maxCapacity: 1,
      assignedCount: 1,
    });

    // Tutorial 1: Tuesday 08:30 - 10:00 (Room B4.101, Capacity 2)
    testTutorial1 = await CourseSlot.create({
      offering: testOffering._id,
      term: activeTerm._id,
      type: 'tutorial',
      groupNumber: 1,
      day: 'Tuesday',
      startTime: '08:30',
      endTime: '10:00',
      room: 'B4.101',
      maxCapacity: 2,
      assignedCount: 0,
    });

    // Tutorial 2: Tuesday 10:15 - 11:45 (Room B4.101, Capacity 2)
    testTutorial2 = await CourseSlot.create({
      offering: testOffering._id,
      term: activeTerm._id,
      type: 'tutorial',
      groupNumber: 2,
      day: 'Tuesday',
      startTime: '10:15',
      endTime: '11:45',
      room: 'B4.101',
      maxCapacity: 2,
      assignedCount: 0,
    });

    // Lab 1: Thursday 12:00 - 13:30 (Room D1.201, Capacity 2)
    testLab1 = await CourseSlot.create({
      offering: testOffering._id,
      term: activeTerm._id,
      type: 'lab',
      groupNumber: 1,
      day: 'Thursday',
      startTime: '12:00',
      endTime: '13:30',
      room: 'D1.201',
      maxCapacity: 2,
      assignedCount: 0,
    });
  }, 30000);

  afterAll(async () => {
    // Cleanup created test records
    if (testOffering) {
      await CourseSlot.deleteMany({ offering: testOffering._id });
      await CourseOffering.deleteOne({ _id: testOffering._id });
    }
    if (testCourse) {
      await Course.deleteOne({ _id: testCourse._id });
    }
    if (preseededStudent && activeTerm) {
      await DraftSchedule.deleteMany({ student: preseededStudent._id, term: activeTerm.name });
    }
    await mongoose.connection.close();
  });

  // ====================================================================================
  // Requirement 75 Tests:
  // "select a chosen course and view its available lecture, tutorial and lab slots with remaining capacities"
  // ====================================================================================
  describe('Req 75: View Available Course Slots with Capacity', () => {
    test('Should return 401 if unauthorized', async () => {
      const res = await request(app)
        .get(`/api/advisors/courses/${testCourse.courseCode}/available-slots?term=Winter 2026`);
      expect(res.status).toBe(401);
    });

    test('Should return 404 for non-existent course', async () => {
      const res = await request(app)
        .get('/api/advisors/courses/NON_EXISTENT_999/available-slots?term=Winter 2026')
        .set('Authorization', `Bearer ${advisorToken}`);
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    test('TC-136: Should fetch and group course slots into lectures, tutorials, and labs with capacities', async () => {
      const res = await request(app)
        .get(`/api/advisors/courses/${testCourse.courseCode}/available-slots?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeDefined();

      const { course, slots } = res.body.data;
      expect(course.courseCode).toBe(testCourse.courseCode);
      expect(slots.lectures).toBeDefined();
      expect(slots.tutorials).toBeDefined();
      expect(slots.labs).toBeDefined();

      // Verify lectures
      expect(slots.lectures.length).toBeGreaterThanOrEqual(2);
      const lec1 = slots.lectures.find((s) => s.slotId.toString() === testLecture1._id.toString());
      expect(lec1).toBeDefined();
      expect(lec1.remainingCapacity).toBe(2);
      expect(lec1.isAvailable).toBe(true);

      // Verify full lecture has 0 remaining capacity
      const fullLec = slots.lectures.find((s) => s.slotId.toString() === fullLecture._id.toString());
      expect(fullLec).toBeDefined();
      expect(fullLec.remainingCapacity).toBe(0);
      expect(fullLec.isAvailable).toBe(false);

      // Verify tutorials & labs
      expect(slots.tutorials.length).toBeGreaterThanOrEqual(2);
      expect(slots.labs.length).toBeGreaterThanOrEqual(1);
    });

    test('Should allow ADVISOR to list published course offerings directly via /api/offerings', async () => {
      const res = await request(app)
        .get(`/api/offerings?termId=${activeTerm._id}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    test('Should allow ADVISOR to view specific published offering details via /api/offerings/:id', async () => {
      const res = await request(app)
        .get(`/api/offerings/${testOffering._id}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data._id.toString()).toBe(testOffering._id.toString());
    });

    test('Should reject slot viewing if student context is provided but course is not in the student draft', async () => {
      // Clear courses from draft
      await DraftSchedule.findOneAndUpdate(
        { student: preseededStudent._id, term: activeTerm.name },
        { $set: { courses: [] } }
      );

      const res = await request(app)
        .get(`/api/advisors/students/${preseededStudent.studentId}/draft/courses/${testCourse.courseCode}/available-slots?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/must be selected in the advising student's draft schedule first/i);
    });
  });

  // ====================================================================================
  // Requirement 76 Tests:
  // "assign a student's lecture, tutorial and lab slots for a selected course.
  //  The action must prevent overlapping slots and must update remaining capacity atomically
  //  so two users cannot take the same final seat."
  // ====================================================================================
  describe('Req 76: Assign Lecture, Tutorial, and Lab Slots', () => {
    beforeEach(async () => {
      // Clear draft slots for student and ensure testCourse is in draft.courses before slot assignment
      await DraftSchedule.findOneAndUpdate(
        { student: preseededStudent._id, term: activeTerm.name },
        {
          $set: {
            slots: [],
            courses: [
              {
                course: testCourse._id,
                courseCode: testCourse.courseCode,
                courseName: testCourse.courseName,
                creditHours: testCourse.creditHours,
                isMandatory: false,
              },
            ],
          },
        },
        { upsert: true }
      );
      // Reset test slots counts
      await CourseSlot.findByIdAndUpdate(testLecture1._id, { assignedCount: 0 });
      await CourseSlot.findByIdAndUpdate(testTutorial1._id, { assignedCount: 0 });
      await CourseSlot.findByIdAndUpdate(testLab1._id, { assignedCount: 0 });
    });

    test('TC-137: Should assign valid non-overlapping slots and atomically decrement capacity', async () => {
      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent.studentId}/draft/slots`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          slotIds: [testLecture1._id, testTutorial1._id, testLab1._id],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.assignedSlotsCount).toBe(3);

      // Verify CourseSlot assignedCount incremented in DB
      const updatedLec = await CourseSlot.findById(testLecture1._id);
      expect(updatedLec.assignedCount).toBe(1);

      const updatedTut = await CourseSlot.findById(testTutorial1._id);
      expect(updatedTut.assignedCount).toBe(1);

      // Verify DraftSchedule has all 3 slots
      const draft = await DraftSchedule.findOne({
        student: preseededStudent._id,
        term: activeTerm.name,
      });
      expect(draft.slots.length).toBe(3);
    });

    test('TC-138: Should reject assignment if target slot has reached maxCapacity', async () => {
      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent.studentId}/draft/slots`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          slotIds: [fullLecture._id],
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/full|capacity/i);
    });

    test('TC-137: Should reject assignment if slots within the request overlap in timetable', async () => {
      // Create a clashing slot at the exact same day and time as testLecture1
      const clashingSlot = await CourseSlot.create({
        offering: testOffering._id,
        term: activeTerm._id,
        type: 'tutorial',
        groupNumber: 99,
        day: 'Sunday',
        startTime: '08:30',
        endTime: '10:00',
        room: 'B4.102',
        maxCapacity: 5,
        assignedCount: 0,
      });

      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent.studentId}/draft/slots`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          slotIds: [testLecture1._id, clashingSlot._id],
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/clash|overlap/i);

      // Clean up clashing slot
      await CourseSlot.deleteOne({ _id: clashingSlot._id });
    });

    test('TC-430: Should reject assignment if the course is not selected in the draft schedule first', async () => {
      // Clear courses from student draft
      await DraftSchedule.findOneAndUpdate(
        { student: preseededStudent._id, term: activeTerm.name },
        { $set: { courses: [] } }
      );

      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent.studentId}/draft/slots`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          slotIds: [testLecture1._id],
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/must be selected and added to the draft schedule first/i);
    });

    test('Should assign slots through course-specific route /draft/courses/:courseIdentifier/slots', async () => {
      const res = await request(app)
        .post(`/api/advisors/students/${preseededStudent.studentId}/draft/courses/${testCourse.courseCode}/slots`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          slotIds: [testLecture1._id, testTutorial1._id],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.assignedSlotsCount).toBe(2);
    });
  });

  // ====================================================================================
  // Requirement 77 Tests:
  // "change a student's assigned lecture, tutorial or lab slot.
  //  The action must prevent overlapping slots and must update remaining capacity atomically
  //  so two users cannot take the same final seat."
  // ====================================================================================
  describe('Req 77: Change Assigned Slot', () => {
    beforeEach(async () => {
      // Seed student draft with testTutorial1
      await CourseSlot.findByIdAndUpdate(testTutorial1._id, { assignedCount: 1 });
      await CourseSlot.findByIdAndUpdate(testTutorial2._id, { assignedCount: 0 });

      await DraftSchedule.findOneAndUpdate(
        { student: preseededStudent._id, term: activeTerm.name },
        {
          $set: {
            courses: [
              {
                course: testCourse._id,
                courseCode: testCourse.courseCode,
                courseName: testCourse.courseName,
                creditHours: testCourse.creditHours,
                isMandatory: false,
              },
            ],
            slots: [
              {
                slotId: testTutorial1._id,
                courseCode: testCourse.courseCode,
                courseName: testCourse.courseName,
                componentType: testTutorial1.type,
                groupNumber: testTutorial1.groupNumber,
                day: testTutorial1.day,
                startTime: testTutorial1.startTime,
                endTime: testTutorial1.endTime,
                room: testTutorial1.room,
              },
            ],
          },
        },
        { upsert: true }
      );
    });

    test('TC-139: Should successfully change assigned slot to another group of same type', async () => {
      const res = await request(app)
        .put(`/api/advisors/students/${preseededStudent.studentId}/draft/slots`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          oldSlotId: testTutorial1._id,
          newSlotId: testTutorial2._id,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.message).toMatch(/changed successfully/i);

      // Verify old slot decremented and new slot incremented
      const oldSlotDoc = await CourseSlot.findById(testTutorial1._id);
      expect(oldSlotDoc.assignedCount).toBe(0);

      const newSlotDoc = await CourseSlot.findById(testTutorial2._id);
      expect(newSlotDoc.assignedCount).toBe(1);

      // Verify draft schedule updated
      const draft = await DraftSchedule.findOne({
        student: preseededStudent._id,
        term: activeTerm.name,
      });
      expect(draft.slots[0].slotId.toString()).toBe(testTutorial2._id.toString());
      expect(draft.slots[0].groupNumber).toBe(testTutorial2.groupNumber);
    });

    test('Should reject slot change if component types do not match (e.g. tutorial -> lecture)', async () => {
      const res = await request(app)
        .put(`/api/advisors/students/${preseededStudent.studentId}/draft/slots`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          oldSlotId: testTutorial1._id,
          newSlotId: testLecture2._id,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/match|type/i);
    });

    test('TC-139: Should reject slot change if target slot is at full capacity', async () => {
      // Set testTutorial2 to full capacity
      await CourseSlot.findByIdAndUpdate(testTutorial2._id, { assignedCount: 2, maxCapacity: 2 });

      const res = await request(app)
        .put(`/api/advisors/students/${preseededStudent.studentId}/draft/slots`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({
          term: 'Winter 2026',
          oldSlotId: testTutorial1._id,
          newSlotId: testTutorial2._id,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/full|capacity/i);
    });
  });

  // ====================================================================================
  // Requirement 78 Tests:
  // "remove a student's assigned lecture, tutorial or lab slot.
  //  The action must prevent overlapping slots and must update remaining capacity atomically
  //  so two users cannot take the same final seat."
  // ====================================================================================
  describe('Req 78: Remove Assigned Slot', () => {
    beforeEach(async () => {
      // Seed student draft with testLab1
      await CourseSlot.findByIdAndUpdate(testLab1._id, { assignedCount: 1 });

      await DraftSchedule.findOneAndUpdate(
        { student: preseededStudent._id, term: activeTerm.name },
        {
          $set: {
            courses: [
              {
                course: testCourse._id,
                courseCode: testCourse.courseCode,
                courseName: testCourse.courseName,
                creditHours: testCourse.creditHours,
                isMandatory: false,
              },
            ],
            slots: [
              {
                slotId: testLab1._id,
                courseCode: testCourse.courseCode,
                courseName: testCourse.courseName,
                componentType: testLab1.type,
                groupNumber: testLab1.groupNumber,
                day: testLab1.day,
                startTime: testLab1.startTime,
                endTime: testLab1.endTime,
                room: testLab1.room,
              },
            ],
          },
        },
        { upsert: true }
      );
    });

    test('TC-140: Should remove slot and atomically release seat capacity back to CourseSlot', async () => {
      const res = await request(app)
        .delete(`/api/advisors/students/${preseededStudent.studentId}/draft/slots/${testLab1._id}?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.message).toMatch(/released successfully/i);

      // Verify slot assignedCount decremented in CourseSlot
      const labDoc = await CourseSlot.findById(testLab1._id);
      expect(labDoc.assignedCount).toBe(0);

      // Verify slot removed from DraftSchedule
      const draft = await DraftSchedule.findOne({
        student: preseededStudent._id,
        term: activeTerm.name,
      });
      expect(draft.slots.length).toBe(0);
    });

    test('Should return 404 when attempting to remove a slot that is not in the draft', async () => {
      const res = await request(app)
        .delete(`/api/advisors/students/${preseededStudent.studentId}/draft/slots/${testLecture1._id}?term=Winter 2026`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/not assigned/i);
    });
  });
});
