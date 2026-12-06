// Requirements 6-17: student list/search/filter, account activation, advisors, academic terms
const {
  ACCOUNTS: A, model, service, api, connect, disconnect, tokenFor, getApp, request,
} = require('../../helpers');
const { NORMAL_WORKFLOW_STATUSES, ADVISING_WORKFLOW_STATUSES } = require('../../../server/constants/statuses');

let coordinator;
let admin;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  admin = await tokenFor(A.admin.email);
});
afterAll(disconnect);

const list = async (query = '') => (await api.get(`/api/students${query}`, coordinator)).body.data;
const search = async (q) => (await api.get(`/api/students/search?query=${encodeURIComponent(q)}`, coordinator));
const filter = async (q) => (await api.get(`/api/students/filter?${q}`, coordinator));
const login = (email, password) => request(getApp()).post('/api/auth/login').send({ email, password });

describe('Req 6: list of all students and their workflow status', () => {
  test('TC-017: the list has both student types with every required column', async () => {
    const students = await list();
    expect(students.some((s) => s.studentType === 'ADVISING')).toBe(true);
    expect(students.some((s) => s.studentType === 'NORMAL')).toBe(true);
    const ahmed = students.find((s) => s.studentId === '67-10001');
    for (const key of ['fullName', 'gucEmail', 'studentId', 'studentType', 'major', 'currentSemester', 'advisor', 'workflowStatus', 'blockingStep']) {
      expect(ahmed).toHaveProperty(key);
    }
    expect(ahmed.updatedAt || ahmed.statusUpdatedAt).toBeTruthy();
    expect(ahmed.advisor).toBe('Mina Abdelmassih');
  });

  test('TC-018: a normal student status is one of the Req 6 normal statuses (or empty before assignment)', async () => {
    const normals = (await list()).filter((s) => s.studentType === 'NORMAL');
    expect(normals.length).toBeGreaterThan(0);
    for (const s of normals) expect([...NORMAL_WORKFLOW_STATUSES, null]).toContain(s.workflowStatus);
    expect(normals.find((s) => s.studentId === '67-20003').workflowStatus).toBeNull();
    expect(normals.find((s) => s.studentId === '70-20001').workflowStatus).toBe('Swap Request Open'); // seeded open swap
    expect(normals.find((s) => s.studentId === '70-20011').workflowStatus).toBe('Schedule Assigned');
  });

  test('TC-019: an advising student status is one of the Req 6 advising statuses', async () => {
    const advising = (await list()).filter((s) => s.studentType === 'ADVISING');
    for (const s of advising) expect(ADVISING_WORKFLOW_STATUSES).toContain(s.workflowStatus);
  });
});

describe('Req 7: search', () => {
  test('TC-020: search by student ID returns exactly that student', async () => {
    const res = await search('67-10001');
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].fullName).toBe('Ahmed Mohamed Ali');
  });

  test('TC-021: search by name fragment and by full email', async () => {
    expect((await search('Ahmed')).body.data.map((s) => s.studentId)).toContain('67-10001');
    expect((await search(A.ahmed.email)).body.data[0].studentId).toBe('67-10001');
  });

  test('TC-022: a garbage search is an empty list, not an error', async () => {
    const res = await search('zzzzzz');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  test('a search without a query is a 400', async () => {
    expect((await api.get('/api/students/search', coordinator)).status).toBe(400);
  });
});

describe('Req 8: filter', () => {
  test('TC-023: each filter narrows the list correctly', async () => {
    const all = await list();
    const mina = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
    const cases = [
      ['studentType=ADVISING', (s) => s.studentType === 'ADVISING'],
      ['studentType=NORMAL', (s) => s.studentType === 'NORMAL'],
      ['major=DMET', (s) => s.major === 'DMET'],
      ['currentSemester=3', (s) => s.currentSemester === 3],
      ['academicStanding=PROBATION', (s) => s.academicStanding === 'PROBATION'],
      ['workflowStatus=Processed', (s) => s.workflowStatus === 'Processed'],
      [`assignedAdvisor=${mina._id}`, (s) => s.advisor === 'Mina Abdelmassih'],
    ];
    for (const [query, predicate] of cases) {
      const res = await filter(query);
      expect(res.status).toBe(200);
      const expected = all.filter(predicate).map((s) => s.studentId).sort();
      expect(res.body.data.map((s) => s.studentId).sort()).toEqual(expected);
      expect(expected.length).toBeGreaterThan(0);
    }
  });

  test('TC-023: the blocking-step and account-status filters work', async () => {
    const blocking = await filter('blockingStep=None');
    expect(blocking.body.data.every((s) => s.blockingStep === 'None')).toBe(true);
    const inactive = await filter('accountStatus=INACTIVE');
    expect(inactive.body.data.map((s) => s.studentId)).toContain('67-20014');
  });

  test('TC-024: combined filters narrow further and clearing them restores the full list', async () => {
    const combined = await filter('studentType=ADVISING&major=CS&academicStanding=PROBATION');
    expect(combined.body.data.length).toBeGreaterThan(0);
    expect(combined.body.data.every((s) => s.studentType === 'ADVISING' && s.major === 'CS' && s.academicStanding === 'PROBATION')).toBe(true);
    expect((await filter('')).body.data).toHaveLength((await list()).length);
  });
});

