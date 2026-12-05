// Requirements: 129, 130, 103 — the seeded Summer term starts as a voting list, and graduation plans can still use it.
const { ACCOUNTS, api, model, tokenFor, connect, disconnect } = require('../../helpers');

const DAY = 24 * 60 * 60 * 1000;
const fromNow = (ms) => new Date(Date.now() + ms);

let admin;
let advisor;
let term;
let plan;

beforeAll(async () => {
  await connect();
  admin = await tokenFor(ACCOUNTS.admin.email);
  advisor = await tokenFor('nourhan.ahmed@guc.edu.eg');
  term = await model('AcademicTerm').findOne({ name: 'Summer 2027' });
  const student = await model('Student').findOne({ user: (await model('User').findOne({ email: 'dina.hatem@student.guc.edu.eg' }))._id });
  plan = await model('GraduationPlan').findOne({ student: student._id, status: 'DRAFT' });
  // Keep plans open whatever day the tests run.
  await model('AcademicTerm').updateOne({ status: 'ACTIVE' }, { advisingDeadline: fromNow(30 * DAY) });
});

afterAll(disconnect);

const terms = () => plan.plannedTerms.map((t) => ({
  termName: t.termName,
  termSeason: t.termSeason,
  academicYear: t.academicYear,
  courses: t.courses.map((c) => ({ courseId: String(c.course), isExitExam: c.isExitExam })),
}));
const save = () => api.put(`/api/graduation/${plan._id}`, advisor, { plannedTerms: terms() });
const summerCourse = () => plan.plannedTerms.find((t) => t.termName === 'Summer 2027').courses[0];
const setOffering = (course, termId, publicationStatus) => model('CourseOffering').updateOne({ course, term: termId }, { publicationStatus });

describe('the seeded Summer term', () => {
  test('TC-544: its offerings are an unpublished voting list with slots, so the voting dates can still be moved', async () => {
    const offerings = await model('CourseOffering').find({ term: term._id });
    expect(offerings.length).toBeGreaterThan(0);
    expect([...new Set(offerings.map((o) => o.publicationStatus))]).toEqual(['draft']);
    for (const offering of offerings) expect(await model('CourseSlot').countDocuments({ offering: offering._id })).toBeGreaterThan(0);

    const res = await api.put(`/api/terms/${term._id}`, admin, {
      maxSummerCreditHours: term.maxSummerCreditHours,
      summer: { ...term.toObject().summer, votingStart: '2027-04-01T08:00:00Z', votingEnd: '2027-04-20T20:00:00Z' },
    });
    expect(res.status).toBe(200);
  });

  test('TC-545: a graduation plan may use a Summer course on the voting list, but not a cancelled one', async () => {
    expect((await save()).status).toBe(200);
    const { course } = summerCourse();
    await setOffering(course, term._id, 'cancelled');
    const refused = await save();
    expect(refused.status).toBe(400);
    expect(refused.body.message).toMatch(/no published offering in Summer 2027/);
    await setOffering(course, term._id, 'draft');
  });

  test('TC-546: outside Summer a draft offering still does not count, and the builder gets the same list', async () => {
    const spring = await model('AcademicTerm').findOne({ name: 'Spring 2027' });
    const course = plan.plannedTerms.find((t) => t.termName === 'Spring 2027').courses.find((c) => c.courseCode !== 'BACH801').course;
    const listed = async () => (await api.get('/api/graduation/plannable-offerings', advisor)).body.data
      .map((o) => `${o.term?.name}|${o.course}`);
    expect(await listed()).toContain(`Spring 2027|${course}`);
    expect(await listed()).toContain(`Summer 2027|${summerCourse().course}`);

    await setOffering(course, spring._id, 'draft');
    expect(await listed()).not.toContain(`Spring 2027|${course}`);
    expect((await save()).status).toBe(400);
    await setOffering(course, spring._id, 'published');
    expect((await api.get('/api/graduation/plannable-offerings', admin)).status).toBe(403);
  });
});
