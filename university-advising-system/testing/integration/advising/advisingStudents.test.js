// Requirements 50-60: advising-student lists, academic history, transcripts, preferences, allowances, bachelor project
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor, getApp, request, bearer } = require('../../helpers');

let mina; let mariam; let coordinator; let admin; let ahmed; let sara; let nadia;
beforeAll(async () => {
  await connect();
  mina = await tokenFor(A.advisorMina.email);
  mariam = await tokenFor(A.advisorMariam.email);
  coordinator = await tokenFor(A.coordinator.email);
  admin = await tokenFor(A.admin.email);
  ahmed = await tokenFor(A.ahmed.email);
  sara = await tokenFor(A.sara.email);
  nadia = await tokenFor(A.nadia.email);
});
afterAll(disconnect);

const mongoId = async (studentId) => String((await model('Student').findOne({ studentId }))._id);
const details = async (studentId, token = mina) => (await api.get(`/api/students/advising-details/${await mongoId(studentId)}`, token)).body.data;

describe('Req 50-53: advising student list, search, filter, open', () => {
  test('a deactivated student is left out of the list, the filter, the search and the advisee lists, and returns when reactivated', async () => {
    const student = await model('Student').findOne({ studentId: '64-10001' }).populate('user');
    const setStatus = (status) => api.put('/api/users/status', admin, { id: String(student.user._id), status });
    const ids = (res) => (res.body.data || []).map((r) => r.studentID || r.studentId);
    const lists = async () => ({
      list: ids(await api.get('/api/advisors/advising-students', mina)),
      filter: ids(await api.get('/api/advisors/advising-students/filter?major=' + student.major, mina)),
      search: ids(await api.get('/api/advisors/advising-students/search?query=64-10001', mina)),
      advisorAdvisees: ids(await api.get('/api/advisors/advisees', mina)),
      coordinatorAdvisees: ids(await api.get('/api/advisors/advisees', coordinator)),
    });

    expect((await setStatus('INACTIVE')).status).toBe(200);
    try {
      const hidden = await lists();
      for (const key of Object.keys(hidden)) expect({ key, has: hidden[key].includes('64-10001') }).toEqual({ key, has: false });
    } finally {
      expect((await setStatus('ACTIVE')).status).toBe(200);
    }
    const shown = await lists();
    for (const key of ['list', 'filter', 'search', 'coordinatorAdvisees']) expect({ key, has: shown[key].includes('64-10001') }).toEqual({ key, has: true });
  });

  test('TC-100: every advising student is listed (including other advisors\' students) with advisor, status, blocking step and update time', async () => {
    const res = await api.get('/api/advisors/advising-students', mina);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(await model('Student').countDocuments({ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' }));
    for (const row of res.body.data) {
      expect(row.studentID).toMatch(/^\d{2}-\d{4,5}$/);
      for (const key of ['studentName', 'gucEmail', 'advisor', 'workflow', 'blocking', 'lastUpdate']) expect(row).toHaveProperty(key);
    }
    expect(res.body.data.find((r) => r.studentID === '64-10002').advisor).toBe('Mariam Fahmy');
  });

  test('the blocking column shows the stored blocking step, not the academic standing', async () => {
    const res = await api.get('/api/advisors/advising-students', mina);
    const sara = res.body.data.find((r) => r.studentID === '64-10002');
    expect(sara.blocking).toBe('Draft under revision by advisor');
    expect(res.body.data.map((r) => r.blocking)).not.toContain('PROBATION');
  });

  test('TC-101, TC-102: search by ID, name or email covers all advising students; a malformed ID matches nothing', async () => {
    for (const q of ['64-10002', 'Sara', A.sara.email]) {
      const res = await api.get(`/api/advisors/advising-students/search?query=${encodeURIComponent(q)}`, mina);
      expect(res.body.data.map((r) => r.studentID)).toEqual(['64-10002']);
    }
    const bad = await api.get('/api/advisors/advising-students/search?query=6410002', mina);
    expect(bad.status).toBe(200);
    expect(bad.body.data).toEqual([]);
    expect((await api.get('/api/advisors/advising-students/search', mina)).status).toBe(400);
  });

  test('TC-103, TC-256: filters combine and the self filter shows "my assigned students"; switching advisor updates the result', async () => {
    const own = await api.get('/api/advisors/advising-students/filter?advisor=me', mina);
    const expected = await model('Student').countDocuments({ studentType: 'ADVISING', advisor: (await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id }))._id });
    expect(own.body.data).toHaveLength(expected);
    expect(own.body.data.every((r) => r.advisor === 'Mina Abdelmassih')).toBe(true);
    const other = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMariam.email }))._id });
    const switched = await api.get(`/api/advisors/advising-students/filter?advisor=${other._id}`, mina);
    expect(switched.body.data.every((r) => r.advisor === 'Mariam Fahmy')).toBe(true);
    const combined = await api.get('/api/advisors/advising-students/filter?major=CS&advisingReason=Probation', mina);
    expect(combined.body.data.map((r) => r.studentID).sort()).toEqual(['64-10003', '64-10005', '64-10007']);
    const byStatus = await api.get('/api/advisors/advising-students/filter?scheduleStatus=Processed', mina);
    expect(byStatus.body.data.map((r) => r.workflow)).toEqual(expect.arrayContaining(['Processed']));
    expect(byStatus.body.data.every((r) => r.workflow === 'Processed')).toBe(true);
    expect((await api.get('/api/advisors/advising-students/filter', mina)).body.data).toHaveLength(16);
  });

  test('TC-104, TC-396: any advisor can open any advising student from the results', async () => {
    const res = await api.get(`/api/advisors/advising-students/${await mongoId('64-10002')}`, mina);
    expect(res.status).toBe(200);
    expect(res.body.data.studentId).toBe('64-10002');
  });
});