describe('Req 9: open a student from the results', () => {
  test('TC-025, TC-356: details open for an advising student and for a normal student', async () => {
    for (const studentId of ['67-10001', '70-20001']) {
      const student = await model('Student').findOne({ studentId });
      const res = await api.get(`/api/students/${student._id}`, coordinator);
      expect(res.status).toBe(200);
      expect(res.body.data.studentId).toBe(studentId);
      expect(res.body.data.fullName).toBeTruthy();
    }
  });

  test('an unknown student id is a 404', async () => {
    expect((await api.get('/api/students/000000000000000000000001', coordinator)).status).toBe(404);
  });
});

describe('Req 10: activate or deactivate an account', () => {
  const setStatus = (user, status) => api.put('/api/users/status', admin, { id: String(user._id), status });

  test('TC-026, TC-027: a deactivated user cannot log in, nothing is deleted, and reactivation restores login', async () => {
    const user = await model('User').findOne({ email: A.youssef.email });
    const student = await model('Student').findOne({ user: user._id });
    const logsBefore = await model('ActivityLog').countDocuments({});
    const schedulesBefore = await model('ProcessedSchedule').countDocuments({});

    expect((await setStatus(user, 'INACTIVE')).status).toBe(200);
    expect((await login(A.youssef.email, A.youssef.password)).status).toBe(403);
    expect(await model('Student').findById(student._id)).toBeTruthy();
    expect(await model('ActivityLog').countDocuments({})).toBe(logsBefore);
    expect(await model('ProcessedSchedule').countDocuments({})).toBe(schedulesBefore);

    expect((await setStatus(user, 'ACTIVE')).status).toBe(200);
    expect((await login(A.youssef.email, A.youssef.password)).status).toBe(200);
  });

  test('changing a student account status also updates the student record shown on details pages', async () => {
    const user = await model('User').findOne({ email: A.youssef.email });
    const student = await model('Student').findOne({ user: user._id });
    const details = async () => (await api.get(`/api/students/${student._id}`, admin)).body.data;

    expect((await setStatus(user, 'INACTIVE')).status).toBe(200);
    expect((await model('Student').findById(student._id)).enrollmentStatus).toBe('INACTIVE');
    expect((await details()).enrollmentStatus).toBe('INACTIVE');

    // Reactivation must clear both fields, otherwise login stays blocked.
    await model('Student').updateOne({ _id: student._id }, { enrollmentStatus: 'INACTIVE' });
    expect((await setStatus(user, 'ACTIVE')).status).toBe(200);
    expect((await model('Student').findById(student._id)).enrollmentStatus).toBe('ACTIVE');
    expect((await details()).enrollmentStatus).toBe('ACTIVE');
    expect((await login(A.youssef.email, A.youssef.password)).status).toBe(200);
  });

  test('an invalid status value or a missing id is a 400', async () => {
    const user = await model('User').findOne({ email: A.youssef.email });
    expect((await setStatus(user, 'BANNED')).status).toBe(400);
    expect((await api.put('/api/users/status', admin, { status: 'ACTIVE' })).status).toBe(400);
  });
});

