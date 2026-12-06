// DB-01..DB-07 (seed content) and X-01..X-10 (cross-cutting security and robustness checks)
const fs = require('fs');
const os = require('os');
const path = require('path');
const jwt = require('jsonwebtoken');
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor, getApp, request, bearer } = require('../../helpers');
const curriculum = require('../../data/curriculum.json');

beforeAll(connect);
afterAll(disconnect);

describe('Seeding checks (DB-01 .. DB-07)', () => {
  test('DB-01: every advising student has ID, name, GPA, faculty MET, major CS/DMET, standing and enrollment status', async () => {
    const students = await model('Student').find({ studentType: 'ADVISING' }).populate('user');
    expect(students).toHaveLength(16);
    for (const s of students) {
      expect(s.studentId).toMatch(/^\d{2}-\d{5}$/);
      expect(s.user.fullName).toBeTruthy();
      expect(typeof s.gpa).toBe('number');
      expect(s.faculty).toBe('MET');
      expect(['CS', 'DMET']).toContain(s.major);
      expect(['PROBATION', 'GOOD_ACADEMIC_STANDING']).toContain(s.academicStanding);
      expect(['ACTIVE', 'INACTIVE']).toContain(s.enrollmentStatus);
    }
  });

  const mismatches = async () => {
    const courses = Object.fromEntries((await model('Course').find({})).map((c) => [c.courseCode, c]));
    const norm = (list) => (list || []).map((code) => code.replace(/\s+/g, '').toUpperCase()).sort().join('|');
    const out = [];
    for (const row of curriculum) {
      const c = courses[row.code];
      if (!c) { out.push(`${row.code}: missing`); continue; }
      if ([c.lectureHours, c.tutorialHours, c.labHours].join() !== [row.lecture, row.tutorial, row.lab].join()) out.push(`${row.code}: hours`);
      if (c.creditHours !== (row.total || row.lecture + row.tutorial + row.lab)) out.push(`${row.code}: credit hours`);
      if (norm(c.prerequisites) !== norm(row.prerequisites)) out.push(`${row.code}: prerequisites`);
    }
    return out;
  };

  test('DB-02: every course of the curriculum sheet is in the catalogue', async () => {
    expect((await mismatches()).filter((m) => m.endsWith('missing'))).toEqual([]);
  });

  test('DB-07: hours, credit hours and prerequisites match the sheet for every course', async () => {
    const english = /^(AS 102|SM 101|CPS 402|RPW 401|DE 101|DE 202|DE 303|DE 404):/;
    expect((await mismatches()).filter((m) => !english.test(m))).toEqual([]);
  });

  test('DB-07: the English (AS 102, SM 101, CPS 402, RPW 401) and German (DE 101-404) courses carry their contact hours (English: lecture; German: 4 tutorial hours) and prerequisite chain from the sheet', async () => {
    expect(await mismatches()).toEqual([]);
  });

  test('DB-03: exactly 10 electives', async () => {
    expect(await model('Course').countDocuments({ courseType: 'elective' })).toBe(10);
  });

  test('TC-547: normal students are seeded without a transcript; advising students keep theirs', async () => {
    const idsOf = async (studentType) => (await model('Student').find({ studentType })).map((s) => s._id);
    const normal = await idsOf('NORMAL');
    expect(normal).toHaveLength(15);
    expect(await model('AcademicRecord').countDocuments({ student: { $in: normal } })).toBe(0);
    expect(await model('AcademicRecord').countDocuments({ student: { $in: await idsOf('ADVISING') } })).toBeGreaterThan(0);
  });

  test('DB-04, DB-05, DB-06: 7 advisor accounts (6 active, 1 inactive), 1 coordinator, 1 administrator', async () => {
    expect(await model('User').countDocuments({ role: 'ADVISOR' })).toBe(7);
    expect(await model('User').countDocuments({ role: 'ADVISOR', status: 'ACTIVE' })).toBe(6);
    expect(await model('User').countDocuments({ role: 'COORDINATOR' })).toBe(1);
    expect(await model('User').countDocuments({ role: 'ADMINISTRATOR' })).toBe(1);
  });

  test('DB-07: the seeded GUC emails follow the domain rule for each role', async () => {
    for (const u of await model('User').find({})) {
      if (u.role === 'STUDENT') expect(u.email).toMatch(/@student\.guc\.edu\.eg$/);
      else expect(u.email).toMatch(/@guc\.edu\.eg$/);
    }
  });
});

