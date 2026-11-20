// Requirements 63, 71-72, 74, 76, 80-82: rules enforced while building and processing a draft
const { ACCOUNTS: A, model, service, api, connect, disconnect, tokenFor, knownBug } = require('../../helpers');

let mina; let nadia; let coordinator;
const STUDENT = '64-10100'; // Seif: semester 7, advisor Mina, no failed or unattended courses (no mandatory courses)
beforeAll(async () => {
  await connect();
  mina = await tokenFor(A.advisorMina.email);
  nadia = await tokenFor(A.nadia.email);
  coordinator = await tokenFor(A.coordinator.email);
  await api.post(`/api/advisors/students/${STUDENT}/create-draft-schedule`, mina, { term: 'Winter 2026' });
  // Resolve the student's mandatory courses (approved removals) so non-mandatory courses can be added.
  const student = await model('Student').findOne({ studentId: STUDENT });
  const advisor = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
  for (const m of await service('advisingService').getUnresolvedMandatoryCourses(student, 'Winter 2026')) {
    await model('MandatoryCourseRemovalRequest').create({ student: student._id, course: m.courseId, advisor: advisor._id, reason: 'Waived for the test', status: 'APPROVED' });
  }
});
afterAll(disconnect);

const eligible = async () => (await api.get(`/api/advisors/students/${STUDENT}/eligible-courses?term=Winter 2026`, mina)).body.data.eligibleCourses;
const add = (code, token = mina) => api.post(`/api/advisors/students/${STUDENT}/draft/courses`, token, { courseCode: code, term: 'Winter 2026' });
const draftOf = async () => model('DraftSchedule').findOne({ student: (await model('Student').findOne({ studentId: STUDENT }))._id, term: 'Winter 2026' });
const reset = async (courses = []) => {
  const student = await model('Student').findOne({ studentId: STUDENT });
  await model('DraftSchedule').updateOne({ student: student._id, term: 'Winter 2026' }, { $set: { courses, slots: [] } });
};

describe('Req 71 / 72: add and remove non-mandatory courses', () => {
  test('TC-132: an eligible course is added and the credit-hour summary is returned', async () => {
    const list = await eligible();
    expect(list.length).toBeGreaterThan(0);
    const res = await add(list[0].courseCode);
    expect(res.status).toBe(201);
    expect((await draftOf()).courses.some((c) => c.courseCode === list[0].courseCode)).toBe(true);
    await reset();
  });

  test('TC-424: a course whose prerequisite the student has not completed is refused', async () => {
    const student = await model('Student').findOne({ studentId: STUDENT });
    const records = await model('AcademicRecord').find({ student: student._id, status: 'COMPLETED' }).populate('course');
    const done = new Set(records.map((r) => r.course.courseCode));
    const eligibleCodes = new Set((await eligible()).map((c) => c.courseCode));
    const blocked = await model('Course').findOne({ prerequisites: { $exists: true, $ne: [] }, courseCode: { $nin: [...done, ...eligibleCodes] }, status: 'ACTIVE' });
    const res = await add(blocked.courseCode);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await draftOf()).courses.some((c) => c.courseCode === blocked.courseCode)).toBe(false);
  });

  test('TC-425: the same course cannot be added twice', async () => {
    const [first] = await eligible();
    expect((await add(first.courseCode)).status).toBe(201);
    expect((await add(first.courseCode)).status).toBe(400);
    await reset();
  });

  test('TC-426: a course that would exceed the allowed hours is refused (no extra hours approved)', async () => {
    const list = await eligible();
    const student = await model('Student').findOne({ studentId: STUDENT });
    const filler = (await model('Course').find({ status: 'ACTIVE' }).limit(5)).map((c) => ({ course: c._id, courseCode: c.courseCode, courseName: c.courseName, creditHours: 10 }));
    await reset(filler);
    const res = await add(list[0].courseCode);
    expect(res.status).toBe(400);
    expect(await model('Student').countDocuments({ _id: student._id, approvedExtraHours: { $gt: 0 } })).toBe(0);
    await reset();
  });

  test('TC-414: with approved extra hours the same course is accepted', async () => {
    const list = await eligible();
    const filler = (await model('Course').find({ status: 'ACTIVE' }).limit(3)).map((c) => ({ course: c._id, courseCode: c.courseCode, courseName: c.courseName, creditHours: 9 }));
    await reset(filler);
    const student = await model('Student').findOne({ studentId: STUDENT });
    const advisor = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
    const term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
    const extra = await model('ExtraHoursRequest').create({
      student: student._id, advisor: advisor._id, term: term._id, requestedCreditHours: 12, status: 'APPROVED',
      courses: [{ course: filler[0].course, courseCode: filler[0].courseCode, courseName: filler[0].courseName, creditHours: 12, isRepeated: false }],
      itemizedCost: { totalHours: 12, subtotals: [{ courseCode: filler[0].courseCode, creditHours: 12, pricePerHour: 800, subtotal: 9600 }], totalCost: 9600 },
    });
    const res = await add(list[0].courseCode);
    expect(res.status).toBe(201);
    await model('ExtraHoursRequest').deleteOne({ _id: extra._id });
    await reset();
  });

  test('TC-427: a course whose offering is unpublished cannot be added', async () => {
    const [first] = await eligible();
    const course = await model('Course').findOne({ courseCode: first.courseCode });
    const term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
    await model('CourseOffering').updateMany({ course: course._id, term: term._id }, { publicationStatus: 'draft' });
    const res = await add(first.courseCode);
    expect(res.status).toBeGreaterThanOrEqual(400);
    await model('CourseOffering').updateMany({ course: course._id, term: term._id }, { publicationStatus: 'published' });
  });

  test('TC-133: a non-mandatory course is removed from the draft', async () => {
    const [first] = await eligible();
    await add(first.courseCode);
    const res = await api.del(`/api/advisors/students/${STUDENT}/draft/courses/${first.courseCode}?term=Winter 2026`, mina);
    expect(res.status).toBe(200);
    expect((await draftOf()).courses.some((c) => c.courseCode === first.courseCode)).toBe(false);
  });

  test('TC-428: a mandatory course cannot be removed with the non-mandatory removal action', async () => {
    const sara = await api.get('/api/advisors/mandatory-candidates/64-10002', await tokenFor(A.advisorMariam.email));
    const mandatory = sara.body.data.mandatoryCandidates.failedCourses[0];
    const mariam = await tokenFor(A.advisorMariam.email);
    const res = await api.del(`/api/advisors/students/64-10002/draft/courses/${mandatory.courseCode}?term=Winter 2026`, mariam);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await model('DraftSchedule').findOne({ student: (await model('Student').findOne({ studentId: '64-10002' }))._id })).courses.some((c) => c.courseCode === mandatory.courseCode)).toBe(true);
  });
});