describe('Req 11 / 12 / 13: add and remove advisors', () => {
  let emailSpy;
  beforeEach(() => {
    emailSpy = jest.spyOn(service('emailService'), 'execute').mockResolvedValue({ success: true });
  });
  afterEach(() => emailSpy.mockRestore());

  test('TC-028: a registered staff member can be invited and the invitation is emailed to their GUC address', async () => {
    const staff = await api.get('/api/advisors/registered-staff', coordinator);
    const snape = staff.body.data.find((s) => s.email === 'severus.snape@guc.edu.eg');
    expect(snape.fullName).toBe('Severus Snape');
    const res = await api.post('/api/advisors', coordinator, { email: 'severus.snape@guc.edu.eg' });
    expect(res.status).toBe(201);
    expect(res.body.data.fullName).toBe('Severus Snape');
    expect(emailSpy).toHaveBeenCalledWith(expect.objectContaining({ template: 'ADVISOR_INVITATION', email: 'severus.snape@guc.edu.eg' }));
  });

  test('TC-028: the lookup shows the full name of a registered staff member who has no account yet', async () => {
    const res = await api.get('/api/advisors/lookup?email=dimitri.blaiddyd@guc.edu.eg', coordinator);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toContain('Dimitri Blaiddyd');
  });

  test('TC-029, TC-224: a non-GUC address and a student address are rejected and nothing is emailed (TC-226)', async () => {
    expect((await api.post('/api/advisors', coordinator, { email: 'someone@gmail.com' })).status).toBe(400);
    expect((await api.post('/api/advisors', coordinator, { email: A.ahmed.email })).status).toBe(400);
    expect((await api.post('/api/advisors', coordinator, { email: 'nobody.unknown@guc.edu.eg' })).status).toBe(404);
    expect(emailSpy).not.toHaveBeenCalled();
  });

  test('TC-359: an email that already belongs to an active advisor is rejected as a duplicate', async () => {
    const res = await api.post('/api/advisors', coordinator, { email: A.advisorMina.email });
    expect(res.status).toBe(400);
  });

  test('TC-030, TC-032: removing an advisor keeps their past actions, unassigns students, deactivates them and emails them', async () => {
    const user = await model('User').findOne({ email: A.advisorKirollos.email });
    const advisor = await model('Advisor').findOne({ user: user._id });
    const log = await model('ActivityLog').create({ studentId: (await model('Student').findOne({ studentId: '61-10004' }))._id, action: 'PROCESSED', scheduleVersion: 1, userId: user._id, actionDate: new Date() });

    const res = await api.del(`/api/advisors/${advisor._id}`, coordinator);
    expect(res.status).toBe(200);
    expect((await model('Advisor').findById(advisor._id)).status).toBe('REMOVED');
    expect((await model('User').findById(user._id)).status).toBe('INACTIVE');
    expect(await model('ActivityLog').findById(log._id)).toBeTruthy();
    expect(await model('Student').countDocuments({ advisor: advisor._id })).toBe(0);
    expect(emailSpy).toHaveBeenCalledWith(expect.objectContaining({ template: 'ADVISOR_REMOVED', email: A.advisorKirollos.email }));
  });

  test('TC-225: removing an advisor that is not in the system is a 404', async () => {
    expect((await api.del('/api/advisors/000000000000000000000001', coordinator)).status).toBe(404);
  });
});

describe('Req 14 / 15: assign or reassign an advisor', () => {
  test('TC-033: reassigning keeps the student\'s schedule, requests and records the advisor history', async () => {
    const student = await model('Student').findOne({ studentId: A.sara.studentId });
    const from = student.advisor;
    const to = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
    const draftsBefore = await model('DraftSchedule').countDocuments({ student: student._id });
    const requestsBefore = await model('ExtraHoursRequest').countDocuments({ student: student._id });

    const res = await api.patch(`/api/students/${student._id}/advisor`, coordinator, { advisorId: String(to._id) });
    expect(res.status).toBe(200);
    const after = await model('Student').findById(student._id);
    expect(String(after.advisor)).toBe(String(to._id));
    const previous = after.advisorHistory.find((h) => String(h.advisor) === String(from));
    expect(previous.removedAt).toBeTruthy();
    expect(await model('DraftSchedule').countDocuments({ student: student._id })).toBe(draftsBefore);
    expect(await model('ExtraHoursRequest').countDocuments({ student: student._id })).toBe(requestsBefore);
  });

  test('TC-362: an advisor cannot be assigned to a normal student', async () => {
    const normal = await model('Student').findOne({ studentId: '70-20001' });
    const mina = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
    const res = await api.patch(`/api/students/${normal._id}/advisor`, coordinator, { advisorId: String(mina._id) });
    expect(res.status).toBe(400);
  });

  test('an inactive advisor and an inactive student are refused', async () => {
    const mina = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
    const inactiveStudent = await model('Student').findOne({ studentId: '67-20014' });
    expect((await api.patch(`/api/students/${inactiveStudent._id}/advisor`, coordinator, { advisorId: String(mina._id) })).status).toBe(400);
    const sara = await model('Student').findOne({ studentId: A.sara.studentId });
    const removed = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorKirollos.email }))._id });
    expect((await api.patch(`/api/students/${sara._id}/advisor`, coordinator, { advisorId: String(removed._id) })).status).toBe(400);
  });

  test('TC-034, TC-228: a student sees the name and email of their advisor, or null when there is none', async () => {
    const mine = await api.get('/api/auth/me', await tokenFor(A.ahmed.email));
    expect(mine.body.data.user.advisor).toEqual({ name: 'Mina Abdelmassih', email: A.advisorMina.email });
    await model('Student').updateOne({ studentId: A.ahmed.studentId }, { advisor: null });
    const none = await api.get('/api/auth/me', await tokenFor(A.ahmed.email));
    expect(none.body.data.user.advisor).toBeNull();
  });
});

