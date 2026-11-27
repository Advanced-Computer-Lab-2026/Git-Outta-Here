/**
 * Requirements 113, 114, 115: the Coordinator decides on a graduation plan, and the student sees the outcome.
 * Integration tests over the real routes.
 *
 *   cd server && npx jest tests/graduationDecision_req113_115.test.js --forceExit
 *
 * Needs the MongoDB connection from .env. The suite creates its OWN throwaway advisors, students, plans and
 * exit-exam requests (names start with "Req113") and deletes them afterwards, so seeded data is never changed.
 *
 *   113  a Coordinator accepts or rejects a SUBMITTED plan and must give a response note; a rejection returns the
 *        plan to its creating Advisor as a private draft that can be corrected and resubmitted
 *   114  an advising student sees their own plan only after the Coordinator accepted it
 *   115  an advising student sees the status and Coordinator response of the exit-exam requests submitted for them
 */
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const config = require('../../server/config/env');
const app = require('../../server/server');

const User = require('../../server/models/User');
const Student = require('../../server/models/Student');
const Advisor = require('../../server/models/Advisor');
const Course = require('../../server/models/Course');
const GraduationPlan = require('../../server/models/GraduationPlan');
const ExitExamRequest = require('../../server/models/ExitExamRequest');
const Notification = require('../../server/models/Notification');

jest.setTimeout(180000);
jest.retryTimes(2);

const STAMP = Date.now();
const S6 = String(STAMP).slice(-6);

const sign = (id, role) => jwt.sign({ id: String(id), role }, config.JWT_SECRET);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

const created = { users: [], students: [], advisors: [], plans: [], exitExams: [] };
let advisor;
let otherAdvisor;
let stu = {};
let course;
let coordinatorToken;
let adminToken;

async function makeUser(fullName, email, role) {
  const user = await User.create({ fullName, email, password: 'not-a-real-password-hash', role });
  created.users.push(user._id);
  return user;
}

async function makeAdvisor(label) {
  const user = await makeUser(`Req113 ${label} ${STAMP}`, `req113.${label.toLowerCase()}.${STAMP}@guc.edu.eg`, 'ADVISOR');
  const doc = await Advisor.create({ user: user._id });
  created.advisors.push(doc._id);
  return { user, advisor: doc, token: sign(user._id, 'ADVISOR') };
}

async function makeStudent(letter) {
  const user = await makeUser(`Req113 Student ${letter} ${STAMP}`, `req113.student.${letter.toLowerCase()}.${STAMP}@student.guc.edu.eg`, 'STUDENT');
  const student = await Student.create({
    user: user._id,
    studentId: `96-${letter}${S6}`,
    studentType: 'ADVISING',
    faculty: 'MET',
    major: 'CS',
    currentSemester: 9,
    // Every plan in this suite is written by the Alpha advisor, so its students are assigned to Alpha.
    advisor: advisor?.advisor?._id
  });
  created.students.push(student._id);
  return { user, student, token: sign(user._id, 'STUDENT') };
}

async function makePlan(owner, who, status, extra = {}) {
  const doc = await GraduationPlan.create({
    student: who.student._id,
    advisor: owner.advisor._id,
    status,
    totalRemainingCredits: course.creditHours,
    plannedTerms: [{
      termName: 'Winter 2026',
      termSeason: 'WINTER',
      academicYear: '2026-2027',
      courses: [{ course: course._id, courseCode: course.courseCode, creditHours: course.creditHours }],
      totalCredits: course.creditHours
    }],
    ...(status === 'SUBMITTED' ? { submittedAt: new Date('2026-10-05T10:00:00Z') } : {}),
    ...extra
  });
  created.plans.push(doc._id);
  return doc;
}

async function makeExitExam(who, status, response, createdAt) {
  const doc = await ExitExamRequest.create({
    student: who.student._id,
    advisor: advisor.advisor._id,
    course: course._id,
    courseCode: course.courseCode,
    reason: 'Failed twice and the course is not offered this summer.',
    status,
    ...(response ? { coordinatorResponse: response } : {}),
    ...(createdAt ? { createdAt: new Date(createdAt) } : {})
  });
  created.exitExams.push(doc._id);
  return doc;
}

const decide = (id, body, token = coordinatorToken) => request(app).put(`/api/graduation/${id}/decision`).set(auth(token)).send(body);
const reload = (id) => GraduationPlan.findById(id).lean();

