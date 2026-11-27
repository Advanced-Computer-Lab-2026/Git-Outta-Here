/**
 * Requirements 110, 111, 112: view, filter and search submitted graduation plans. Integration tests over the real routes.
 *
 *   cd server && npx jest tests/graduationPlans_req110_112.test.js --forceExit
 *
 * Needs the MongoDB connection from .env. The suite creates its OWN throwaway advisors, students and plans
 * (names start with "Req110") and deletes them afterwards, so seeded data is never changed.
 *
 *   110  view submitted plans and their statuses; an Advisor sees plans they submitted, a Coordinator all submitted
 *        plans, and private drafts stay visible only to the Advisor who created them
 *   111  a Coordinator filters submitted plans by status, Advisor and submission date (drafts excluded)
 *   112  a Coordinator searches submitted plans by student ID or Advisor name or GUC email
 */
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const config = require('../../server/config/env');
const app = require('../../server/server');

const User = require('../../server/models/User');
const Student = require('../../server/models/Student');
const Advisor = require('../../server/models/Advisor');
const GraduationPlan = require('../../server/models/GraduationPlan');

jest.setTimeout(180000);
// Atlas occasionally drops a connection on some networks; each test builds on shared fixtures that are read-only
jest.retryTimes(2);

const STAMP = Date.now();
const S6 = String(STAMP).slice(-6);

const sign = (id, role) => jwt.sign({ id: String(id), role }, config.JWT_SECRET);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

const created = { users: [], students: [], advisors: [], plans: [] };
let adv1; // Alpha advisor
let adv2; // Beta advisor
let stu = {}; // students A-D
let plan = {}; // plans by name
let coordinatorToken;
let adv1Token;
let adv2Token;
let adminToken;
let noPlansAdvisorToken;
let noPlansAdvisor;

async function makeUser(fullName, email, role) {
  const user = await User.create({ fullName, email, password: 'not-a-real-password-hash', role });
  created.users.push(user._id);
  return user;
}

async function makeAdvisor(label) {
  const user = await makeUser(`Req110 ${label} ${STAMP}`, `req110.${label.toLowerCase()}.${STAMP}@guc.edu.eg`, 'ADVISOR');
  const advisor = await Advisor.create({ user: user._id });
  created.advisors.push(advisor._id);
  return { user, advisor, token: sign(user._id, 'ADVISOR') };
}

// Each student is assigned to one advisor: an Advisor sees and writes plans only for their assigned students.
async function makeStudent(letter, fullName, advisor) {
  const user = await makeUser(fullName, `req110.student.${letter.toLowerCase()}.${STAMP}@student.guc.edu.eg`, 'STUDENT');
  const student = await Student.create({
    user: user._id,
    studentId: `97-${letter}${S6}`,
    studentType: 'ADVISING',
    faculty: 'MET',
    major: 'CS',
    currentSemester: 9,
    advisor: advisor.advisor._id
  });
  created.students.push(student._id);
  return { user, student, studentId: student.studentId, token: sign(user._id, 'STUDENT') };
}

async function makePlan(name, { advisor, student, status, submittedAt, credits = 12, terms = 1, response }) {
  const plannedTerms = Array.from({ length: terms }, (_, i) => ({
    termName: ['Winter 2026', 'Spring 2027', 'Summer 2027'][i],
    termSeason: ['WINTER', 'SPRING', 'SUMMER'][i],
    academicYear: '2026-2027',
    courses: [],
    totalCredits: 0
  }));
  const doc = await GraduationPlan.create({
    student: student.student._id,
    advisor: advisor.advisor._id,
    status,
    plannedTerms,
    totalRemainingCredits: credits,
    ...(submittedAt ? { submittedAt: new Date(submittedAt) } : {}),
    ...(response ? { coordinatorResponse: response } : {})
  });
  created.plans.push(doc._id);
  plan[name] = doc;
  return doc;
}

