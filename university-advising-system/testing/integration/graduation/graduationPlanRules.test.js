// Requirements 103-109: graduation plan validation, privacy and exit-exam rules
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor, SERVER } = require('../../helpers');
const { course: factoryCourse, passElectives } = require('../../helpers/factories');

let mina; let mariam; let coordinator; let dinaToken; let student; let keep; let remaining;
const STUDENT = '58-10010'; // Dina: semester 9, DMET; assigned to Mina below, who writes her plans in these tests
beforeAll(async () => {
  await connect();
  mina = await tokenFor(A.advisorMina.email);
  mariam = await tokenFor(A.advisorMariam.email);
  coordinator = await tokenFor(A.coordinator.email);
  dinaToken = await tokenFor('dina.hatem@student.guc.edu.eg');
  student = await model('Student').findOne({ studentId: STUDENT });
  // Dina has a seeded plan and exit-exam requests; these tests create their own.
  await model('GraduationPlan').deleteMany({});
  await model('ExitExamRequest').deleteMany({});
  // An Advisor writes plans and exit-exam requests only for students assigned to them.
  const minaAdvisor = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
  await model('Student').updateOne({ _id: student._id }, { advisor: minaAdvisor._id });

  // Leave exactly three remaining core courses: complete every other core course of the major.
  const records = await model('AcademicRecord').find({ student: student._id }).populate('course');
  const passed = new Set(records.filter((r) => r.status === 'COMPLETED').map((r) => String(r.course._id)));
  const core = await model('Course').find({ status: 'ACTIVE', courseType: 'core', major: { $in: [student.major, 'BOTH'] } });
  const open = core.filter((c) => !passed.has(String(c._id)));
  const winter = open.filter((c) => (c.offeringSeason || []).includes('Winter') && (c.prerequisites || []).every((p) => core.some((x) => x.courseCode === p && passed.has(String(x._id)))));
  keep = winter.slice(0, 3);
  for (const c of open.filter((c) => !keep.some((k) => String(k._id) === String(c._id)))) {
    await model('AcademicRecord').create({ student: student._id, course: c._id, courseCode: c.courseCode, grade: 'B', status: 'COMPLETED', semester: 1, academicYear: '2024-2025', termSeason: 'WINTER' });
  }
  remaining = keep;
  await passElectives(STUDENT);

  // Req. 108: the student has exactly one failed course, the first remaining one (the only exit-exam candidate).
  await model('AcademicRecord').create({ student: student._id, course: keep[0]._id, courseCode: keep[0].courseCode, grade: 'F', status: 'FAILED', semester: 8, academicYear: '2025-2026', termSeason: 'SPRING' });
});
afterAll(disconnect);

// A course made for one test: in the student's major, and neither core (which submitting would require) nor elective
// (which would add a fifth to the four already passed).
const planCourse = (over) => factoryCourse({ major: student.major, courseType: 'huma', ...over });
const term = (courses, over = {}) => ({ termName: 'Winter 2026', termSeason: 'WINTER', academicYear: '2025-2026', courses: courses.map((c) => ({ courseId: String(c._id), isExitExam: Boolean(c.exit) })), ...over });
// Req. 75, 103: a course goes only into a term that has a published offering of it. Tests that are not about
// offerings publish one for every course they place, in every term that exists.
const offerIn = async (courseId, termName, publicationStatus = 'published') => {
  const academicTerm = await model('AcademicTerm').findOne({ name: termName });
  if (!academicTerm) return;
  await model('CourseOffering').updateOne(
    { course: courseId, term: academicTerm._id },
    { $set: { publicationStatus }, $setOnInsert: { instructors: ['Test Instructor'], eligibleGroups: [{ major: 'DMET', semester: 9 }] } },
    { upsert: true }
  );
};
const publish = (plannedTerms) => Promise.all(plannedTerms.flatMap((t) => t.courses.map((c) => offerIn(c.courseId, t.termName))));
const post = (token, plannedTerms) => api.post('/api/graduation', token, { studentId: String(student._id), plannedTerms });
const create = async (token, plannedTerms) => { await publish(plannedTerms); return post(token, plannedTerms); };
const submit = (token, id) => api.post(`/api/graduation/${id}/submit`, token);
const reset = () => model('GraduationPlan').deleteMany({});

