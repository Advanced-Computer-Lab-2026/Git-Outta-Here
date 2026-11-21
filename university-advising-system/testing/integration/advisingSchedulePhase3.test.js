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
const CourseSlot = require('../../server/models/CourseSlot');
const DraftSchedule = require('../../server/models/DraftSchedule');
const ProcessedSchedule = require('../../server/models/ProcessedSchedule');
const SlotChangeRequest = require('../../server/models/SlotChangeRequest');
const ExtraHoursRequest = require('../../server/models/ExtraHoursRequest');
const MandatoryCourseRemovalRequest = require('../../server/models/MandatoryCourseRemovalRequest');
const ScheduleActivityLog = require('../../server/models/ActivityLog');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../server/config/env');

jest.setTimeout(35000);

/**
 * ====================================================================================
 * Test Suite: Advising Schedule Phase 3 (Requirements 79, 80, 81, 82)
 *
 * Requirements Covered:
 * - Req 79: Advisor / Coordinator view all validation issues in a draft schedule before processing
 *   (missing mandatory courses, missing required slots, prerequisites, unpublished offerings,
 *    timetable clashes, capacity, and credit-hour ceilings).
 * - Req 80: Advisor / Coordinator mark a completed and valid advising schedule as Ready for Student Review
 *   (allowed only when completed, no blocking issues remain; updates workflow status and gives student view).
 * - Req 81: Advisor / Coordinator process a valid advising schedule
 *   (finalizes schedule, blocked if pending slot-change request or unresolved payment, logs audit trail).
 * - Req 82: Advisor / Coordinator reopen a processed advising schedule and provide a reason
 *   (returns to draft status, requires reason, hides schedule from student, logs audit trail).
 * ====================================================================================
 */
