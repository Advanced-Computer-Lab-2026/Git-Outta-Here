// Requirements 122-126: pending-work data, schedule activity history, audit immutability
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let mina; let coordinator; let admin; let ahmed;
beforeAll(async () => {
  await connect();
  mina = await tokenFor(A.advisorMina.email);
  coordinator = await tokenFor(A.coordinator.email);
  admin = await tokenFor(A.admin.email);
  ahmed = await tokenFor(A.ahmed.email);
});
afterAll(disconnect);

describe('Req 122: pending-work data (the dashboard is built from the student and request lists)', () => {
  test('TC-210: every student carries type, advisor, system-derived workflow status and blocking step', async () => {
    const res = await api.get('/api/students', coordinator);
    expect(res.status).toBe(200);
    for (const row of res.body.data) {
      for (const key of ['studentType', 'advisor', 'workflowStatus', 'blockingStep']) expect(row).toHaveProperty(key);
    }
    const types = new Set(res.body.data.map((r) => r.studentType));
    expect([...types].sort()).toEqual(['ADVISING', 'NORMAL']);
    const withRequests = await api.get('/api/extra-hours', coordinator);
    expect(withRequests.status).toBe(200);
  });

  test('TC-336: an advisor cannot overwrite a workflow status by hand', async () => {
    const student = await model('Student').findOne({ studentId: '67-10002' });
    const before = student.workflowStatus;
    await api.put(`/api/students/${student._id}`, mina, { workflowStatus: 'Processed' });
    await api.put(`/api/advisors/${student._id}`, mina, { workflowStatus: 'Processed' });
    expect((await model('Student').findById(student._id)).workflowStatus).toBe(before);
  });

  test('TC-462: an advisor cannot open the pending-work data (student list)', async () => {
    expect((await api.get('/api/students', mina)).status).toBe(403);
  });
});

describe('Req 123-125: schedule activity history', () => {
  let studentOne;
  beforeAll(async () => {
    studentOne = await model('Student').findOne({ studentId: '67-10001' });
    const processed = await model('ProcessedSchedule').findOne({ student: studentOne._id });
    await model('DraftSchedule').create({ student: studentOne._id, term: 'Winter 2026', courses: [], slots: processed.slots, status: 'Processed', version: 1 });
    const reopen = await api.post('/api/advisors/students/67-10001/draft/reopen', mina, { term: 'Winter 2026', reason: 'Wrong group assigned' });
    expect(reopen.status).toBe(200);
  });

  test('TC-337, TC-211, TC-464: a reopen is recorded automatically with student, action, version, staff member, time and reason', async () => {
    const res = await api.get('/api/activity?action=REOPENED', coordinator);
    expect(res.status).toBe(200);
    const entry = res.body.data.find((e) => e.reopeningReason === 'Wrong group assigned');
    expect(entry).toBeTruthy();
    expect(entry.studentId.studentId).toBe('67-10001');
    expect(entry.action).toBe('REOPENED');
    expect(entry.scheduleVersion).toBeGreaterThan(1);
    expect(entry.userId).toMatchObject({ fullName: 'Mina Abdelmassih', email: A.advisorMina.email, role: 'ADVISOR' });
    expect(new Date(entry.actionDate).getTime()).toBeGreaterThan(Date.now() - 60000);
  });

  test('TC-338: from a student\'s advising details only that student\'s history is shown', async () => {
    const res = await api.get('/api/activity/student/67-10001', coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const e of res.body.data) expect(e.studentId.studentId).toBe('67-10001');
  });

  test('the processing and reopening history is closed to advisors and students on every route', async () => {
    const advisor = await tokenFor(A.advisorMina.email);
    const student = await tokenFor(A.ahmed.email);
    const entry = await model('ActivityLog').findOne({});
    const routes = [
      '/api/activity', `/api/activity/${entry._id}`, '/api/activity/student/67-10001',
      '/api/advisors/students/67-10001/activity', '/api/advisors/students/67-10001/history',
    ];
    for (const token of [advisor, student]) {
      for (const route of routes) expect({ route, status: (await api.get(route, token)).status }).toEqual({ route, status: 403 });
    }
    // The old student endpoints no longer exist (the path now matches the staff-only entry route).
    expect((await api.get('/api/activity/my-history', student)).status).toBe(403);
    expect((await api.get(`/api/activity/my-history/${entry._id}`, student)).status).toBe(404);
    for (const route of routes.slice(2)) expect((await api.get(route, coordinator)).status).toBe(200);
  });

  test('TC-543: no role can write a history entry by hand', async () => {
    const student = await model('Student').findOne({ studentId: '67-10001' });
    const before = await model('ActivityLog').countDocuments({});
    for (const token of [coordinator, admin, await tokenFor(A.advisorMina.email)]) {
      const res = await api.post('/api/activity', token, { studentId: String(student._id), action: 'PROCESSED', scheduleVersion: 1 });
      expect(res.status).toBe(404);
    }
    expect(await model('ActivityLog').countDocuments({})).toBe(before);
  });

  test('TC-339, TC-123: the global history covers all advising students and both administrator and coordinator can open it', async () => {
    for (const token of [coordinator, admin]) {
      const res = await api.get('/api/activity', token);
      expect(res.status).toBe(200);
      expect(new Set(res.body.data.map((e) => e.studentId.studentId)).size).toBeGreaterThan(1);
    }
  });

  test('TC-340, TC-124: a filter with no match is an empty list, not an error', async () => {
    const res = await api.get('/api/activity?action=REOPENED&startDate=2001-01-01T00:00:00Z&endDate=2001-01-02T00:00:00Z', coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  test('TC-341, TC-125: searching with a malformed staff email gives an empty list', async () => {
    const res = await api.get('/api/activity?search=not-an-email@@', coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  test('TC-125: search by student ID and by staff name', async () => {
    expect((await api.get('/api/activity?search=67-10001', coordinator)).body.data.length).toBeGreaterThan(0);
    expect((await api.get('/api/activity?search=Mina', coordinator)).body.data.length).toBeGreaterThan(0);
  });

  test('X-10: history entries cannot be edited or deleted through the API', async () => {
    const entry = await model('ActivityLog').findOne({});
    for (const method of ['put', 'patch', 'del']) {
      const res = await api[method](`/api/activity/${entry._id}`, coordinator, { action: 'PROCESSED' });
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
    expect((await model('ActivityLog').findById(entry._id)).action).toBe(entry.action);
  });

  test('TC-123: the history survives removal of the advisor who performed the action', async () => {
    const advisorUser = await model('User').findOne({ email: A.advisorMina.email });
    const advisor = await model('Advisor').findOne({ user: advisorUser._id });
    const before = await model('ActivityLog').countDocuments({ userId: advisorUser._id });
    expect((await api.del(`/api/advisors/${advisor._id}`, coordinator)).status).toBe(200);
    expect(await model('ActivityLog').countDocuments({ userId: advisorUser._id })).toBe(before);
    expect(ahmed).toBeTruthy();
  });
});