describe('Req 103 / 106: create and validate a plan', () => {
  test('TC-181, TC-444: a plan that assigns every remaining course to a valid term is saved as a private draft and can be submitted', async () => {
    expect(remaining.length).toBe(3);
    const res = await create(mina, [term(remaining)]);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('DRAFT');
    const sent = await submit(mina, res.body.data._id);
    expect(sent.status).toBe(200);
    expect(sent.body.data.status).toBe('SUBMITTED');
    await reset();
  });

  test('TC-182, TC-316: submitting a plan with an unassigned remaining course is blocked (a private draft can still be saved)', async () => {
    const res = await create(mina, [term(remaining.slice(0, 2))]);
    expect(res.status).toBe(201);
    const sent = await submit(mina, res.body.data._id);
    expect(sent.status).toBe(400);
    expect(sent.body.message).toMatch(/remaining/i);
    expect((await model('GraduationPlan').findById(res.body.data._id)).status).toBe('DRAFT');
    await reset();
  });

  test('Req 107: a core course the student is taking now does not have to be placed before submitting', async () => {
    const Schedule = model('ProcessedSchedule');
    const saved = await Schedule.find({ student: student._id }).lean();
    await Schedule.deleteMany({ student: student._id });
    try {
      // The third remaining core course is in the student's current schedule, so the plan leaves it out.
      await Schedule.create({ student: student._id, term: 'Winter 2026', slots: [{ courseCode: remaining[2].courseCode, componentType: 'lecture' }] });
      const res = await create(mina, [term(remaining.slice(0, 2))]);
      expect(res.status).toBe(201);
      const sent = await submit(mina, res.body.data._id);
      expect(sent.status).toBe(200);
      expect(sent.body.data.status).toBe('SUBMITTED');
    } finally {
      await Schedule.deleteMany({ student: student._id });
      if (saved.length) await Schedule.insertMany(saved);
      await reset();
    }
  });

  test('TC-183, TC-311: a course placed in a season it is not offered in is refused', async () => {
    // Its own Spring-only course, so the test does not depend on the seasons of the seeded catalogue.
    const springOnly = await planCourse({ creditHours: 3, offeringSeason: ['Spring'], recommendedSemester: [2] });
    const res = await create(mina, [term([springOnly], { termName: 'Winter 2026', termSeason: 'WINTER' })]);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/season/i);
  });

  test('TC-184, TC-312: a course placed before the term of its prerequisite is refused; in the right order it is accepted', async () => {
    const prerequisite = remaining[0];
    const dependent = await planCourse({ creditHours: 3, offeringSeason: ['Winter', 'Spring'], prerequisites: [prerequisite.courseCode] });
    const wrong = await create(mina, [term([dependent]), term([prerequisite], { termName: 'Spring 2027', termSeason: 'SPRING', academicYear: '2026-2027' })]);
    expect(wrong.status).toBe(400);
    expect(wrong.body.message).toMatch(/prerequisite/i);
    const right = await create(mina, [term([prerequisite]), term([dependent], { termName: 'Spring 2027', termSeason: 'SPRING', academicYear: '2026-2027' })]);
    expect(right.status).toBe(201);
    await reset();
  });

  test('TC-445: a term that exceeds the student credit limit is refused', async () => {
    const heavy = await Promise.all([1, 2, 3, 4, 5, 6, 7].map(() => planCourse({ creditHours: 5, offeringSeason: ['Winter'] })));
    const res = await create(mina, [term(heavy)]);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/exceeds/i);
  });

  test('TC-446: the credit limit of a term follows the Req 59 allowance (semester 9 = 24) or an approved higher limit', async () => {
    const twentyEight = await Promise.all([7, 7, 7, 7].map((h) => planCourse({ creditHours: h, offeringSeason: ['Winter'] })));
    const res = await create(mina, [term(twentyEight)]);
    expect(res.status).toBe(400);
  });

  test('Req 75: a course without a published offering in the term is refused (a draft offering does not count)', async () => {
    const drafted = await planCourse({ creditHours: 3, offeringSeason: ['Winter'] });
    await offerIn(drafted._id, 'Winter 2026', 'draft');
    const draftRes = await post(mina, [term([drafted])]);
    expect(draftRes.status).toBe(400);
    expect(draftRes.body.message).toMatch(/no published offering in Winter 2026/i);

    const unoffered = await planCourse({ creditHours: 3, offeringSeason: ['Winter'] });
    const noneRes = await post(mina, [term([unoffered])]);
    expect(noneRes.status).toBe(400);
    expect(noneRes.body.message).toMatch(/no published offering/i);

    await offerIn(drafted._id, 'Winter 2026', 'published');
    const publishedRes = await post(mina, [term([drafted])]);
    expect(publishedRes.status).toBe(201);
    await reset();
  });

  test('TC-446: courses must be assigned to the next Winter, Spring or Summer terms (a past term is refused)', async () => {
    const res = await create(mina, [term(remaining, { termName: 'Winter 2019', academicYear: '2018-2019' })]);
    await reset();
    expect(res.status).toBe(400);
  });
});