describe('Advising Schedule Phase 3 Tests (Requirements 79 - 82)', () => {
  let advisorUser, advisorToken, studentUser, studentToken;
  let testStudent, activeTerm;
  let prereqCourse, mainCourse, unpublishedCourse, clashingCourse;
  let mainOffering, unpublishedOffering;
  let lectureSlot1, tutorialSlot1, labSlot1;
  let clashingLectureSlot;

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

    // 2. Resolve Advisor User & Token
    advisorUser = await User.findOne({ role: 'ADVISOR' });
    if (!advisorUser) {
      advisorUser = await User.create({
        fullName: 'Test Advisor Phase3',
        email: `advisor_phase3_${Date.now()}@guc.edu.eg`,
        password: 'Password123!',
        role: 'ADVISOR',
        status: 'ACTIVE',
      });
      await Advisor.create({ user: advisorUser._id, department: 'CSEN', officeNumber: 'C6.303' });
    }
    advisorToken = jwt.sign({ id: advisorUser._id, role: 'ADVISOR' }, JWT_SECRET);

    // 3. Create fresh Student & Token
    studentUser = await User.create({
      fullName: 'Student Phase3 Test',
      email: `student_phase3_${Date.now()}@student.guc.edu.eg`,
      password: 'Password123!',
      role: 'STUDENT',
      status: 'ACTIVE',
    });
    studentToken = jwt.sign({ id: studentUser._id, role: 'STUDENT' }, JWT_SECRET);

    testStudent = await Student.create({
      user: studentUser._id,
      studentId: `99-${Math.floor(1000 + Math.random() * 9000)}`,
      faculty: 'MET',
      major: 'CS',
      currentSemester: 5,
      studentType: 'ADVISING',
      workflowStatus: 'Draft',
      blockingStep: 'Draft under revision by advisor',
      gpa: 2.5,
      advisor: (await Advisor.findOne({ user: advisorUser._id }))?._id,
    });

    // 4. Create Prerequisite Course and Main Course
    prereqCourse = await Course.create({
      courseCode: `PRE_${Date.now().toString().slice(-4)}`,
      courseName: 'Prerequisite Course Test',
      creditHours: 3,
      courseType: 'core',
      recommendedSemester: [3],
      offeringSeason: ['Winter'],
      lectureHours: 2,
      tutorialHours: 1,
      labHours: 0,
      status: 'ACTIVE',
    });

    mainCourse = await Course.create({
      courseCode: `MAIN_${Date.now().toString().slice(-4)}`,
      courseName: 'Main Course Requiring Prereq',
      creditHours: 4,
      courseType: 'elective',
      recommendedSemester: [5],
      offeringSeason: ['Winter'],
      prerequisites: [prereqCourse.courseCode],
      lectureHours: 2,
      tutorialHours: 1,
      labHours: 1,
      status: 'ACTIVE',
    });

    unpublishedCourse = await Course.create({
      courseCode: `UNPUB_${Date.now().toString().slice(-4)}`,
      courseName: 'Unpublished Course Test',
      creditHours: 3,
      courseType: 'elective',
      recommendedSemester: [5],
      offeringSeason: ['Winter'],
      lectureHours: 2,
      tutorialHours: 1,
      labHours: 0,
      status: 'ACTIVE',
    });

    clashingCourse = await Course.create({
      courseCode: `CLASH_${Date.now().toString().slice(-4)}`,
      courseName: 'Clashing Course Test',
      creditHours: 3,
      courseType: 'elective',
      recommendedSemester: [5],
      offeringSeason: ['Winter'],
      lectureHours: 2,
      tutorialHours: 1,
      labHours: 0,
      status: 'ACTIVE',
    });

    // 5. Create Offerings
    mainOffering = await CourseOffering.create({
      course: mainCourse._id,
      term: activeTerm._id,
      instructors: ['Dr. Main'],
      eligibleGroups: [{ major: 'CS', semester: 5 }],
      publicationStatus: 'published',
    });

    unpublishedOffering = await CourseOffering.create({
      course: unpublishedCourse._id,
      term: activeTerm._id,
      instructors: ['Dr. Unpublished'],
      eligibleGroups: [{ major: 'CS', semester: 5 }],
      publicationStatus: 'draft', // unpublished
    });

    const clashingOffering = await CourseOffering.create({
      course: clashingCourse._id,
      term: activeTerm._id,
      instructors: ['Dr. Clash'],
      eligibleGroups: [{ major: 'CS', semester: 5 }],
      publicationStatus: 'published',
    });

    // 6. Create Slots for Main Course
    lectureSlot1 = await CourseSlot.create({
      offering: mainOffering._id,
      term: activeTerm._id,
      type: 'lecture',
      groupNumber: 1,
      day: 'Sunday',
      startTime: '08:15',
      endTime: '09:45',
      room: 'H1',
      maxCapacity: 30,
      assignedCount: 0,
    });

    tutorialSlot1 = await CourseSlot.create({
      offering: mainOffering._id,
      term: activeTerm._id,
      type: 'tutorial',
      groupNumber: 1,
      day: 'Monday',
      startTime: '10:00',
      endTime: '11:30',
      room: 'C5.101',
      maxCapacity: 30,
      assignedCount: 0,
    });

    labSlot1 = await CourseSlot.create({
      offering: mainOffering._id,
      term: activeTerm._id,
      type: 'lab',
      groupNumber: 1,
      day: 'Tuesday',
      startTime: '11:45',
      endTime: '13:15',
      room: 'C7.201',
      maxCapacity: 30,
      assignedCount: 0,
    });

    // Clashing slot: same Sunday slot 1 (08:15 - 09:45)
    clashingLectureSlot = await CourseSlot.create({
      offering: clashingOffering._id,
      term: activeTerm._id,
      type: 'lecture',
      groupNumber: 1,
      day: 'Sunday',
      startTime: '08:15',
      endTime: '09:45',
      room: 'H2',
      maxCapacity: 30,
      assignedCount: 0,
    });

    // Fast batch seed: complete the other curriculum courses that can be mandatory (core and humanities,
    // Reqs. 61, 63) once for testStudent, so none of them is left unattended.
    const otherCoreCourses = await Course.find({
      status: 'ACTIVE',
      faculty: testStudent.faculty,
      major: { $in: [testStudent.major, 'BOTH'] },
      courseType: { $in: ['core', 'huma'] },
    });
    const recordsToInsert = otherCoreCourses
      .filter((c) => c.courseCode !== prereqCourse.courseCode)
      .map((c) => ({
        student: testStudent._id,
        course: c._id,
        status: 'COMPLETED',
        grade: 'A',
        academicYear: '2024-2025',
        termSeason: 'WINTER',
      }));
    if (recordsToInsert.length > 0) {
      await AcademicRecord.insertMany(recordsToInsert);
    }
  });

  afterAll(async () => {
    // Clean up test documents
    if (testStudent) {
      await DraftSchedule.deleteMany({ student: testStudent._id });
      await ProcessedSchedule.deleteMany({ student: testStudent._id });
      await AcademicRecord.deleteMany({ student: testStudent._id });
      await SlotChangeRequest.deleteMany({ student: testStudent._id });
      await ExtraHoursRequest.deleteMany({ student: testStudent._id });
      await MandatoryCourseRemovalRequest.deleteMany({ student: testStudent._id });
      await ScheduleActivityLog.deleteMany({ studentId: testStudent._id });
      await Student.deleteOne({ _id: testStudent._id });
      if (studentUser) await User.deleteOne({ _id: studentUser._id });
    }
    if (mainCourse) await Course.deleteOne({ _id: mainCourse._id });
    if (prereqCourse) await Course.deleteOne({ _id: prereqCourse._id });
    if (unpublishedCourse) await Course.deleteOne({ _id: unpublishedCourse._id });
    if (clashingCourse) await Course.deleteOne({ _id: clashingCourse._id });
  });

  beforeEach(async () => {
    // Reset draft schedule and requests for each test
    await DraftSchedule.deleteMany({ student: testStudent._id });
    await ProcessedSchedule.deleteMany({ student: testStudent._id });
    await SlotChangeRequest.deleteMany({ student: testStudent._id });
    await ExtraHoursRequest.deleteMany({ student: testStudent._id });
    await MandatoryCourseRemovalRequest.deleteMany({ student: testStudent._id });
    // Only reset prereqCourse record for testStudent
    await AcademicRecord.deleteMany({ student: testStudent._id, course: prereqCourse._id });
    testStudent.workflowStatus = 'Draft';
    testStudent.blockingStep = 'Draft under revision by advisor';
    await testStudent.save();
  });

  // ====================================================================================
  // REQUIREMENT 79: View all validation issues in a draft schedule before processing
  // ====================================================================================
  describe('Requirement 79: Pre-Processing Validation Engine', () => {
    test('TC-141: 1. Returns isValid: false and EMPTY_SCHEDULE when draft has no courses', async () => {
      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [],
        slots: [],
        status: 'Draft',
      });

      const res = await request(app)
        .get(`/api/advisors/students/${testStudent.studentId}/draft/validate?term=${activeTerm.name}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.isValid).toBe(false);
      const issueTypes = res.body.data.blockingIssues.map((i) => i.type);
      expect(issueTypes).toContain('EMPTY_SCHEDULE');
    });

    test('TC-141, TC-277: 2. Detects UNMET_PREREQUISITE when a course prerequisite is not completed', async () => {
      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{
          course: mainCourse._id,
          courseCode: mainCourse.courseCode,
          courseName: mainCourse.courseName,
          creditHours: mainCourse.creditHours,
          isMandatory: false,
        }],
        slots: [],
        status: 'Draft',
      });

      const res = await request(app)
        .get(`/api/advisors/students/${testStudent.studentId}/draft/validate?term=${activeTerm.name}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.isValid).toBe(false);
      const prereqIssue = res.body.data.blockingIssues.find((i) => i.type === 'UNMET_PREREQUISITE');
      expect(prereqIssue).toBeDefined();
      expect(prereqIssue.prerequisite).toBe(prereqCourse.courseCode);
    });

    test('TC-141, TC-277: 3. Detects UNPUBLISHED_OFFERING when a course offering is in draft status', async () => {
      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{
          course: unpublishedCourse._id,
          courseCode: unpublishedCourse.courseCode,
          courseName: unpublishedCourse.courseName,
          creditHours: unpublishedCourse.creditHours,
          isMandatory: false,
        }],
        slots: [],
        status: 'Draft',
      });

      const res = await request(app)
        .get(`/api/advisors/students/${testStudent.studentId}/draft/validate?term=${activeTerm.name}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.isValid).toBe(false);
      const unpubIssue = res.body.data.blockingIssues.find((i) => i.type === 'UNPUBLISHED_OFFERING');
      expect(unpubIssue).toBeDefined();
      expect(unpubIssue.courseCode).toBe(unpublishedCourse.courseCode);
    });

    test('TC-141, TC-277: 4. Detects MISSING_REQUIRED_SLOT when required lecture, tutorial, or lab slots are not assigned', async () => {
      // Satisfy prerequisite first
      await AcademicRecord.create({
        student: testStudent._id,
        course: prereqCourse._id,
        status: 'COMPLETED',
        grade: 'A',
        semester: 3,
        academicYear: '2025-2026',
        termSeason: 'WINTER',
        term: activeTerm._id,
      });

      // Draft with mainCourse but only lecture slot assigned (missing tutorial and lab)
      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{
          course: mainCourse._id,
          courseCode: mainCourse.courseCode,
          courseName: mainCourse.courseName,
          creditHours: mainCourse.creditHours,
          isMandatory: false,
        }],
        slots: [{
          slotId: lectureSlot1._id,
          courseCode: mainCourse.courseCode,
          courseName: mainCourse.courseName,
          componentType: 'lecture',
          groupNumber: 'G1',
          day: 'Sunday',
          startTime: '08:15',
          endTime: '09:45',
        }],
        status: 'Draft',
      });

      const res = await request(app)
        .get(`/api/advisors/students/${testStudent.studentId}/draft/validate?term=${activeTerm.name}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.isValid).toBe(false);
      const slotIssues = res.body.data.blockingIssues.filter((i) => i.type === 'MISSING_REQUIRED_SLOT');
      expect(slotIssues.length).toBe(2); // tutorial and lab
      const componentTypes = slotIssues.map((s) => s.componentType);
      expect(componentTypes).toContain('tutorial');
      expect(componentTypes).toContain('lab');
    });

    test('TC-141, TC-277: 5. Detects TIMETABLE_CLASH when two assigned slots share day and overlapping time', async () => {
      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [
          { course: mainCourse._id, courseCode: mainCourse.courseCode, creditHours: 4 },
          { course: clashingCourse._id, courseCode: clashingCourse.courseCode, creditHours: 3 },
        ],
        slots: [
          {
            slotId: lectureSlot1._id,
            courseCode: mainCourse.courseCode,
            componentType: 'lecture',
            day: 'Sunday',
            startTime: '08:15',
            endTime: '09:45',
          },
          {
            slotId: clashingLectureSlot._id,
            courseCode: clashingCourse.courseCode,
            componentType: 'lecture',
            day: 'Sunday',
            startTime: '08:15',
            endTime: '09:45',
          },
        ],
        status: 'Draft',
      });

      const res = await request(app)
        .get(`/api/advisors/students/${testStudent.studentId}/draft/validate?term=${activeTerm.name}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.isValid).toBe(false);
      const clashIssue = res.body.data.blockingIssues.find((i) => i.type === 'TIMETABLE_CLASH');
      expect(clashIssue).toBeDefined();
      expect(clashIssue.day).toBe('Sunday');
    });

    test('TC-141, TC-277: 6. Detects CAPACITY_EXCEEDED when an assigned slot exceeds max capacity', async () => {
      // Overbook tutorialSlot1
      await CourseSlot.findByIdAndUpdate(tutorialSlot1._id, { assignedCount: 35, maxCapacity: 30 });

      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{ course: mainCourse._id, courseCode: mainCourse.courseCode, creditHours: 4 }],
        slots: [{
          slotId: tutorialSlot1._id,
          courseCode: mainCourse.courseCode,
          componentType: 'tutorial',
          day: 'Monday',
          startTime: '10:00',
          endTime: '11:30',
        }],
        status: 'Draft',
      });

      const res = await request(app)
        .get(`/api/advisors/students/${testStudent.studentId}/draft/validate?term=${activeTerm.name}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.isValid).toBe(false);
      const capIssue = res.body.data.blockingIssues.find((i) => i.type === 'CAPACITY_EXCEEDED');
      expect(capIssue).toBeDefined();
      expect(capIssue.assignedCount).toBe(35);

      // Revert capacity
      await CourseSlot.findByIdAndUpdate(tutorialSlot1._id, { assignedCount: 0, maxCapacity: 30 });
    });

    test('TC-141: 7. Returns isValid: true and 0 blocking issues when all requirements are satisfied', async () => {
      // Ensure prerequisite is completed
      await AcademicRecord.findOneAndUpdate(
        { student: testStudent._id, course: prereqCourse._id },
        {
          student: testStudent._id,
          course: prereqCourse._id,
          status: 'COMPLETED',
          academicYear: '2025-2026',
          termSeason: 'WINTER',
        },
        { upsert: true }
      );

      // Clear any unresolved mandatory course by approving a removal request or none exist
      await MandatoryCourseRemovalRequest.create({
        student: testStudent._id,
        advisor: advisorUser._id,
        term: activeTerm._id,
        course: prereqCourse._id,
        reason: 'FIRST_MAKEUP',
        status: 'APPROVED',
      });

      // Complete schedule with all required slots (lecture, tutorial, lab)
      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{
          course: mainCourse._id,
          courseCode: mainCourse.courseCode,
          courseName: mainCourse.courseName,
          creditHours: mainCourse.creditHours,
          isMandatory: false,
        }],
        slots: [
          {
            slotId: lectureSlot1._id,
            courseCode: mainCourse.courseCode,
            courseName: mainCourse.courseName,
            componentType: 'lecture',
            groupNumber: 'G1',
            day: 'Sunday',
            startTime: '08:15',
            endTime: '09:45',
            room: 'H1',
            instructor: 'Dr. Main',
          },
          {
            slotId: tutorialSlot1._id,
            courseCode: mainCourse.courseCode,
            courseName: mainCourse.courseName,
            componentType: 'tutorial',
            groupNumber: 'T1',
            day: 'Monday',
            startTime: '10:00',
            endTime: '11:30',
            room: 'C5.101',
            instructor: 'TA Alex',
          },
          {
            slotId: labSlot1._id,
            courseCode: mainCourse.courseCode,
            courseName: mainCourse.courseName,
            componentType: 'lab',
            groupNumber: 'L1',
            day: 'Tuesday',
            startTime: '11:45',
            endTime: '13:15',
            room: 'C7.201',
            instructor: 'Eng. Sarah',
          },
        ],
        status: 'Draft',
      });

      const res = await request(app)
        .get(`/api/advisors/students/${testStudent.studentId}/draft/validate?term=${activeTerm.name}`)
        .set('Authorization', `Bearer ${advisorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.isValid).toBe(true);
      expect(res.body.data.blockingIssues.length).toBe(0);
      expect(res.body.data.summary.totalCourses).toBe(1);
      expect(res.body.data.summary.totalSlots).toBe(3);
    });
  });

  // ====================================================================================
  // REQUIREMENT 80: Mark schedule Ready for Student Review
  // ====================================================================================
  describe('Requirement 80: Mark Ready for Student Review', () => {
    test('TC-143: 8. Rejects marking ready for review with 400 if draft has blocking issues', async () => {
      // Draft has missing tutorial and lab slots
      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{ course: mainCourse._id, courseCode: mainCourse.courseCode, creditHours: 4 }],
        slots: [{
          slotId: lectureSlot1._id,
          courseCode: mainCourse.courseCode,
          componentType: 'lecture',
          day: 'Sunday',
          startTime: '08:15',
          endTime: '09:45',
        }],
        status: 'Draft',
      });

      const res = await request(app)
        .post(`/api/advisors/students/${testStudent.studentId}/draft/ready-for-review`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ term: activeTerm.name });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('blocking validation issues');
    });

    test('TC-142: 9. Successfully marks valid schedule Ready for Student Review, updating workflow and ProcessedSchedule', async () => {
      // Ensure prereq is satisfied
      await AcademicRecord.findOneAndUpdate(
        { student: testStudent._id, course: prereqCourse._id },
        {
          student: testStudent._id,
          course: prereqCourse._id,
          status: 'COMPLETED',
          academicYear: '2025-2026',
          termSeason: 'WINTER',
        },
        { upsert: true }
      );

      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{
          course: mainCourse._id,
          courseCode: mainCourse.courseCode,
          courseName: mainCourse.courseName,
          creditHours: 4,
        }],
        slots: [
          { slotId: lectureSlot1._id, courseCode: mainCourse.courseCode, componentType: 'lecture', day: 'Sunday', startTime: '08:15', endTime: '09:45' },
          { slotId: tutorialSlot1._id, courseCode: mainCourse.courseCode, componentType: 'tutorial', day: 'Monday', startTime: '10:00', endTime: '11:30' },
          { slotId: labSlot1._id, courseCode: mainCourse.courseCode, componentType: 'lab', day: 'Tuesday', startTime: '11:45', endTime: '13:15' },
        ],
        status: 'Draft',
      });

      const res = await request(app)
        .post(`/api/advisors/students/${testStudent.studentId}/draft/ready-for-review`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ term: activeTerm.name });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.studentDetails.workflowStatus).toBe('Ready for Student Review');
      expect(res.body.data.studentDetails.blockingStep).toBe('Waiting on student review');
      expect(res.body.data.draft.status).toBe('Ready for Student Review');

      // Verify ProcessedSchedule was created with scheduleStatus = 'Ready for Student Review'
      const processed = await ProcessedSchedule.findOne({ student: testStudent._id, term: activeTerm.name });
      expect(processed).toBeDefined();
      expect(processed.scheduleStatus).toBe('Ready for Student Review');
      expect(processed.slots.length).toBe(3);

      // Verify student can view their weekly schedule via scheduleController
      const viewRes = await request(app)
        .get(`/api/schedules/${testStudent.studentId}/weekly`)
        .set('Authorization', `Bearer ${studentToken}`);
      expect(viewRes.status).toBe(200);
      expect(viewRes.body.data.scheduleStatus).toBe('Ready for Student Review');
    });
  });

  // ====================================================================================
  // REQUIREMENT 81: Process an advising schedule
  // ====================================================================================
  describe('Requirement 81: Process Advising Schedule', () => {
    beforeEach(async () => {
      // Set up a valid schedule in READY_FOR_REVIEW state
      await AcademicRecord.findOneAndUpdate(
        { student: testStudent._id, course: prereqCourse._id },
        {
          student: testStudent._id,
          course: prereqCourse._id,
          status: 'COMPLETED',
          academicYear: '2025-2026',
          termSeason: 'WINTER',
        },
        { upsert: true }
      );

      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{
          course: mainCourse._id,
          courseCode: mainCourse.courseCode,
          courseName: mainCourse.courseName,
          creditHours: 4,
        }],
        slots: [
          { slotId: lectureSlot1._id, courseCode: mainCourse.courseCode, componentType: 'lecture', day: 'Sunday', startTime: '08:15', endTime: '09:45' },
          { slotId: tutorialSlot1._id, courseCode: mainCourse.courseCode, componentType: 'tutorial', day: 'Monday', startTime: '10:00', endTime: '11:30' },
          { slotId: labSlot1._id, courseCode: mainCourse.courseCode, componentType: 'lab', day: 'Tuesday', startTime: '11:45', endTime: '13:15' },
        ],
        status: 'Ready for Student Review',
        version: 1,
      });

      testStudent.workflowStatus = 'Ready for Student Review';
      testStudent.blockingStep = 'Waiting on student review';
      await testStudent.save();

      await ProcessedSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        scheduleStatus: 'Ready for Student Review',
        slots: [
          { courseCode: mainCourse.courseCode, componentType: 'lecture', day: 'Sunday', startTime: '08:15', endTime: '09:45' },
        ],
        version: 1,
      });
    });

    test('TC-145: 10. Blocks processing when a student has a Pending slot-change request', async () => {
      await SlotChangeRequest.create({
        student: testStudent._id,
        courseCode: mainCourse.courseCode,
        componentType: 'lecture',
        currentGroup: 'G1',
        preferenceNote: 'Need morning slot',
        status: 'Pending',
      });

      const res = await request(app)
        .post(`/api/advisors/students/${testStudent.studentId}/draft/process`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ term: activeTerm.name });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('pending slot-change requests');
    });

    test('TC-146: 11. Blocks processing when a required extra-hours request remains unresolved', async () => {
      await ExtraHoursRequest.create({
        student: testStudent._id,
        advisor: advisorUser._id,
        term: activeTerm._id,
        courses: [{
          course: mainCourse._id,
          courseCode: mainCourse.courseCode,
          courseName: mainCourse.courseName,
          creditHours: 4,
          isRepeated: false,
        }],
        requestedCreditHours: 4,
        itemizedCost: { totalHours: 4, subtotals: [], totalCost: 4000 },
        status: 'PENDING',
      });

      const res = await request(app)
        .post(`/api/advisors/students/${testStudent.studentId}/draft/process`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ term: activeTerm.name });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('extra-hours approval or payment choice');
    });

    test('TC-144, TC-464, TC-279: 12. Successfully processes schedule, finalizes workflow, updates ProcessedSchedule, and logs audit (a Rejected slot-change request does not block)', async () => {
      await SlotChangeRequest.deleteMany({ student: testStudent._id });
      await SlotChangeRequest.create({ student: testStudent._id, courseCode: mainCourse.courseCode, componentType: 'lecture', currentGroup: 'G1', status: 'Rejected' });
      const res = await request(app)
        .post(`/api/advisors/students/${testStudent.studentId}/draft/process`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ term: activeTerm.name });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.studentDetails.workflowStatus).toBe('Processed');
      expect(res.body.data.studentDetails.blockingStep).toBe('None');
      expect(res.body.data.draft.status).toBe('Processed');

      // Verify ProcessedSchedule is now Processed
      const processed = await ProcessedSchedule.findOne({ student: testStudent._id, term: activeTerm.name });
      expect(processed.scheduleStatus).toBe('Processed');

      // Verify ScheduleActivityLog has PROCESSED action
      const log = await ScheduleActivityLog.findOne({ studentId: testStudent._id, action: 'PROCESSED' });
      expect(log).toBeDefined();
      expect(log.scheduleVersion).toBe(1);
      expect(log.userId.toString()).toBe(advisorUser._id.toString());
      expect(log.scheduleSnapshot.term).toBe(activeTerm.name);
      expect(log.scheduleSnapshot.slots.length).toBeGreaterThan(0);
    });
  });

  // ====================================================================================
  // REQUIREMENT 82: Reopen a processed advising schedule with reason
  // ====================================================================================
  describe('Requirement 82: Reopen Advising Schedule', () => {
    beforeEach(async () => {
      // Set student and schedule to Processed state
      await DraftSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        courses: [{ course: mainCourse._id, courseCode: mainCourse.courseCode, creditHours: 4 }],
        slots: [
          { slotId: lectureSlot1._id, courseCode: mainCourse.courseCode, componentType: 'lecture', day: 'Sunday', startTime: '08:15', endTime: '09:45' },
        ],
        status: 'Processed',
        version: 1,
      });

      testStudent.workflowStatus = 'Processed';
      testStudent.blockingStep = 'None';
      await testStudent.save();

      await ProcessedSchedule.create({
        student: testStudent._id,
        term: activeTerm.name,
        scheduleStatus: 'Processed',
        slots: [
          { courseCode: mainCourse.courseCode, componentType: 'lecture', day: 'Sunday', startTime: '08:15', endTime: '09:45' },
        ],
        version: 1,
      });
    });

    test('TC-148: 13. Rejects reopen request when reason is missing or empty whitespace', async () => {
      const res = await request(app)
        .post(`/api/advisors/students/${testStudent.studentId}/draft/reopen`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ term: activeTerm.name, reason: '   ' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('A valid reason is strictly required');
    });

    test('TC-432: 14. Rejects reopen when schedule is in Draft state (neither processed nor in review)', async () => {
      testStudent.workflowStatus = 'Draft';
      await testStudent.save();
      await DraftSchedule.updateOne({ student: testStudent._id }, { status: 'Draft' });

      const res = await request(app)
        .post(`/api/advisors/students/${testStudent.studentId}/draft/reopen`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ term: activeTerm.name, reason: 'Need to add elective' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Only processed or ready for review schedules can be reopened');
    });

    test('TC-147, TC-280: 15. Successfully reopens schedule: sets workflow to Reopened, updates blockingStep, increments version, logs audit', async () => {
      const reopenReason = 'Student requested change of elective course due to job conflict';

      const res = await request(app)
        .post(`/api/advisors/students/${testStudent.studentId}/draft/reopen`)
        .set('Authorization', `Bearer ${advisorToken}`)
        .send({ term: activeTerm.name, reason: reopenReason });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.studentDetails.workflowStatus).toBe('Reopened');
      expect(res.body.data.studentDetails.blockingStep).toBe('Draft under revision by advisor');
      expect(res.body.data.draft.status).toBe('Draft');
      expect(res.body.data.draft.version).toBe(2);

      // Verify ProcessedSchedule scheduleStatus changed to 'Draft' (hiding it from student)
      const processed = await ProcessedSchedule.findOne({ student: testStudent._id, term: activeTerm.name });
      expect(processed.scheduleStatus).toBe('Draft');

      // Verify student cannot view reopened schedule
      const studentViewRes = await request(app)
        .get(`/api/schedules/${testStudent.studentId}/weekly`)
        .set('Authorization', `Bearer ${studentToken}`);
      expect(studentViewRes.status).toBe(403);
      expect(studentViewRes.body.message).toContain('Schedule not yet available for review');

      // Verify ScheduleActivityLog has REOPENED action with reason and advisor userId
      const log = await ScheduleActivityLog.findOne({ studentId: testStudent._id, action: 'REOPENED' });
      expect(log).toBeDefined();
      expect(log.scheduleVersion).toBe(2);
      expect(log.reopeningReason).toBe(reopenReason);
      expect(log.userId.toString()).toBe(advisorUser._id.toString());
      expect(log.scheduleSnapshot.term).toBe(activeTerm.name);
      expect(log.scheduleSnapshot.slots).toHaveLength(1);
    });
  });
});
