// Requirements 61, 63, 64-69: mandatory-course candidates and removal requests
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let mariam; let mina; let coordinator; let sara;
let candidates; let courseA; let courseB;
beforeAll(async () => {
  await connect();
  mariam = await tokenFor(A.advisorMariam.email);
  mina = await tokenFor(A.advisorMina.email);
  coordinator = await tokenFor(A.coordinator.email);
  sara = await tokenFor(A.sara.email);
  const res = await api.get('/api/advisors/mandatory-candidates/64-10002', mariam);
  candidates = res.body.data.mandatoryCandidates;
  const all = [...candidates.failedCourses, ...candidates.unattendedCourses];
  courseA = all[0];
  courseB = all[1];
});
afterAll(disconnect);

const request = (token, studentId, courseId, reason) => api.post(`/api/advisors/students/${studentId}/request-mandatory-course-removal`, token, { courseId, reason });
// Gives a student completed courses worth exactly `hours` credit hours (8 hours per course at most).
const grantHours = async (studentId, hours) => {
  const student = await model('Student').findOne({ studentId });
  const made = [];
  let left = hours; let n = 0;
  while (left > 0) {
    const ch = Math.min(8, left); n += 1; left -= ch;
    const code = `GRANT ${studentId.slice(-5)}${n}`;
    const course = await model('Course').create({ courseCode: code, courseName: `Granted ${studentId} ${n}`, creditHours: ch, courseType: 'elective', faculty: 'MET', major: 'BOTH', recommendedSemester: [1], offeringSeason: ['Winter'], prerequisites: [], lectureHours: ch, tutorialHours: 0, labHours: 0 });
    const record = await model('AcademicRecord').create({ student: student._id, course: course._id, grade: 'B', status: 'COMPLETED', semester: 1, academicYear: '2024-2025', termSeason: 'WINTER' });
    made.push({ course, record });
  }
  return () => Promise.all(made.flatMap(({ course, record }) => [model('AcademicRecord').deleteOne({ _id: record._id }), model('Course').deleteOne({ _id: course._id })]));
};
const completedHours = async (studentId) => {
  const student = await model('Student').findOne({ studentId });
  const records = await model('AcademicRecord').find({ student: student._id, status: 'COMPLETED' }).populate('course');
  return [...new Map(records.map((r) => [r.course.courseCode, r.course.creditHours])).values()].reduce((a, b) => a + b, 0);
};
const list = (query = '') => api.get(`/api/mandatory-courses/requests${query}`, coordinator);

describe('Req 61: failed and unattended courses are mandatory candidates', () => {
  test('TC-121: failed and unattended courses are shown, with the counts', async () => {
    const res = await api.get('/api/advisors/mandatory-candidates/64-10002', mariam);
    expect(res.status).toBe(200);
    expect(res.body.data.summary.totalFailedCandidates).toBeGreaterThan(0);
    expect(res.body.data.summary.totalUnattendedCandidates).toBeGreaterThan(0);
    expect(candidates.failedCourses[0]).toHaveProperty('courseCode');
  });
});