const list = (token, query = {}, path = '/api/graduation/submitted') => request(app).get(path).set(auth(token)).query(query);
const ids = (res) => (res.body.data.items || res.body.data).map((p) => String(p._id)).sort();
const idsOf = (...names) => names.map((n) => String(plan[n]._id)).sort();
// the coordinator sees real plans too: keep only the ones this suite created
const oursOnly = (res) => ids(res).filter((id) => created.plans.some((p) => String(p) === id));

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

  adv1 = await makeAdvisor('Alpha');
  adv2 = await makeAdvisor('Beta');
  noPlansAdvisor = await makeAdvisor('Gamma');
  // Alpha advises A, B and E; Beta advises C, D, F and G.
  stu.A = await makeStudent('A', `Req110 Student A ${STAMP}`, adv1);
  stu.B = await makeStudent('B', `Req110 Student B ${STAMP}`, adv1);
  stu.E = await makeStudent('E', `Req110 Student E ${STAMP}`, adv1);
  stu.C = await makeStudent('C', `Req110 Student C ${STAMP}`, adv2);
  stu.D = await makeStudent('D', `Req110 Student D ${STAMP}`, adv2);
  stu.F = await makeStudent('F', `Req110 Student F ${STAMP}`, adv2);
  stu.G = await makeStudent('G', `Req110 Student G ${STAMP}`, adv2);

  adv1Token = adv1.token;
  adv2Token = adv2.token;
  noPlansAdvisorToken = noPlansAdvisor.token;
  coordinatorToken = sign((await makeUser(`Req110 Coord ${STAMP}`, `req110.coord.${STAMP}@guc.edu.eg`, 'COORDINATOR'))._id, 'COORDINATOR');
  adminToken = sign((await makeUser(`Req110 Admin ${STAMP}`, `req110.admin.${STAMP}@guc.edu.eg`, 'ADMINISTRATOR'))._id, 'ADMINISTRATOR');

  // Alpha: P1 submitted (Oct 5), P2 accepted (Oct 20), P5 private draft
  await makePlan('P1', { advisor: adv1, student: stu.A, status: 'SUBMITTED', submittedAt: '2026-10-05T10:00:00Z', credits: 24, terms: 3 });
  await makePlan('P2', { advisor: adv1, student: stu.B, status: 'ACCEPTED', submittedAt: '2026-10-20T10:00:00Z', response: 'Approved for graduation.' });
  await makePlan('P5', { advisor: adv1, student: stu.E, status: 'DRAFT' });
  // Beta: P3 rejected (Nov 2), P4 submitted (Nov 10), P7 rejected with no submission date, P6 private draft
  await makePlan('P3', { advisor: adv2, student: stu.C, status: 'REJECTED', submittedAt: '2026-11-02T10:00:00Z', response: 'Please re-allocate the missing prerequisite.' });
  await makePlan('P4', { advisor: adv2, student: stu.D, status: 'SUBMITTED', submittedAt: '2026-11-10T10:00:00Z' });
  await makePlan('P7', { advisor: adv2, student: stu.F, status: 'REJECTED' });
  await makePlan('P6', { advisor: adv2, student: stu.G, status: 'DRAFT' });
}, 180000);

afterAll(async () => {
  try {
    await GraduationPlan.deleteMany({ _id: { $in: created.plans } });
    await Student.deleteMany({ _id: { $in: created.students } });
    await Advisor.deleteMany({ _id: { $in: created.advisors } });
    await User.deleteMany({ _id: { $in: created.users } });
  } finally {
    await mongoose.connection.close();
  }
}, 180000);

