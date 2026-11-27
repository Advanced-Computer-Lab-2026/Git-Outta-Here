const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../server/server'); 
const config = require('../../server/config/env');
const Student = require('../../server/models/Student');
const Course = require('../../server/models/Course');
const ExitExamRequest = require('../../server/models/ExitExamRequest');
const AcademicRecord = require('../../server/models/AcademicRecord');
const { passElectives } = require('../helpers/factories');

describe('Graduation Plans and Exit Exams (Requirements 103–109)', () => {
  let advisorToken;
  let coordinatorToken;
  let studentId;
  let courseId;
  let draftPlanId;
  let exitExamRequestId;

  beforeAll(async () => {
    // Ensure database connection is active using the correct project environment config
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.MONGO_URI);
    }

    // 1. Login as pre-seeded advisor (Mina Abdelmassih)
    const advisorLoginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'mina.abdelmassih@guc.edu.eg',
        password: 'Advisor@123'
      });
    
    expect(advisorLoginRes.status).toBe(200);
    advisorToken = advisorLoginRes.body.data.token || advisorLoginRes.body.data.accessToken;

    // 2. Login as pre-seeded coordinator (Minerva McGonagall) from coordinator.json
    const coordinatorLoginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'minerva.mcgonagall@guc.edu.eg',
        password: 'cordin123'
      });

    expect(coordinatorLoginRes.status).toBe(200);
    coordinatorToken = coordinatorLoginRes.body.data.token || coordinatorLoginRes.body.data.accessToken;

    // 3. Fetch student (Ahmed Ali) and active course (MATH 301) IDs from seed
    const student = await Student.findOne({ studentId: '67-10001' });
    const course = await Course.findOne({ courseCode: 'MATH 301' });

    expect(student).not.toBeNull();
    expect(course).not.toBeNull();

    studentId = student._id.toString();
    courseId = course._id.toString();

    // Req. 107/108: the student has finished every core course except MATH 301, which is the one failed course.
    const records = await AcademicRecord.find({ student: student._id }).populate('course');
    const passed = new Set(records.filter((r) => r.status === 'COMPLETED').map((r) => String(r.course._id)));
    await AcademicRecord.deleteMany({ student: student._id, course: course._id });
    const core = await Course.find({ status: 'ACTIVE', courseType: 'core', major: { $in: [student.major, 'BOTH'] } });
    for (const c of core.filter((x) => String(x._id) !== courseId && !passed.has(String(x._id)))) {
      await AcademicRecord.create({ student: student._id, course: c._id, courseCode: c.courseCode, grade: 'B', status: 'COMPLETED', semester: 1, academicYear: '2024-2025', termSeason: 'WINTER' });
    }
    await AcademicRecord.create({ student: student._id, course: course._id, courseCode: course.courseCode, grade: 'F', status: 'FAILED', semester: 8, academicYear: '2025-2026', termSeason: 'SPRING' });
    // A submitted plan accounts for exactly four electives.
    await passElectives('67-10001');
  }, 20000); // Increased timeout to 20 seconds for setup hook

  afterAll(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
  });

  // ==========================================
  // Requirements 103, 106: Create Draft Graduation Plan
  // ==========================================
  test('TC-181, TC-189: Req 103, 106 - Advisor can create and save a private draft graduation plan', async () => {
    const res = await request(app)
      .post('/api/graduation')
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({
        studentId: studentId,
        plannedTerms: [
          {
            termName: 'Winter 2026',
            termSeason: 'WINTER',
            academicYear: '2025-2026',
            courses: [
              { courseId: courseId, isExitExam: false }
            ]
          }
        ]
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('DRAFT');
    
    draftPlanId = res.body.data._id;
  });

  // ==========================================
  // Requirement 104: Update Draft Graduation Plan
  // ==========================================
  test('TC-185: Req 104 - Advisor can update a graduation plan while it is still a draft', async () => {
    const res = await request(app)
      .put(`/api/graduation/${draftPlanId}`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({
        plannedTerms: [
          {
            termName: 'Winter 2026',
            termSeason: 'WINTER',
            academicYear: '2025-2026',
            courses: [
              { courseId: courseId, isExitExam: false }
            ]
          }
        ]
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.plannedTerms[0].courses[0].isExitExam).toBe(false);
  });

  // ==========================================
  // Requirement 107: Submit Finalized Graduation Plan
  // ==========================================
  test('TC-190: Req 107 - Advisor can submit a finalized graduation plan making it read-only', async () => {
    const res = await request(app)
      .post(`/api/graduation/${draftPlanId}/submit`)
      .set('Authorization', `Bearer ${advisorToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('SUBMITTED');

    // Attempting to update a submitted plan should fail (Req 104 restriction)
    const updateAfterSubmitRes = await request(app)
      .put(`/api/graduation/${draftPlanId}`)
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({
        plannedTerms: []
      });

    expect(updateAfterSubmitRes.status).toBe(400);
    expect(updateAfterSubmitRes.body.success).toBe(false);
  });

  // ==========================================
  // Requirement 108: Request an Exit Exam
  // ==========================================
  test('TC-192: Req 108 - Advisor can request an exit exam for a senior student with an unrepeatable failed course', async () => {
    const res = await request(app)
      .post('/api/exit-exams')
      .set('Authorization', `Bearer ${advisorToken}`)
      .send({
        studentId: studentId,
        courseId: courseId,
        reason: 'Course not offered in upcoming term and student is in final semester.'
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('PENDING');

    exitExamRequestId = res.body.data._id;
  });

  // ==========================================
  // Requirement 109: Coordinator Approve/Reject Exit Exam
  // ==========================================
  test('TC-194: Req 109 - Coordinator can approve or reject an exit exam request with a response note via API', async () => {
    const decisionRes = await request(app)
      .put(`/api/exit-exams/${exitExamRequestId}/decision`)
      .set('Authorization', `Bearer ${coordinatorToken}`)
      .send({
        status: 'APPROVED',
        coordinatorResponse: 'Approved for graduation exit exam replacement.'
      });

    expect(decisionRes.status).toBe(200);
    expect(decisionRes.body.success).toBe(true);
    expect(decisionRes.body.data.status).toBe('APPROVED');
    expect(decisionRes.body.data.coordinatorResponse).toBe('Approved for graduation exit exam replacement.');
  });

  // ==========================================
  // Requirement 105: Delete Draft Plan Restriction Test
  // ==========================================
  test('TC-188: Req 105 - Submitted or finalized plan cannot be deleted', async () => {
    const deleteRes = await request(app)
      .delete(`/api/graduation/${draftPlanId}`)
      .set('Authorization', `Bearer ${advisorToken}`);

    // Since draftPlanId was already submitted in Req 107, deletion must be blocked (400)
    expect(deleteRes.status).toBe(400);
    expect(deleteRes.body.success).toBe(false);
  });
});