beforeAll(async () => {
  mongoose.set('bufferTimeoutMS', 60000);
  for (let attempt = 1; mongoose.connection.readyState === 0; attempt++) {
    try {
      await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 20000, family: 4 });
    } catch (err) {
      if (attempt >= 6) throw err;
      await mongoose.disconnect().catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  course = await Course.findOne({ status: 'ACTIVE' }).lean();
  if (!course) throw new Error('No course in the database to build plans with');

  advisor = await makeAdvisor('Alpha');
  otherAdvisor = await makeAdvisor('Beta');
  for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) stu[letter] = await makeStudent(letter);

  coordinatorToken = sign((await makeUser(`Req113 Coord ${STAMP}`, `req113.coord.${STAMP}@guc.edu.eg`, 'COORDINATOR'))._id, 'COORDINATOR');
  adminToken = sign((await makeUser(`Req113 Admin ${STAMP}`, `req113.admin.${STAMP}@guc.edu.eg`, 'ADMINISTRATOR'))._id, 'ADMINISTRATOR');
}, 180000);

afterAll(async () => {
  try {
    await Notification.deleteMany({ userId: { $in: created.users } });
    await ExitExamRequest.deleteMany({ _id: { $in: created.exitExams } });
    await GraduationPlan.deleteMany({ _id: { $in: created.plans } });
    await Student.deleteMany({ _id: { $in: created.students } });
    await Advisor.deleteMany({ _id: { $in: created.advisors } });
    await User.deleteMany({ _id: { $in: created.users } });
  } finally {
    await mongoose.disconnect();
  }
});