// ===========================================================================
// Req. 110: view submitted graduation plans and their statuses
// ===========================================================================
describe('Req. 110: view submitted graduation plans and their statuses', () => {
  test('TC-195: an Advisor sees the plans they submitted, with their statuses', async () => {
    const res = await list(adv1Token);
    expect(res.status).toBe(200);
    expect(ids(res)).toEqual(idsOf('P1', 'P2'));
    const byId = Object.fromEntries(res.body.data.items.map((p) => [p._id, p.status]));
    expect(byId[String(plan.P1._id)]).toBe('SUBMITTED');
    expect(byId[String(plan.P2._id)]).toBe('ACCEPTED');
  });

  test('an Advisor never sees another Advisor\'s plans', async () => {
    const res = await list(adv1Token);
    [plan.P3, plan.P4, plan.P6, plan.P7].forEach((p) => expect(ids(res)).not.toContain(String(p._id)));

    const beta = await list(adv2Token);
    expect(ids(beta)).toEqual(idsOf('P3', 'P4', 'P7'));
  });

  test('an Advisor with no plans sees an empty list', async () => {
    const res = await list(noPlansAdvisorToken);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
    expect(res.body.data.total).toBe(0);
  });

  test('TC-196: a Coordinator sees every submitted plan from every Advisor, whatever its status', async () => {
    const res = await list(coordinatorToken, { limit: 100 });
    expect(res.status).toBe(200);
    expect(oursOnly(res)).toEqual(idsOf('P1', 'P2', 'P3', 'P4', 'P7'));
    const statuses = new Set(res.body.data.items.map((p) => p.status));
    expect([...statuses].every((s) => ['SUBMITTED', 'ACCEPTED', 'REJECTED'].includes(s))).toBe(true);
  });

  test('TC-319: private drafts are never shown to a Coordinator, in any endpoint', async () => {
    const submitted = await list(coordinatorToken, { limit: 100 });
    const all = await list(coordinatorToken, {}, '/api/graduation');
    [submitted, all].forEach((res) => {
      expect(res.status).toBe(200);
      expect(ids(res)).not.toContain(String(plan.P5._id));
      expect(ids(res)).not.toContain(String(plan.P6._id));
      expect((res.body.data.items || res.body.data).some((p) => p.status === 'DRAFT')).toBe(false);
    });
  });

  test('an Advisor sees their own private drafts in their full list, and nobody else\'s', async () => {
    const mine = await list(adv1Token, {}, '/api/graduation');
    expect(ids(mine)).toEqual(idsOf('P1', 'P2', 'P5'));
    expect(ids(mine)).not.toContain(String(plan.P6._id)); // Beta's draft for Alpha's student stays private

    const submittedOnly = await list(adv1Token);
    expect(ids(submittedOnly)).not.toContain(String(plan.P5._id)); // the submitted view has no drafts
  });

  test('each plan shows the student, the Advisor, the submission date, the credits and the terms', async () => {
    const res = await list(adv1Token);
    const p1 = res.body.data.items.find((p) => String(p._id) === String(plan.P1._id));
    expect(p1.student.studentId).toBe(stu.A.studentId);
    expect(p1.student.user.fullName).toBe(`Req110 Student A ${STAMP}`);
    expect(p1.student.major).toBe('CS');
    expect(p1.advisor.user.fullName).toBe(`Req110 Alpha ${STAMP}`);
    expect(p1.advisor.user.email).toBe(`req110.alpha.${STAMP}@guc.edu.eg`);
    expect(new Date(p1.submittedAt).toISOString()).toBe('2026-10-05T10:00:00.000Z');
    expect(p1.totalRemainingCredits).toBe(24);
    expect(p1.plannedTerms).toHaveLength(3);
  });

  test('a plan the Coordinator already decided shows the Coordinator\'s response', async () => {
    const res = await list(coordinatorToken, { q: stu.C.studentId });
    const rejected = res.body.data.items.find((p) => String(p._id) === String(plan.P3._id));
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.coordinatorResponse).toMatch(/missing prerequisite/);
  });

  test('the newest submission comes first, and a plan with no submission date is placed by its last update', async () => {
    const res = await list(adv2Token);
    expect(res.body.data.items.map((p) => String(p._id))).toEqual([
      String(plan.P7._id), // no submittedAt: ordered by when it was last updated (just now)
      String(plan.P4._id), // Nov 10
      String(plan.P3._id)  // Nov 2
    ]);
    expect(res.body.data.items[0].submittedOn).toBeTruthy();
  });

  test('status totals count each status', async () => {
    const res = await list(adv2Token);
    expect(res.body.data.counts).toMatchObject({ ALL: 3, SUBMITTED: 1, ACCEPTED: 0, REJECTED: 2, DRAFT: 0 });
  });

  test('the full list is paged', async () => {
    const first = await list(adv2Token, { limit: 2, page: 1 });
    expect(first.body.data.items).toHaveLength(2);
    expect(first.body.data).toMatchObject({ total: 3, page: 1, limit: 2, totalPages: 2 });
    const second = await list(adv2Token, { limit: 2, page: 2 });
    expect(second.body.data.items).toHaveLength(1);
    expect(ids(first).concat(ids(second)).sort()).toEqual(idsOf('P3', 'P4', 'P7'));
    expect((await list(adv2Token, { limit: 2, page: 9 })).body.data.items).toEqual([]);
  });

  test('only Advisors and Coordinators may list plans', async () => {
    expect((await list(adminToken)).status).toBe(403);
    expect((await list(adminToken, {}, '/api/graduation')).status).toBe(403);
    expect((await list(stu.A.token)).status).toBe(403);
    expect((await request(app).get('/api/graduation/submitted')).status).toBe(401);
    expect((await request(app).get('/api/graduation')).status).toBe(401);
  });

  describe('opening one plan', () => {
    const open = (id, token) => request(app).get(`/api/graduation/${id}`).set(auth(token));

    test('a Coordinator can open a submitted plan, with its courses', async () => {
      const res = await open(plan.P1._id, coordinatorToken);
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('SUBMITTED');
      expect(res.body.data.plannedTerms).toHaveLength(3);
    });

    test('a Coordinator cannot open a private draft; it looks like it does not exist', async () => {
      expect((await open(plan.P5._id, coordinatorToken)).status).toBe(404);
    });

    test('an Advisor can open their own plans, drafts included', async () => {
      expect((await open(plan.P1._id, adv1Token)).status).toBe(200);
      expect((await open(plan.P5._id, adv1Token)).status).toBe(200);
    });

    test('an Advisor cannot open another Advisor\'s plan (403) or draft (404)', async () => {
      expect((await open(plan.P1._id, adv2Token)).status).toBe(403);
      expect((await open(plan.P5._id, adv2Token)).status).toBe(404);
    });

    test('a student sees only their own plan, and only once it is accepted', async () => {
      expect((await open(plan.P2._id, stu.B.token)).status).toBe(200); // B's accepted plan
      expect((await open(plan.P1._id, stu.A.token)).status).toBe(404); // A's plan is only submitted
      expect((await open(plan.P2._id, stu.A.token)).status).toBe(403); // someone else's accepted plan
    });

    test('an unknown or malformed id returns 404, and a login is required', async () => {
      expect((await open(new mongoose.Types.ObjectId(), coordinatorToken)).status).toBe(404);
      expect((await open('not-an-id', coordinatorToken)).status).toBe(404);
      expect((await request(app).get(`/api/graduation/${plan.P1._id}`)).status).toBe(401);
    });
  });
});

