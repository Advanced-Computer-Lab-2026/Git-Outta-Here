// An Advisor sees and acts on requests only from advising students currently assigned to them; a Coordinator sees
// every advising-student request. Covers extra hours petitions, exit exam requests and graduation plans
// (slot change requests are covered in the slot-change suites).
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let mina; let mariam; let coordinator;
let minaAdvisor; let mariamAdvisor;
let minaStudent; let mariamStudent;
let term; let course;

const advisorOf = async (email) => model('Advisor').findOne({ user: (await model('User').findOne({ email }))._id });

beforeAll(async () => {
  await connect();
  mina = await tokenFor(A.advisorMina.email);
  mariam = await tokenFor(A.advisorMariam.email);
  coordinator = await tokenFor(A.coordinator.email);
  minaAdvisor = await advisorOf(A.advisorMina.email);
  mariamAdvisor = await advisorOf(A.advisorMariam.email);

  // One advising student per advisor (set explicitly so the test does not depend on the seeded assignment).
  const advising = await model('Student').find({ studentType: 'ADVISING' }).limit(2);
  [minaStudent, mariamStudent] = advising;
  await model('Student').updateOne({ _id: minaStudent._id }, { advisor: minaAdvisor._id });
  await model('Student').updateOne({ _id: mariamStudent._id }, { advisor: mariamAdvisor._id });

  term = await model('AcademicTerm').findOne({});
  course = await model('Course').findOne({ status: 'ACTIVE' });
});
afterAll(disconnect);

const petition = (student, advisor) => model('ExtraHoursRequest').create({
  student: student._id,
  advisor: advisor._id,
  term: term._id,
  courses: [{ course: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: 2, isRepeated: false }],
  requestedCreditHours: 2,
  itemizedCost: { totalHours: 2, subtotals: [], totalCost: 1600 },
});
const exitExam = (student, advisor) => model('ExitExamRequest').create({
  student: student._id, advisor: advisor._id, course: course._id, courseCode: course.courseCode, reason: 'Scope test',
});
const plan = (student, advisor, status) => model('GraduationPlan').create({
  student: student._id, advisor: advisor._id, status, plannedTerms: [], totalRemainingCredits: 0,
  ...(status === 'DRAFT' ? {} : { submittedAt: new Date() }),
});
const idsOf = (res) => (res.body.data?.items || res.body.data || []).map((r) => String(r._id));

describe('Extra hours petitions', () => {
  let minas; let mariams;
  beforeAll(async () => {
    minas = await petition(minaStudent, minaAdvisor);
    mariams = await petition(mariamStudent, mariamAdvisor);
  });

  test('an advisor lists only the petitions of their assigned students; the coordinator lists all', async () => {
    const own = idsOf(await api.get('/api/extra-hours', mina));
    expect(own).toContain(String(minas._id));
    expect(own).not.toContain(String(mariams._id));
    const all = idsOf(await api.get('/api/extra-hours', coordinator));
    expect(all).toEqual(expect.arrayContaining([String(minas._id), String(mariams._id)]));
  });

  test('an advisor cannot open, or read the history of, another advisor\'s petition', async () => {
    expect((await api.get(`/api/extra-hours/${mariams._id}`, mina)).status).toBe(403);
    expect((await api.get(`/api/extra-hours/${mariams._id}/history`, mina)).status).toBe(403);
    expect((await api.get(`/api/extra-hours/${minas._id}`, mina)).status).toBe(200);
    expect((await api.get(`/api/extra-hours/${mariams._id}`, coordinator)).status).toBe(200);
  });

  test('after a reassignment the new advisor sees the petition and the old one no longer can withdraw it', async () => {
    const moved = await petition(mariamStudent, mariamAdvisor);
    await model('Student').updateOne({ _id: mariamStudent._id }, { advisor: minaAdvisor._id });
    try {
      expect((await api.get(`/api/extra-hours/${moved._id}`, mina)).status).toBe(200);
      expect((await api.get(`/api/extra-hours/${moved._id}`, mariam)).status).toBe(403);
      expect((await api.put(`/api/extra-hours/${moved._id}/withdraw`, mariam, { reason: 'test' })).status).toBe(403);
    } finally {
      await model('Student').updateOne({ _id: mariamStudent._id }, { advisor: mariamAdvisor._id });
    }
  });
});

describe('Exit exam requests', () => {
  test('an advisor lists only the requests of their assigned students; the coordinator lists all', async () => {
    const minas = await exitExam(minaStudent, minaAdvisor);
    const mariams = await exitExam(mariamStudent, mariamAdvisor);
    const own = idsOf(await api.get('/api/exit-exams', mina));
    expect(own).toContain(String(minas._id));
    expect(own).not.toContain(String(mariams._id));
    expect(idsOf(await api.get('/api/exit-exams', coordinator))).toEqual(expect.arrayContaining([String(minas._id), String(mariams._id)]));
  });

  test('an advisor cannot request an exit exam for a student not assigned to them', async () => {
    const res = await api.post('/api/exit-exams', mina, { studentId: String(mariamStudent._id), courseId: String(course._id), reason: 'Not mine' });
    expect(res.status).toBe(403);
  });
});

describe('Graduation plans', () => {
  test('an advisor sees the submitted plans of their assigned students only, and opens nothing else', async () => {
    const minas = await plan(minaStudent, minaAdvisor, 'SUBMITTED');
    const mariams = await plan(mariamStudent, mariamAdvisor, 'SUBMITTED');
    const own = idsOf(await api.get('/api/graduation/submitted', mina));
    expect(own).toContain(String(minas._id));
    expect(own).not.toContain(String(mariams._id));
    expect((await api.get(`/api/graduation/${mariams._id}`, mina)).status).toBe(403);
    expect(idsOf(await api.get('/api/graduation/submitted', coordinator))).toEqual(expect.arrayContaining([String(minas._id), String(mariams._id)]));
  });

  test('an advisor cannot create a plan for a student not assigned to them', async () => {
    const res = await api.post('/api/graduation', mina, { studentId: String(mariamStudent._id), plannedTerms: [] });
    expect(res.status).toBe(403);
  });

  test('after a reassignment the new advisor sees the submitted plan, but the old advisor\'s draft stays private', async () => {
    const submitted = await plan(mariamStudent, mariamAdvisor, 'SUBMITTED');
    const draft = await plan(mariamStudent, mariamAdvisor, 'DRAFT');
    await model('Student').updateOne({ _id: mariamStudent._id }, { advisor: minaAdvisor._id });
    try {
      expect((await api.get(`/api/graduation/${submitted._id}`, mina)).status).toBe(200);
      expect((await api.get(`/api/graduation/${draft._id}`, mina)).status).toBe(404);
      expect((await api.get(`/api/graduation/${submitted._id}`, mariam)).status).toBe(403);
      // The old advisor can no longer change their draft.
      expect((await api.put(`/api/graduation/${draft._id}`, mariam, { plannedTerms: [] })).status).toBe(403);
    } finally {
      await model('Student').updateOne({ _id: mariamStudent._id }, { advisor: mariamAdvisor._id });
    }
  });
});