// ───────────────────────────── Req 113 ─────────────────────────────
describe('Req 113 - Coordinator accepts or rejects a submitted graduation plan', () => {
  test('TC-199: accepting a submitted plan stores the status, the note and the decision time', async () => {
    const plan = await makePlan(advisor, stu.A, 'SUBMITTED');
    const res = await decide(plan._id, { decision: 'ACCEPTED', note: 'Complete and achievable within one year.' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ACCEPTED');
    expect(res.body.data.coordinatorResponse).toBe('Complete and achievable within one year.');

    const saved = await reload(plan._id);
    expect(saved.status).toBe('ACCEPTED');
    expect(saved.decidedAt).toBeTruthy();
    expect(saved.decisionHistory).toHaveLength(1);
    expect(saved.decisionHistory[0]).toMatchObject({ decision: 'ACCEPTED', note: 'Complete and achievable within one year.' });
  });

  test('the decision accepts the status / coordinatorResponse field names too, and is case-insensitive', async () => {
    const plan = await makePlan(advisor, stu.B, 'SUBMITTED');
    const res = await decide(plan._id, { status: 'accepted', coordinatorResponse: '  Fine.  ' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ACCEPTED');
    expect(res.body.data.coordinatorResponse).toBe('Fine.');
  });

  test('TC-200, TC-322: rejecting returns the plan to its Advisor as a private draft with the note kept', async () => {
    const plan = await makePlan(advisor, stu.C, 'SUBMITTED');
    const res = await decide(plan._id, { decision: 'REJECTED', note: 'Move CSEN 603 after its prerequisite.' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DRAFT');
    expect(res.body.data.coordinatorResponse).toBe('Move CSEN 603 after its prerequisite.');

    const saved = await reload(plan._id);
    expect(saved.status).toBe('DRAFT');
    expect(saved.submittedAt).toBeUndefined();
    expect(saved.decisionHistory[0]).toMatchObject({ decision: 'REJECTED', note: 'Move CSEN 603 after its prerequisite.' });
  });

  test('a rejected plan is private again: the creating Advisor sees it, the Coordinator no longer does', async () => {
    const plan = await makePlan(advisor, stu.D, 'SUBMITTED');
    await decide(plan._id, { decision: 'REJECTED', note: 'Please revise.' });

    const own = await request(app).get(`/api/graduation/${plan._id}`).set(auth(advisor.token));
    expect(own.status).toBe(200);
    expect(own.body.data.status).toBe('DRAFT');
    expect(own.body.data.coordinatorResponse).toBe('Please revise.');

    const coordinator = await request(app).get(`/api/graduation/${plan._id}`).set(auth(coordinatorToken));
    expect(coordinator.status).toBe(404);

    const listed = await request(app).get('/api/graduation/submitted').set(auth(coordinatorToken)).query({ limit: 100 });
    expect(listed.body.data.items.map((p) => String(p._id))).not.toContain(String(plan._id));

    const other = await request(app).get(`/api/graduation/${plan._id}`).set(auth(otherAdvisor.token));
    expect(other.status).toBe(404);
  });

  test('a returned draft can be corrected: the Advisor can still edit it', async () => {
    const plan = await makePlan(advisor, stu.E, 'SUBMITTED');
    await decide(plan._id, { decision: 'REJECTED', note: 'Please revise.' });
    const res = await request(app).put(`/api/graduation/${plan._id}`).set(auth(advisor.token)).send({});
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DRAFT');
  });

  test('a note is required, including a blank one', async () => {
    const plan = await makePlan(advisor, stu.F, 'SUBMITTED');
    for (const body of [{ decision: 'ACCEPTED' }, { decision: 'REJECTED', note: '' }, { decision: 'REJECTED', note: '   ' }]) {
      const res = await decide(plan._id, body);
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/note/i);
    }
    expect((await reload(plan._id)).status).toBe('SUBMITTED');
  });

  test('a note over 1000 characters is refused, exactly 1000 is fine', async () => {
    const plan = await makePlan(advisor, stu.F, 'SUBMITTED');
    const tooLong = await decide(plan._id, { decision: 'ACCEPTED', note: 'x'.repeat(1001) });
    expect(tooLong.status).toBe(400);
    const ok = await decide(plan._id, { decision: 'ACCEPTED', note: 'x'.repeat(1000) });
    expect(ok.status).toBe(200);
  });

  test('a missing or unknown decision is refused', async () => {
    const plan = await makePlan(advisor, stu.G, 'SUBMITTED');
    for (const body of [{ note: 'ok' }, { decision: 'MAYBE', note: 'ok' }, { decision: 'PENDING', note: 'ok' }, { decision: 'SUBMITTED', note: 'ok' }]) {
      expect((await decide(plan._id, body)).status).toBe(400);
    }
    expect((await reload(plan._id)).status).toBe('SUBMITTED');
  });

  test('TC-453: only a SUBMITTED plan can be decided, and only once', async () => {
    const plan = await makePlan(advisor, stu.A, 'SUBMITTED');
    expect((await decide(plan._id, { decision: 'ACCEPTED', note: 'First.' })).status).toBe(200);

    const again = await decide(plan._id, { decision: 'REJECTED', note: 'Second.' });
    expect(again.status).toBe(409);
    const saved = await reload(plan._id);
    expect(saved.status).toBe('ACCEPTED');
    expect(saved.decisionHistory).toHaveLength(1);

    const legacy = await makePlan(advisor, stu.B, 'REJECTED');
    expect((await decide(legacy._id, { decision: 'ACCEPTED', note: 'Too late.' })).status).toBe(409);
  });

  test('a private draft cannot be decided and is reported as missing', async () => {
    const draft = await makePlan(advisor, stu.C, 'DRAFT');
    const res = await decide(draft._id, { decision: 'ACCEPTED', note: 'Sneaky.' });
    expect(res.status).toBe(404);
    expect((await reload(draft._id)).status).toBe('DRAFT');
  });

  test('an unknown or malformed plan id is a 404', async () => {
    expect((await decide(new mongoose.Types.ObjectId(), { decision: 'ACCEPTED', note: 'x' })).status).toBe(404);
    expect((await decide('not-an-id', { decision: 'ACCEPTED', note: 'x' })).status).toBe(404);
  });

  test('TC-452: only a Coordinator may decide: advisor, student, administrator and anonymous callers are refused', async () => {
    const plan = await makePlan(advisor, stu.D, 'SUBMITTED');
    const body = { decision: 'ACCEPTED', note: 'x' };
    expect((await decide(plan._id, body, advisor.token)).status).toBe(403);
    expect((await decide(plan._id, body, stu.D.token)).status).toBe(403);
    expect((await decide(plan._id, body, adminToken)).status).toBe(403);
    expect((await request(app).put(`/api/graduation/${plan._id}/decision`).send(body)).status).toBe(401);
    expect((await reload(plan._id)).status).toBe('SUBMITTED');
  });

  test('the student is notified of the decision', async () => {
    const who = stu.E;
    const plan = await makePlan(advisor, who, 'SUBMITTED');
    await decide(plan._id, { decision: 'ACCEPTED', note: 'Approved.' });
    const notes = await Notification.find({ userId: who.user._id, type: 'GRADUATION_PLAN' }).lean();
    expect(notes.some((n) => /accepted/i.test(n.title))).toBe(true);
  });

  test('a corrected plan can be sent for review again, with the old note cleared and the history kept', async () => {
    const plan = await makePlan(advisor, stu.F, 'SUBMITTED');
    await decide(plan._id, { decision: 'REJECTED', note: 'Please revise.' });
    // simulate the resubmission the Advisor makes through POST /:id/submit once the plan passes validation
    await GraduationPlan.updateOne({ _id: plan._id }, { $set: { status: 'SUBMITTED', submittedAt: new Date() }, $unset: { coordinatorResponse: 1 } });
    const res = await decide(plan._id, { decision: 'ACCEPTED', note: 'Now complete.' });
    expect(res.status).toBe(200);
    const saved = await reload(plan._id);
    expect(saved.decisionHistory.map((h) => h.decision)).toEqual(['REJECTED', 'ACCEPTED']);
    expect(saved.coordinatorResponse).toBe('Now complete.');
  });
});

// ───────────────────────────── Req 114 ─────────────────────────────
describe('Req 114 - an advising student sees their accepted graduation plan', () => {
  let who;
  beforeAll(async () => {
    who = await makeStudent('H');
  });

  test('TC-201: there is no plan to show until one is accepted, whatever else exists', async () => {
    const empty = await request(app).get('/api/graduation/my-plan').set(auth(who.token));
    expect(empty.status).toBe(200);
    expect(empty.body.data).toBeNull();

    await makePlan(advisor, who, 'DRAFT');
    const draft = await request(app).get('/api/graduation/my-plan').set(auth(who.token));
    expect(draft.body.data).toBeNull();

    const submitted = await makePlan(advisor, who, 'SUBMITTED');
    const waiting = await request(app).get('/api/graduation/my-plan').set(auth(who.token));
    expect(waiting.body.data).toBeNull();

    // and the plan itself is not reachable by id either
    const byId = await request(app).get(`/api/graduation/${submitted._id}`).set(auth(who.token));
    expect(byId.status).toBe(404);
  });

  test('TC-201: after the Coordinator accepts, the student sees the plan with its courses and the response note', async () => {
    const plan = await GraduationPlan.findOne({ student: who.student._id, status: 'SUBMITTED' });
    await decide(plan._id, { decision: 'ACCEPTED', note: 'You can finish within one year.' });

    const res = await request(app).get('/api/graduation/my-plan').set(auth(who.token));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ACCEPTED');
    expect(res.body.data.coordinatorResponse).toBe('You can finish within one year.');
    expect(res.body.data.plannedTerms[0].termName).toBe('Winter 2026');
    expect(res.body.data.plannedTerms[0].courses[0].course.courseCode).toBe(course.courseCode);
    expect(res.body.data.advisor.user.fullName).toContain('Req113');
    expect(res.body.data.decisionHistory).toBeUndefined();

    const byId = await request(app).get(`/api/graduation/${plan._id}`).set(auth(who.token));
    expect(byId.status).toBe(200);
  });

  test('TC-324: a student never sees another student\'s accepted plan', async () => {
    const mine = await GraduationPlan.findOne({ student: who.student._id, status: 'ACCEPTED' });
    const intruder = stu.A;
    const res = await request(app).get(`/api/graduation/${mine._id}`).set(auth(intruder.token));
    expect(res.status).toBe(403);

    const own = await request(app).get('/api/graduation/my-plan').set(auth(intruder.token));
    expect(String(own.body.data?.student?._id || own.body.data?.student || '')).not.toBe(String(who.student._id));
  });

  test('TC-323: a rejected plan goes back to the Advisor and the student still sees nothing', async () => {
    const other = await makeStudent('I');
    const plan = await makePlan(advisor, other, 'SUBMITTED');
    await decide(plan._id, { decision: 'REJECTED', note: 'Please revise.' });
    const res = await request(app).get('/api/graduation/my-plan').set(auth(other.token));
    expect(res.body.data).toBeNull();
    expect((await request(app).get(`/api/graduation/${plan._id}`).set(auth(other.token))).status).toBe(404);
  });

  test('only students can use the endpoint, and it needs a login', async () => {
    expect((await request(app).get('/api/graduation/my-plan').set(auth(advisor.token))).status).toBe(403);
    expect((await request(app).get('/api/graduation/my-plan').set(auth(coordinatorToken))).status).toBe(403);
    expect((await request(app).get('/api/graduation/my-plan')).status).toBe(401);
  });

  test('a token for a user with no student profile gets a clear refusal', async () => {
    const res = await request(app).get('/api/graduation/my-plan').set(auth(sign((await makeUser(`Req113 NoProfile ${STAMP}`, `req113.noprofile.${STAMP}.${Math.random().toString(36).slice(2)}@guc.edu.eg`, 'STUDENT'))._id, 'STUDENT')));
    expect(res.status).toBe(403);
  });
});

// ───────────────────────────── Req 115 ─────────────────────────────
describe('Req 115 - an advising student sees their exit-exam requests', () => {
  let who;
  let bystander;
  beforeAll(async () => {
    who = await makeStudent('J');
    bystander = await makeStudent('K');
  });

  test('a student with no requests gets an empty list', async () => {
    const res = await request(app).get('/api/exit-exams/mine').set(auth(bystander.token));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  test('TC-202: each request shows its status and Coordinator response, newest first', async () => {
    await makeExitExam(who, 'PENDING', undefined, '2026-10-01T10:00:00Z');
    await makeExitExam(who, 'APPROVED', 'Approved. Book the exam with your advisor.', '2026-10-10T10:00:00Z');
    await makeExitExam(who, 'REJECTED', 'The course is offered next term.', '2026-10-20T10:00:00Z');

    const res = await request(app).get('/api/exit-exams/mine').set(auth(who.token));
    expect(res.status).toBe(200);
    expect(res.body.data.map((r) => r.status)).toEqual(['REJECTED', 'APPROVED', 'PENDING']);
    expect(res.body.data[0].coordinatorResponse).toBe('The course is offered next term.');
    expect(res.body.data[1].coordinatorResponse).toBe('Approved. Book the exam with your advisor.');
    expect(res.body.data[2].coordinatorResponse).toBeUndefined();
    expect(res.body.data[0].course.courseCode).toBe(course.courseCode);
    expect(res.body.data[0].advisor.user.fullName).toContain('Req113');
    expect(res.body.data[0].reason).toBeTruthy();
  });

  test('TC-325: a student only ever sees requests submitted for them', async () => {
    const res = await request(app).get('/api/exit-exams/mine').set(auth(who.token));
    const others = await request(app).get('/api/exit-exams/mine').set(auth(bystander.token));
    expect(res.body.data).toHaveLength(3);
    expect(others.body.data).toHaveLength(0);
  });

  test('a Coordinator decision shows up for the student', async () => {
    const pending = await makeExitExam(bystander, 'PENDING');
    const before = await request(app).get('/api/exit-exams/mine').set(auth(bystander.token));
    expect(before.body.data[0].status).toBe('PENDING');

    const decision = await request(app)
      .put(`/api/exit-exams/${pending._id}/decision`)
      .set(auth(coordinatorToken))
      .send({ status: 'APPROVED', coordinatorResponse: 'Approved for the exit exam.' });
    expect(decision.status).toBe(200);

    const after = await request(app).get('/api/exit-exams/mine').set(auth(bystander.token));
    expect(after.body.data[0].status).toBe('APPROVED');
    expect(after.body.data[0].coordinatorResponse).toBe('Approved for the exit exam.');
  });

  test('only students can use the endpoint, and it needs a login', async () => {
    expect((await request(app).get('/api/exit-exams/mine').set(auth(advisor.token))).status).toBe(403);
    expect((await request(app).get('/api/exit-exams/mine').set(auth(coordinatorToken))).status).toBe(403);
    expect((await request(app).get('/api/exit-exams/mine')).status).toBe(401);
  });

  test('a token for a user with no student profile gets a clear refusal', async () => {
    const res = await request(app).get('/api/exit-exams/mine').set(auth(sign((await makeUser(`Req113 NoProfile ${STAMP}`, `req113.noprofile.${STAMP}.${Math.random().toString(36).slice(2)}@guc.edu.eg`, 'STUDENT'))._id, 'STUDENT')));
    expect(res.status).toBe(403);
  });
});