describe('X-01: changing the student ID in a URL never exposes another student', () => {
  test('X-01: a student gets 403/404 on every student-scoped endpoint for another student', async () => {
    const sara = await tokenFor(A.sara.email);
    const other = await model('Student').findOne({ studentId: '67-10001' });
    const urls = [
      '/api/schedules/67-10001/weekly',
      '/api/schedules/67-10001/courses',
      '/api/advisors/academic-history/67-10001',
      '/api/advisors/transcript/67-10001/2025-2026',
      '/api/advisors/transcript/67-10001/2025-2026/pdf',
      '/api/wallet/history/67-10001',
      `/api/students/advising-details/${other._id}`,
    ];
    for (const url of urls) {
      const res = await api.get(url, sara);
      expect(res.status).toBe(403);
    }
    expect((await api.get('/api/schedules/67-10001/swap-eligible-groups', sara)).status).toBe(404);
  });

  test('X-01: another student\'s extra-hours request and graduation plan are not readable', async () => {
    const F = require('../../helpers/factories');
    const request1 = await F.extraHoursRequest({ studentId: '67-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice' });
    expect((await api.get(`/api/extra-hours/${request1._id}`, await tokenFor(A.sara.email))).status).toBe(403);
    expect((await api.get(`/api/extra-hours/${request1._id}/history`, await tokenFor(A.sara.email))).status).toBe(403);
  });
});

describe('X-06 / X-07 / X-09 / X-10: robustness', () => {
  test('X-06: an expired token is rejected (the client must sign in again) and does nothing', async () => {
    const user = await model('User').findOne({ email: A.ahmed.email });
    const expired = jwt.sign({ id: String(user._id), role: 'STUDENT' }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await api.get('/api/auth/me', expired);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/expired|invalid/i);
  });

  test('X-07: a large CSV import (3,000 rows) is imported in full', async () => {
    const header = 'courseCode,courseName,creditHours,courseType,faculty,major,recommendedSemesters,offeringSeason,prerequisites';
    const rows = Array.from({ length: 3000 }, (_, i) => `BIG ${1000 + i},Big course ${i},2,elective,MET,CS,3,Winter,`);
    const file = path.join(os.tmpdir(), `big-${Date.now()}.csv`);
    fs.writeFileSync(file, [header, ...rows].join('\n'));
    const res = await request(getApp()).post('/api/courses/import-csv').set(bearer(await tokenFor(A.admin.email))).attach('file', file);
    expect(res.status).toBe(201);
    expect(await model('Course').countDocuments({ courseCode: /^BIG / })).toBe(3000);
  });

  test('X-09: each user receives only their own notifications', async () => {
    const make = async (email) => model('Notification').create({ userId: (await model('User').findOne({ email }))._id, type: 'SCHEDULE', title: `For ${email}`, message: 'm' });
    await make(A.ahmed.email);
    await make(A.sara.email);
    const mine = await api.get('/api/notifications', await tokenFor(A.ahmed.email));
    const text = JSON.stringify(mine.body);
    expect(text).toContain(`For ${A.ahmed.email}`);
    expect(text).not.toContain(`For ${A.sara.email}`);
  });

  test('X-10: audit entries are never changed or removed by any endpoint', async () => {
    const before = await model('ActivityLog').countDocuments({});
    const entry = await model('ActivityLog').findOne({});
    const coordinator = await tokenFor(A.coordinator.email);
    for (const method of ['put', 'patch', 'del']) await api[method](`/api/activity/${entry._id}`, coordinator, {});
    expect(await model('ActivityLog').countDocuments({})).toBe(before);
  });

  test('X-05: a double click on "process" or "refund" never produces two history entries', async () => {
    const mina = await tokenFor(A.advisorMina.email);
    const student = await model('Student').findOne({ studentId: '64-10003' });
    const results = await Promise.all([
      api.post('/api/advisors/students/64-10003/draft/process', mina, { term: 'Winter 2026' }),
      api.post('/api/advisors/students/64-10003/draft/process', mina, { term: 'Winter 2026' }),
    ]);
    expect(results.filter((r) => r.status === 200).length).toBeLessThanOrEqual(1);
    expect(await model('ActivityLog').countDocuments({ studentId: student._id, action: 'PROCESSED' })).toBeLessThanOrEqual(1);
  });
});