describe('Req 16 / 17: academic terms', () => {
  const term = (over = {}) => ({
    name: 'Summer 2030', termStart: '2030-06-01', termEnd: '2030-09-30', teachingStart: '2030-06-05', teachingEnd: '2030-08-20',
    advisingDeadline: '2030-06-20', scheduleSwapDeadline: '2030-06-25',
    // Req. 129: a Summer term is created with its credit-hour limit and voting / registration settings.
    maxSummerCreditHours: 9,
    summer: { votingStart: '2030-05-01T08:00:00Z', votingEnd: '2030-05-15T20:00:00Z', minVotes: 2, registrationDeadline: '2030-06-15T20:00:00Z' },
    ...over,
  });

  test('TC-035: a term is created with all its dates', async () => {
    const res = await api.post('/api/terms', admin, term());
    expect(res.status).toBe(201);
    const saved = await model('AcademicTerm').findOne({ name: 'Summer 2030' });
    for (const key of ['termStart', 'termEnd', 'teachingStart', 'teachingEnd', 'advisingDeadline', 'scheduleSwapDeadline']) expect(saved[key]).toBeInstanceOf(Date);
  });

  test('TC-036, TC-363, TC-364: dates in an impossible order are rejected', async () => {
    const bad = [
      term({ name: 'Summer 2031', teachingEnd: '2031-05-01', teachingStart: '2031-06-05', termStart: '2031-06-01', termEnd: '2031-09-30', advisingDeadline: '2031-06-20', scheduleSwapDeadline: '2031-06-25' }),
      term({ name: 'Summer 2032', termStart: '2032-06-01', termEnd: '2032-09-30', teachingStart: '2032-06-05', teachingEnd: '2032-08-20', advisingDeadline: '2033-01-01', scheduleSwapDeadline: '2032-06-25' }),
      term({ name: 'Summer 2034', termStart: '2034-06-01', termEnd: '2034-09-30', teachingStart: '2034-06-05', teachingEnd: '2034-08-20', advisingDeadline: '2034-06-20', scheduleSwapDeadline: '2034-12-25' }),
    ];
    for (const body of bad) {
      const res = await api.post('/api/terms', admin, body);
      expect(res.status).toBe(400);
      expect(await model('AcademicTerm').countDocuments({ name: body.name })).toBe(0);
    }
  });

  test('TC-365: a second term with the same name is a 409', async () => {
    expect((await api.post('/api/terms', admin, term({ name: 'Winter 2026' }))).status).toBe(409);
  });

  test('TC-037: updating the dates stores them', async () => {
    const saved = await model('AcademicTerm').findOne({ name: 'Summer 2030' });
    const res = await api.put(`/api/terms/${saved._id}`, admin, { advisingDeadline: '2030-06-22', name: 'Summer 2030' });
    expect(res.status).toBe(200);
    expect((await model('AcademicTerm').findById(saved._id)).advisingDeadline.toISOString().slice(0, 10)).toBe('2030-06-22');
  });

  test('the active term endpoint returns the ACTIVE term', async () => {
    const res = await api.get('/api/terms/active', admin);
    expect(res.body.data.name).toBe('Winter 2026');
  });
});

describe('Req 52: an advisor opens an advising student profile', () => {
  test('an advisor gets the profile of an advising student, not of a normal student; students and unknown ids are refused', async () => {
    const mina = await tokenFor(A.advisorMina.email);
    const ok = await api.get('/api/advisors/students/67-10001/profile', mina);
    expect(ok.status).toBe(200);
    expect(ok.body.data.studentId).toBe('67-10001');
    expect((await api.get('/api/advisors/students/70-20001/profile', mina)).status).toBe(403);
    expect((await api.get('/api/advisors/students/00-00000/profile', mina)).status).toBe(404);
    expect((await api.get('/api/advisors/students/67-10001/profile', await tokenFor(A.ahmed.email))).status).toBe(403);
  });
});