// ===========================================================================
// Req. 111: filter submitted graduation plans by status, Advisor and submission date
// ===========================================================================
describe('Req. 111: filter submitted graduation plans', () => {
  const coord = (query) => list(coordinatorToken, { limit: 100, ...query });

  test('TC-197, TC-320: by status', async () => {
    expect(oursOnly(await coord({ status: 'SUBMITTED' }))).toEqual(idsOf('P1', 'P4'));
    expect(oursOnly(await coord({ status: 'ACCEPTED' }))).toEqual(idsOf('P2'));
    expect(oursOnly(await coord({ status: 'REJECTED' }))).toEqual(idsOf('P3', 'P7'));
  });

  test('by several statuses at once, in any letter case', async () => {
    expect(oursOnly(await coord({ status: 'submitted,rejected' }))).toEqual(idsOf('P1', 'P3', 'P4', 'P7'));
  });

  test('every plan returned has one of the chosen statuses', async () => {
    const res = await coord({ status: 'ACCEPTED' });
    expect(res.body.data.items.every((p) => p.status === 'ACCEPTED')).toBe(true);
  });

  test('by Advisor', async () => {
    expect(oursOnly(await coord({ advisorId: String(adv1.advisor._id) }))).toEqual(idsOf('P1', 'P2'));
    expect(oursOnly(await coord({ advisorId: String(adv2.advisor._id) }))).toEqual(idsOf('P3', 'P4', 'P7'));
    expect(ids(await coord({ advisorId: String(noPlansAdvisor.advisor._id) }))).toEqual([]);
  });

  test('TC-197: by submission date, inclusive at both ends', async () => {
    const mine = { advisorId: String(adv1.advisor._id) };
    expect(oursOnly(await coord({ ...mine, from: '2026-10-05', to: '2026-10-05' }))).toEqual(idsOf('P1')); // the same day
    expect(oursOnly(await coord({ ...mine, from: '2026-10-06' }))).toEqual(idsOf('P2'));
    expect(oursOnly(await coord({ ...mine, to: '2026-10-19' }))).toEqual(idsOf('P1'));
    expect(oursOnly(await coord({ ...mine, from: '2026-10-01', to: '2026-10-31' }))).toEqual(idsOf('P1', 'P2'));
    expect(ids(await coord({ ...mine, from: '2026-11-01' }))).toEqual([]);
  });

  test('a plan with no submission date is matched on the day it was last updated', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const betaOnly = { advisorId: String(adv2.advisor._id) };
    expect(oursOnly(await coord({ ...betaOnly, from: today }))).toEqual(idsOf('P7'));
    expect(oursOnly(await coord({ ...betaOnly, to: '2026-11-05' }))).toEqual(idsOf('P3'));
  });

  test('filters combine: status, Advisor and date together', async () => {
    expect(oursOnly(await coord({ status: 'REJECTED', advisorId: String(adv2.advisor._id), to: '2026-11-05' }))).toEqual(idsOf('P3'));
    expect(ids(await coord({ status: 'ACCEPTED', advisorId: String(adv2.advisor._id) }))).toEqual([]);
    expect(oursOnly(await coord({ status: 'SUBMITTED', from: '2026-11-01', advisorId: String(adv2.advisor._id) }))).toEqual(idsOf('P4'));
  });

  test('drafts are excluded even when asked for directly', async () => {
    const res = await coord({ status: 'DRAFT' });
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
    expect(res.body.data.total).toBe(0);

    const withAdvisor = await coord({ status: 'DRAFT', advisorId: String(adv1.advisor._id) });
    expect(withAdvisor.body.data.items).toEqual([]);

    const mixed = await coord({ status: 'DRAFT,ACCEPTED', advisorId: String(adv1.advisor._id) });
    expect(ids(mixed)).toEqual(idsOf('P2'));
  });

  test('the status tabs keep their numbers while a status filter is applied', async () => {
    const res = await coord({ advisorId: String(adv1.advisor._id), status: 'SUBMITTED' });
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.counts).toMatchObject({ ALL: 2, SUBMITTED: 1, ACCEPTED: 1, REJECTED: 0, DRAFT: 0 });
  });

  test('the counts follow the Advisor, date and search filters', async () => {
    const res = await coord({ advisorId: String(adv2.advisor._id), to: '2026-11-05' });
    expect(res.body.data.counts).toMatchObject({ ALL: 1, REJECTED: 1, SUBMITTED: 0 });
    expect(res.body.data.total).toBe(1);
  });

  test('the Coordinator gets the list of Advisors to filter by, counting only submitted plans', async () => {
    const res = await coord({});
    const alpha = res.body.data.advisors.find((a) => String(a._id) === String(adv1.advisor._id));
    const beta = res.body.data.advisors.find((a) => String(a._id) === String(adv2.advisor._id));
    expect(alpha).toMatchObject({ name: `Req110 Alpha ${STAMP}`, email: `req110.alpha.${STAMP}@guc.edu.eg`, count: 2 }); // not the draft
    expect(beta).toMatchObject({ name: `Req110 Beta ${STAMP}`, count: 3 });
    expect(res.body.data.advisors.some((a) => String(a._id) === String(noPlansAdvisor.advisor._id))).toBe(false);
    const names = res.body.data.advisors.map((a) => a.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  test('an Advisor does not get an Advisor list', async () => {
    expect((await list(adv1Token)).body.data.advisors).toEqual([]);
  });

  test('an Advisor can filter their own plans by status and date', async () => {
    expect(ids(await list(adv1Token, { status: 'ACCEPTED' }))).toEqual(idsOf('P2'));
    expect(ids(await list(adv2Token, { status: 'REJECTED', to: '2026-11-05' }))).toEqual(idsOf('P3'));
  });

  test('an Advisor asking for another Advisor\'s plans still sees only their own', async () => {
    expect(ids(await list(adv1Token, { advisorId: String(adv2.advisor._id) }))).toEqual([]);
  });

  test('bad filters are refused with a clear message', async () => {
    const status = await coord({ status: 'DONE' });
    expect(status.status).toBe(400);
    expect(status.body.message).toMatch(/Unknown status "DONE"/);

    expect((await coord({ advisorId: 'abc' })).status).toBe(400);
    expect((await coord({ from: 'yesterday' })).status).toBe(400);
    expect((await coord({ to: '2026-02-31x' })).status).toBe(400);
    const reversed = await coord({ from: '2026-12-01', to: '2026-01-01' });
    expect(reversed.status).toBe(400);
    expect(reversed.body.message).toMatch(/must not be after/);
  });

  test('the same filters work on the full list endpoint', async () => {
    const res = await list(coordinatorToken, { status: 'SUBMITTED', advisorId: String(adv2.advisor._id) }, '/api/graduation');
    expect(res.status).toBe(200);
    expect(ids(res)).toEqual(idsOf('P4'));
    expect(Array.isArray(res.body.data)).toBe(true); // this endpoint still returns a plain list
  });
});

// ===========================================================================
// Req. 112: search by student ID or Advisor name or GUC email
// ===========================================================================
describe('Req. 112: search submitted graduation plans', () => {
  const search = (q, extra = {}) => list(coordinatorToken, { limit: 100, q, ...extra });

  test('TC-198: by the full student ID', async () => {
    expect(oursOnly(await search(stu.D.studentId))).toEqual(idsOf('P4'));
  });

  test('by part of a student ID, ignoring letter case', async () => {
    expect(oursOnly(await search(`97-b${S6}`.toLowerCase()))).toEqual(idsOf('P2'));
    expect(oursOnly(await search(`97-f${S6}`.toLowerCase()))).toEqual(idsOf('P7'));
    expect(oursOnly(await search(`97-B${S6.slice(0, 4)}`))).toEqual(idsOf('P2'));
  });

  test('TC-198: by the Advisor\'s full name', async () => {
    expect(oursOnly(await search(`Req110 Alpha ${STAMP}`))).toEqual(idsOf('P1', 'P2'));
  });

  test('by part of the Advisor\'s name, ignoring letter case', async () => {
    expect(oursOnly(await search(`beta ${STAMP}`))).toEqual(idsOf('P3', 'P4', 'P7'));
  });

  test('by the Advisor\'s full GUC email', async () => {
    expect(oursOnly(await search(`req110.alpha.${STAMP}@guc.edu.eg`))).toEqual(idsOf('P1', 'P2'));
  });

  test('by part of the Advisor\'s GUC email', async () => {
    expect(oursOnly(await search(`REQ110.BETA.${STAMP}`))).toEqual(idsOf('P3', 'P4', 'P7'));
    expect(oursOnly(await search(`@guc.edu.eg`)).length).toBeGreaterThanOrEqual(5);
  });

  test('extra spaces around the search text are ignored', async () => {
    expect(oursOnly(await search(`   ${stu.D.studentId}   `))).toEqual(idsOf('P4'));
  });

  test('a search that matches nothing returns an empty list, not an error', async () => {
    const res = await search('no-such-student-or-advisor-zzzz');
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
    expect(res.body.data.total).toBe(0);
  });

  test('a blank search returns everything', async () => {
    const blank = await search('   ');
    expect(oursOnly(blank)).toEqual(idsOf('P1', 'P2', 'P3', 'P4', 'P7'));
  });

  test('the search text is taken literally, so ".*" does not match everything', async () => {
    const res = await search('.*');
    expect(res.status).toBe(200);
    expect(oursOnly(res)).toEqual([]);
    expect((await search('(')).status).toBe(200);
    expect((await search('[a-')).status).toBe(200);
  });

  test('TC-321: a student\'s private draft is not found by searching for that student', async () => {
    // student C has Alpha\'s private draft (P5) and Beta\'s rejected plan (P3)
    expect(oursOnly(await search(stu.C.studentId))).toEqual(idsOf('P3'));
    // and student A has Beta\'s private draft (P6) next to Alpha\'s submitted plan (P1)
    expect(oursOnly(await search(stu.A.studentId))).toEqual(idsOf('P1'));
  });

  test('search is about student IDs and Advisors, not student names', async () => {
    expect(oursOnly(await search(`Req110 Student D ${STAMP}`))).toEqual([]);
  });

  test('search combines with the status, Advisor and date filters', async () => {
    expect(oursOnly(await search(`Alpha ${STAMP}`, { status: 'ACCEPTED' }))).toEqual(idsOf('P2'));
    expect(oursOnly(await search(`97-F${S6}`, { status: 'REJECTED' }))).toEqual(idsOf('P7'));
    expect(oursOnly(await search(`Beta ${STAMP}`, { from: '2026-11-05', advisorId: String(adv2.advisor._id), status: 'SUBMITTED' }))).toEqual(idsOf('P4'));
    expect(ids(await search(`Alpha ${STAMP}`, { advisorId: String(adv2.advisor._id) }))).toEqual([]); // contradicting filters match nothing
  });

  test('the status tabs follow the search', async () => {
    const res = await search(`Beta ${STAMP}`);
    expect(res.body.data.counts).toMatchObject({ ALL: 3, SUBMITTED: 1, ACCEPTED: 0, REJECTED: 2 });
  });

  test('an Advisor\'s search never reaches other Advisors\' plans', async () => {
    expect(ids(await list(adv1Token, { q: `Beta ${STAMP}` }))).toEqual([]);
    expect(ids(await list(adv1Token, { q: stu.D.studentId }))).toEqual([]); // student D only has a Beta plan
    expect(ids(await list(adv1Token, { q: stu.A.studentId }))).toEqual(idsOf('P1'));
  });

  test('an Advisor searching their own full list also finds their private drafts', async () => {
    expect(ids(await list(adv1Token, { q: stu.E.studentId }, '/api/graduation'))).toEqual(idsOf('P5'));
    expect(ids(await list(adv1Token, { q: stu.E.studentId }))).toEqual([]); // not in the submitted view
  });

  test('the same search works on the full list endpoint', async () => {
    const res = await list(coordinatorToken, { q: `Alpha ${STAMP}` }, '/api/graduation');
    expect(ids(res)).toEqual(idsOf('P1', 'P2'));
  });
});