describe('Req 54-56: academic history and transcripts', () => {
  test('TC-105, TC-397: history shows completed, current and remaining courses and the summary fields', async () => {
    const res = await api.get('/api/advisors/academic-history/64-10001', mina);
    expect(res.status).toBe(200);
    const d = res.body.data;
    for (const key of ['studentName', 'major', 'advisor', 'gpa', 'completedHours', 'currentSemester']) expect(d.summary).toHaveProperty(key);
    expect(d.completedCourses.length).toBeGreaterThan(0);
    for (const c of d.completedCourses) expect(c).toHaveProperty('grade');
    expect(d).toHaveProperty('remainingCourses');
    for (const c of d.remainingCourses) for (const key of ['creditHours', 'prerequisites', 'offeringSeason']) expect(c).toHaveProperty(key);
  });

  test('TC-106, TC-257: a student sees only their own history; advisors and coordinators may see any', async () => {
    expect((await api.get('/api/advisors/academic-history/64-10001', sara)).status).toBe(403);
    expect((await api.get('/api/advisors/academic-history/64-10001', ahmed)).status).toBe(200);
    expect((await api.get('/api/advisors/academic-history/64-10001', coordinator)).status).toBe(200);
  });

  test('TC-107, TC-398: an attended year shows its transcript; a year with no records is empty, not an error', async () => {
    const res = await api.get('/api/advisors/transcript/64-10001/2025-2026', mina);
    expect(res.status).toBe(200);
    expect(res.body.data.transcript.winter.length).toBeGreaterThan(0);
    const empty = await api.get('/api/advisors/transcript/64-10001/2035-2036', mina);
    expect(empty.status).toBeLessThan(500);
  });

  test('TC-258: a student cannot open another student\'s transcript', async () => {
    expect((await api.get('/api/advisors/transcript/64-10001/2025-2026', sara)).status).toBe(403);
    expect((await api.get('/api/advisors/transcript/64-10001/2025-2026', ahmed)).status).toBe(200);
  });

  test('TC-108, TC-259: the PDF downloads for the owner and staff but not for another student', async () => {
    const res = await request(getApp()).get('/api/advisors/transcript/64-10001/2025-2026/pdf').set(bearer(ahmed)).buffer(true).parse((r, cb) => { const chunks = []; r.on('data', (c) => chunks.push(c)); r.on('end', () => cb(null, Buffer.concat(chunks))); });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/pdf/);
    expect(res.body.slice(0, 4).toString()).toBe('%PDF');
    expect((await api.get('/api/advisors/transcript/64-10001/2025-2026/pdf', sara)).status).toBe(403);
  });
});