describe('Req 64: request the removal of a mandatory course', () => {
  test('TC-124, TC-415, TC-416, TC-418, TC-420: an advisor submits a request with a reason (first or second makeup, deferral)', async () => {
    const revoke = await grantHours('64-10002', 160);
    for (const reason of ['First makeup eligibility', 'Second makeup: one failed course', 'Deferral: completed more than 157 hours', 'Deferral: restricted pair in the same term']) {
      const res = await request(mariam, '64-10002', courseA.courseId, reason);
      expect(res.status).toBeLessThan(300);
      expect(res.body.data.status).toBe('PENDING');
    }
    await revoke();
    await model('MandatoryCourseRemovalRequest').deleteMany({});
  });

  test('TC-270: a request without a reason is refused', async () => {
    expect((await request(mariam, '64-10002', courseA.courseId, '')).status).toBe(400);
    expect((await request(mariam, '64-10002', undefined, 'First makeup')).status).toBe(400);
    expect(await model('MandatoryCourseRemovalRequest').countDocuments({})).toBe(0);
  });

  test('TC-421: only an advisor may request a removal', async () => {
    for (const token of [coordinator, sara]) {
      expect([401, 403]).toContain((await request(token, '64-10002', courseA.courseId, 'First makeup')).status);
    }
  });

  test('TC-271: a reason that is neither makeup eligibility nor a valid deferral is refused', async () => {
    const res = await request(mariam, '64-10002', courseA.courseId, 'I simply do not like this course');
    await model('MandatoryCourseRemovalRequest').deleteMany({});
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test('TC-417: a second-makeup removal for a student with three failed courses is refused', async () => {
    const fares = await api.get('/api/advisors/mandatory-candidates/64-10101', mina);
    const course = fares.body.data.mandatoryCandidates.failedCourses[0];
    const res = await request(mina, '64-10101', course.courseId, 'Second makeup');
    await model('MandatoryCourseRemovalRequest').deleteMany({});
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test('TC-419: a deferral removal needs MORE than 157 completed hours (exactly 157 is refused)', async () => {
    const nour = await api.get('/api/advisors/mandatory-candidates/64-10004', await tokenFor(A.advisorKirollos.email));
    const course = nour.body.data.mandatoryCandidates.failedCourses[0];
    const kirollos = await tokenFor(A.advisorKirollos.email);
    // The seed gives this student exactly 157 completed hours.
    expect(await completedHours('64-10004')).toBe(157);
    const exact = await request(kirollos, '64-10004', course.courseId, 'Deferral: completed more than 157 hours');
    await model('MandatoryCourseRemovalRequest').deleteMany({});
    const more = await grantHours('64-10004', 1);
    const over = await request(kirollos, '64-10004', course.courseId, 'Deferral: completed more than 157 hours');
    await more();
    await model('MandatoryCourseRemovalRequest').deleteMany({});
    expect(exact.status).toBeGreaterThanOrEqual(400);
    expect(over.status).toBeLessThan(300);
  });
});

describe('Req 65-68: coordinator list, search, filter, open', () => {
  let r1; let r2;
  beforeAll(async () => {
    r1 = (await request(mariam, '64-10002', courseA.courseId, 'First makeup eligibility')).body.data;
    r2 = (await request(mariam, '64-10002', courseB.courseId, 'Second makeup eligibility')).body.data;
  });

  test('TC-125: the coordinator sees every request', async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBeGreaterThanOrEqual(2);
  });

  test('TC-126: search by student ID, course code, and advisor name or email', async () => {
    for (const q of ['64-10002', courseA.courseCode, 'Mariam Fahmy', A.advisorMariam.email]) {
      const res = await list(`?q=${encodeURIComponent(q)}`);
      expect(res.body.data.items.length).toBeGreaterThan(0);
    }
    expect((await list('?q=zzzzzz')).body.data.items).toHaveLength(0);
  });

  test('TC-127: filter by advisor, status and submission date', async () => {
    const advisor = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMariam.email }))._id });
    expect((await list(`?advisorId=${advisor._id}`)).body.data.items.length).toBeGreaterThanOrEqual(2);
    expect((await list(`?advisorId=${(await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id }))._id}`)).body.data.items).toHaveLength(0);
    expect((await list('?status=PENDING')).body.data.items.length).toBeGreaterThanOrEqual(2);
    expect((await list('?status=APPROVED')).body.data.items).toHaveLength(0);
    const today = new Date().toISOString().slice(0, 10);
    expect((await list(`?date=${today}`)).body.data.items.length).toBeGreaterThanOrEqual(2);
  });

  test('TC-128: a request opens with its details', async () => {
    const res = await api.get(`/api/mandatory-courses/requests/${r1._id}`, coordinator);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body.data)).toContain('First makeup eligibility');
  });

  test('TC-422: an advisor cannot open the list or respond', async () => {
    expect([401, 403]).toContain((await api.get('/api/mandatory-courses/requests', mariam)).status);
    expect([401, 403]).toContain((await api.patch(`/api/mandatory-courses/requests/${r1._id}/respond`, mariam, { status: 'APPROVED', note: 'x' })).status);
  });

  test('TC-129, TC-272, TC-061: approving removes the course from the candidates and from an unprocessed draft', async () => {
    const student = await model('Student').findOne({ studentId: '64-10002' });
    const draft = await model('DraftSchedule').findOne({ student: student._id });
    expect(draft.courses.some((c) => String(c.course) === String(courseA.courseId) || c.courseCode === courseA.courseCode)).toBe(true);
    const res = await api.patch(`/api/mandatory-courses/requests/${r1._id}/respond`, coordinator, { status: 'APPROVED', note: 'Approved' });
    expect(res.status).toBe(200);
    const after = await model('DraftSchedule').findOne({ student: student._id });
    expect(after.courses.some((c) => c.courseCode === courseA.courseCode)).toBe(false);
    expect(after.slots.some((s) => s.courseCode === courseA.courseCode)).toBe(false);
    const cands = await api.get('/api/advisors/mandatory-candidates/64-10002', mariam);
    const codes = [...cands.body.data.mandatoryCandidates.failedCourses, ...cands.body.data.mandatoryCandidates.unattendedCourses].map((c) => c.courseCode);
    expect(codes).not.toContain(courseA.courseCode);
    expect(cands.body.data.summary.totalApprovedRemovalsCount).toBe(1);
  });

  test('TC-130, TC-269: rejecting with a note leaves the course mandatory', async () => {
    const res = await api.patch(`/api/mandatory-courses/requests/${r2._id}/respond`, coordinator, { status: 'REJECTED', note: 'Not valid' });
    expect(res.status).toBe(200);
    const saved = await model('MandatoryCourseRemovalRequest').findById(r2._id);
    expect(saved.status).toBe('REJECTED');
    expect(saved.responseNote).toBe('Not valid');
    const cands = await api.get('/api/advisors/mandatory-candidates/64-10002', mariam);
    const codes = [...cands.body.data.mandatoryCandidates.failedCourses, ...cands.body.data.mandatoryCandidates.unattendedCourses].map((c) => c.courseCode);
    expect(codes).toContain(courseB.courseCode);
  });

  test('TC-423: a request that was already approved or rejected cannot be decided again', async () => {
    const res = await api.patch(`/api/mandatory-courses/requests/${r1._id}/respond`, coordinator, { status: 'REJECTED', note: 'Changed my mind' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await model('MandatoryCourseRemovalRequest').findById(r1._id)).status).toBe('APPROVED');
  });
});