describe('Req 104-106: update, delete and privacy', () => {
  let planId;
  beforeAll(async () => {
    planId = (await create(mina, [term(remaining)])).body.data._id;
  });

  test('TC-187: the creating advisor deletes their own draft', async () => {
    expect((await api.del(`/api/graduation/${planId}`, mina)).status).toBe(200);
    expect(await model('GraduationPlan').findById(planId)).toBeNull();
    planId = (await create(mina, [term(remaining)])).body.data._id;
  });

  test('TC-313, TC-314: another advisor cannot update or delete a draft they did not create', async () => {
    const update = await api.put(`/api/graduation/${planId}`, mariam, { plannedTerms: [term(remaining.slice(0, 1))] });
    const del = await api.del(`/api/graduation/${planId}`, mariam);
    planId = (await create(mina, [term(remaining)])).body.data._id; // the bug let the other advisor delete it
    expect([403, 404]).toContain(update.status);
    expect([403, 404]).toContain(del.status);
  });

  test('TC-313: another advisor cannot open the draft', async () => {
    const res = await api.get(`/api/graduation/${planId}`, mariam);
    expect([403, 404]).toContain(res.status);
  });

  test('TC-315, TC-189: neither the student nor the coordinator can open a private draft', async () => {
    expect([403, 404]).toContain((await api.get(`/api/graduation/${planId}`, dinaToken)).status);
    expect([403, 404]).toContain((await api.get(`/api/graduation/${planId}`, coordinator)).status);
  });

  test('TC-186, TC-188: a submitted plan can be neither updated nor deleted', async () => {
    expect((await submit(mina, planId)).status).toBe(200);
    expect((await api.put(`/api/graduation/${planId}`, mina, { plannedTerms: [] })).status).toBe(400);
    expect((await api.del(`/api/graduation/${planId}`, mina)).status).toBe(400);
    await reset();
  });
});

describe('Req 107-109: exit exams', () => {
  const exitRequest = (token, courseId, reason = 'The course is not offered before graduation.') => api.post('/api/exit-exams', token, { studentId: String(student._id), courseId: String(courseId), reason });
  const decide = (id, status) => api.put(`/api/exit-exams/${id}/decision`, coordinator, { status, coordinatorResponse: 'Reviewed' });

  test('TC-317: an exit-exam request needs an explanation', async () => {
    expect((await exitRequest(mina, remaining[0]._id, '')).status).toBe(400);
  });

  test('TC-193, TC-448: an exit exam is only allowed for a student with exactly one failed course, and only for that course', async () => {
    // Dina has one failed course (remaining[0]); another course is refused.
    expect((await exitRequest(mina, remaining[1]._id)).status).toBe(400);
    // A student with two failed courses and a student with none are refused.
    const twoFailed = await model('Student').findOne({ studentId: '58-10102' });
    const none = await model('Student').findOne({ studentId: '67-10001' });
    // Assigned to Mina, so the eligibility rule (400) is what refuses them, not the assignment check (403).
    await model('Student').updateMany({ _id: { $in: [twoFailed._id, none._id] } }, { advisor: (await model('Student').findById(student._id)).advisor });
    for (const other of [twoFailed, none]) {
      const res = await api.post('/api/exit-exams', mina, { studentId: String(other._id), courseId: String(remaining[0]._id), reason: 'The course is not offered before graduation.' });
      expect(res.status).toBe(400);
    }
    expect(await model('ExitExamRequest').countDocuments({})).toBe(0);
  });

  test('TC-191, TC-310, TC-318, TC-194: after approval the course may be represented by an exit exam when the plan is submitted', async () => {
    const [first, ...rest] = remaining;
    const request = (await exitRequest(mina, first._id)).body.data;
    expect((await decide(request._id, 'APPROVED')).status).toBe(200);
    const plan = await create(mina, [term([{ ...first.toObject(), exit: true }, ...rest])]);
    expect(plan.status).toBe(201);
    expect((await submit(mina, plan.body.data._id)).status).toBe(200);
    await reset();
  });

  test('TC-447, TC-109: a rejected exit exam does not let the course be left out of the plan', async () => {
    await model('ExitExamRequest').deleteMany({});
    const [first, ...rest] = remaining;
    const request = (await exitRequest(mina, first._id)).body.data;
    expect((await decide(request._id, 'REJECTED')).status).toBe(200);
    const plan = await create(mina, [term(rest)]);
    expect((await submit(mina, plan.body.data._id)).status).toBe(400);
    const flagged = await create(mina, [term([{ ...first.toObject(), exit: true }, ...rest])]);
    expect((await submit(mina, flagged.body.data._id)).status).toBe(400);
    await reset();
  });

  test('TC-451: an exit-exam request that was already decided cannot be decided again', async () => {
    const request = (await exitRequest(mina, remaining[0]._id)).body.data;
    expect((await decide(request._id, 'APPROVED')).status).toBe(200);
    expect((await decide(request._id, 'REJECTED')).status).toBeGreaterThanOrEqual(400);
  });
});