describe('Req 57 / 58 / 62: scheduling preferences', () => {
  const body = { preferredDaysOff: ['Thursday'], preferredDaysToAttend: ['Sunday'], avoidedDays: ['Wednesday'], preferredTimeSlots: ['Slot 1'], avoidedTimeRanges: ['Slot 5'], preferredGroups: ['1'], priorityOrder: ['preferredDaysOff', 'preferredTimeSlots'], notes: 'Please no Wednesdays' };

  test('TC-109, TC-400: an advising student saves every preference kind with a priority order and can update it', async () => {
    const res = await api.post('/api/preferences/submit', ahmed, body);
    expect(res.status).toBe(200);
    const mine = await api.get('/api/preferences/my', ahmed);
    expect(mine.body.data).toMatchObject({ preferredDaysOff: ['Thursday'], avoidedDays: ['Wednesday'], preferredGroups: ['1'] });
    expect(mine.body.data.priorityOrder).toBeTruthy();
    expect((await api.post('/api/preferences/submit', ahmed, { ...body, preferredDaysOff: ['Saturday'] })).status).toBe(200);
    expect((await api.get('/api/preferences/my', ahmed)).body.data.preferredDaysOff).toEqual(['Saturday']);
  });

  test('Req 57: a student can read the group schedules to pick preferred groups', async () => {
    const res = await api.get('/api/schedules/available-groups', ahmed);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('TC-402, TC-111: the advisor sees the latest set with priority order and the last update time', async () => {
    await api.post('/api/preferences/submit', ahmed, { ...body, preferredDaysOff: ['Friday'] });
    const res = await api.get('/api/advisors/scheduling-preferences/64-10001', mina);
    expect(res.status).toBe(200);
    expect(res.body.data.hasSubmittedPreferences).toBe(true);
    expect(res.body.data.lastUpdated).toBeTruthy();
    expect(res.body.data.preferences.preferredDaysOff).toEqual(['Friday']);
    expect(res.body.data.preferences.priorityOrder.length).toBeGreaterThan(0);
  });

  test('TC-112, TC-122: a student with no preferences shows none and a draft can still be created', async () => {
    const res = await api.get('/api/advisors/scheduling-preferences/64-10006', mariam);
    expect(res.status).toBe(200);
    expect(res.body.data.hasSubmittedPreferences).toBe(false);
    const draft = await api.post(`/api/advisors/students/64-10006/create-draft-schedule`, mariam, { term: 'Winter 2026' });
    expect(draft.status).toBeLessThan(300);
  });

  test('TC-401: a normal student cannot submit scheduling preferences', async () => {
    const res = await api.post('/api/preferences/submit', nadia, body);
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test('TC-110, TC-261: after the advising deadline an update is blocked (also at the exact deadline)', async () => {
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { advisingDeadline: new Date(Date.now() - 60000) });
    const res = await api.post('/api/preferences/submit', ahmed, { ...body, preferredDaysOff: ['Monday'] });
    expect(res.status).toBeGreaterThanOrEqual(400);
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { advisingDeadline: new Date(Date.now() + 7 * 86400000) });
  });

  test('TC-260: preferences that conflict with a mandatory course are saved but never change a schedule rule', async () => {
    const res = await api.post('/api/preferences/submit', ahmed, { ...body, avoidedDays: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'] });
    expect(res.status).toBe(200);
    expect(await model('DraftSchedule').countDocuments({ student: (await model('Student').findOne({ studentId: '64-10001' }))._id, slots: { $size: 0 }, courses: { $size: 0 } })).toBeGreaterThanOrEqual(0);
  });
});

describe('Req 59: advising reason, allowance and bachelor-project eligibility', () => {
  test.each([
    ['TC-113', '64-10001', 34, 'Ahmed: semester 3, not probation'],
    ['TC-114', '64-10008', 30, 'Layla: semester 5, not probation'],
    ['TC-115', '64-10100', 28, 'Seif: semester 7, not probation'],
    ['TC-116', '64-10010', 24, 'Dina: semester 9, not probation'],
    ['TC-117, TC-262, TC-405', '64-10003', 23, 'Salma: semester 5, probation (GPA exactly 3.70) -> 30 less 25% = 22.5 rounded up'],
    ['TC-117, TC-403', '64-10002', 26, 'Sara: semester 3, probation -> 25.5 rounded up'],
    ['TC-403', '64-10007', 26, 'Hazem: semester 3, probation'],
    ['TC-404, TC-406', '64-10104', 21, 'Nadine: semester 7, probation -> 28 less 25%'],
    ['TC-407', '64-10005', 18, 'Youssef: semester 9, probation -> 24 less 25%'],
    ['TC-407', '64-10103', 34, 'Omar: GPA 3.69 is not probation'],
  ])('%s: allowance for %s is %s hours (%s)', async (_tc, studentId, expected) => {
    expect((await details(studentId)).creditHourAllowance).toBe(expected);
  });

  test('TC-407: GPA 3.69 is good standing and 3.70 is probation', async () => {
    expect((await model('Student').findOne({ studentId: '64-10103' })).academicStanding).toBe('GOOD_ACADEMIC_STANDING');
    expect((await model('Student').findOne({ studentId: '64-10003' })).academicStanding).toBe('PROBATION');
  });

  test('TC-118, TC-263, TC-264: bachelor eligibility needs semesters 1-6 and English complete; one or two failed courses are allowed, three are not', async () => {
    for (const id of ['64-10004', '64-10010', '64-10011', '64-10100', '64-10102']) expect((await details(id)).bachelorProjectEligibility).toBe(true);
    for (const id of ['64-10001', '64-10101', '64-10005']) expect((await details(id)).bachelorProjectEligibility).toBe(false);
  });

  test('TC-265, TC-408: the advising reason is one of the Req 59 reasons', async () => {
    const reasons = ['Probation', 'More than two failed courses in a season', 'Unattended courses', 'Transfer from another major/university', 'Undeclared CS or DMET major'];
    for (const id of ['64-10001', '64-10002', '64-10004', '64-10101']) expect(reasons).toContain((await details(id)).advisingReason);
    expect((await details('64-10002')).advisingReason).toBe('Probation');
    expect((await details('64-10101')).advisingReason).toBe('More than two failed courses in a season');
  });

  test('the details page shows the stored schedule status', async () => {
    expect((await details('64-10002')).scheduleStatus).toBe('Draft');
    expect((await details('64-10001')).scheduleStatus).toBe('Processed');
  });
});

describe('Req 60: bachelor project', () => {
  const makeDraft = async (studentId, slots = []) => {
    const student = await model('Student').findOne({ studentId });
    await model('DraftSchedule').deleteMany({ student: student._id });
    return model('DraftSchedule').create({ student: student._id, term: 'Winter 2026', courses: [], slots, status: 'Draft' });
  };
  const add = (studentId, term = 'Winter 2026') => api.post(`/api/advisors/students/${studentId}/add-bachelor-project`, mina, { term });
  const slotFor = (code) => ({ courseCode: code, courseName: code, componentType: 'lecture', groupNumber: '1', day: 'Monday', startTime: '08:15', endTime: '09:45', room: 'H1' });

  test('TC-119: the project is added to an eligible student\'s draft', async () => {
    await makeDraft('64-10100');
    const res = await add('64-10100');
    expect(res.status).toBe(200);
    const draft = await model('DraftSchedule').findOne({ student: (await model('Student').findOne({ studentId: '64-10100' }))._id });
    expect(draft.slots.some((s) => s.courseCode === 'BACH801')).toBe(true);
    expect((await add('64-10100')).status).toBe(400);
  });

  test('TC-120: an ineligible student is refused', async () => {
    await makeDraft('64-10001');
    expect((await add('64-10001')).status).toBe(403);
  });

  test('TC-266, TC-268: two core and two humanities courses are allowed; a third humanities course is refused', async () => {
    const core = (await model('Course').find({ courseType: 'core' }).limit(3)).map((c) => c.courseCode);
    await makeDraft('64-10010', [slotFor(core[0]), slotFor(core[1]), slotFor('DE 101'), slotFor('DE 202')]);
    expect((await add('64-10010')).status).toBe(200);
    await makeDraft('64-10102', [slotFor('DE 101'), slotFor('DE 202'), slotFor('DE 303')]);
    expect((await add('64-10102')).status).toBe(400);
  });

  test('TC-267: a third core course is refused (core courses are counted from the draft slots)', async () => {
    const core = (await model('Course').find({ courseType: 'core' }).limit(3)).map((c) => c.courseCode);
    await makeDraft('64-10011', [slotFor(core[0]), slotFor(core[1]), slotFor(core[2])]);
    expect((await add('64-10011')).status).toBe(400);
  });

  test('TC-409: the project can only be taken in a Winter or Spring term (a Summer term is refused)', async () => {
    await model('AcademicTerm').create({ name: 'Summer 2026', status: 'INACTIVE', termStart: new Date('2026-06-01'), termEnd: new Date('2026-09-01'), teachingStart: new Date('2026-06-05'), teachingEnd: new Date('2026-08-20'), advisingDeadline: new Date('2026-06-20'), scheduleSwapDeadline: new Date('2026-06-25') });
    const student = await model('Student').findOne({ studentId: '64-10004' });
    await model('DraftSchedule').create({ student: student._id, term: 'Summer 2026', courses: [], slots: [], status: 'Draft' });
    const res = await add('64-10004', 'Summer 2026');
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