describe('Req 76-78: slots and roles', () => {
  test('TC-429: a student cannot assign, change or remove slots', async () => {
    const res = await api.post(`/api/advisors/students/${STUDENT}/draft/slots`, nadia, { courseCode: 'CSEN 102' });
    expect([401, 403]).toContain(res.status);
  });

  test('TC-412: a student cannot create a draft schedule', async () => {
    const res = await api.post(`/api/advisors/students/${STUDENT}/create-draft-schedule`, nadia, { term: 'Winter 2026' });
    expect([401, 403]).toContain(res.status);
  });

  test('TC-430: a slot that belongs to another course is refused', async () => {
    const [first] = await eligible();
    await add(first.courseCode);
    const otherCourse = await model('Course').findOne({ courseCode: { $ne: first.courseCode } });
    const foreign = await model('CourseSlot').findOne({ offering: { $in: (await model('CourseOffering').find({ course: otherCourse._id })).map((o) => o._id) } });
    if (!foreign) return;
    const res = await api.post(`/api/advisors/students/${STUDENT}/draft/courses/${first.courseCode}/slots`, mina, { term: 'Winter 2026', slotIds: [String(foreign._id)] });
    expect(res.status).toBeGreaterThanOrEqual(400);
    await reset();
  });
});

describe('Req 81 / 82: process and reopen', () => {
  test('TC-432: a schedule that is not processed or ready cannot be reopened', async () => {
    const res = await api.post(`/api/advisors/students/${STUDENT}/draft/reopen`, mina, { term: 'Winter 2026', reason: 'Because' });
    expect(res.status).toBe(400);
  });

  test('TC-431: processing twice does not create a second history entry', async () => {
    const student = await model('Student').findOne({ studentId: '64-10001' });
    const before = await model('ActivityLog').countDocuments({ studentId: student._id, action: 'PROCESSED' });
    const first = await api.post('/api/advisors/students/64-10001/draft/process', mina, { term: 'Winter 2026' });
    const second = await api.post('/api/advisors/students/64-10001/draft/process', mina, { term: 'Winter 2026' });
    const after = await model('ActivityLog').countDocuments({ studentId: student._id, action: 'PROCESSED' });
    expect(after - before).toBeLessThanOrEqual(1);
    expect([first.status, second.status].some((s) => s >= 400)).toBe(true);
  });

  test('TC-080: only a valid, complete schedule can be marked Ready for Student Review', async () => {
    const res = await api.post(`/api/advisors/students/${STUDENT}/draft/ready-for-review`, mina, { term: 'Winter 2026' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(coordinator).toBeTruthy();
  });
});
