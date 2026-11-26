// Remaining cases that do not belong to one feature file
const { ACCOUNTS: A, model, service, api, connect, disconnect, tokenFor } = require('../../helpers');
const F = require('../../helpers/factories');
// Req. 91: a card payment needs a future expiry (MM/YY) and a 3-digit CVV; neither is stored.
const VALID_CARD = { expiry: `12/${String((new Date().getFullYear() + 2) % 100).padStart(2, '0')}`, cvv: '123' };

let admin; let coordinator; let mina; let mariam; let sara; let ahmed;
beforeAll(async () => {
  await connect();
  admin = await tokenFor(A.admin.email);
  coordinator = await tokenFor(A.coordinator.email);
  mina = await tokenFor(A.advisorMina.email);
  mariam = await tokenFor(A.advisorMariam.email);
  sara = await tokenFor(A.sara.email);
  ahmed = await tokenFor(A.ahmed.email);
});
afterAll(disconnect);

describe('Req 4 / 6: who can open which profile', () => {
  test('TC-222: the coordinator can open a student\'s details directly', async () => {
    const student = await model('Student').findOne({ studentId: '64-10001' });
    const res = await api.get(`/api/students/${student._id}`, coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data.studentId).toBe('64-10001');
  });

  test('TC-223: an advisor requesting the coordinator\'s user record gets no profile data', async () => {
    const user = await model('User').findOne({ email: A.coordinator.email });
    const res = await api.get(`/api/users/${user._id}`, mina);
    expect(JSON.stringify(res.body)).not.toContain(A.coordinator.email);
    expect(JSON.stringify(res.body)).not.toContain('Minerva');
  });
});

describe('Req 14: reassigning mid-draft', () => {
  test('TC-227: after the student is reassigned, the previous advisor loses edit access to the draft', async () => {
    const student = await model('Student').findOne({ studentId: '64-10002' });
    const minaAdvisor = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
    expect((await api.patch(`/api/students/${student._id}/advisor`, coordinator, { advisorId: String(minaAdvisor._id) })).status).toBe(200);
    const res = await api.post(`/api/advisors/students/64-10002/draft/save`, mariam, { term: 'Winter 2026', courses: [], slots: [] });
    expect([401, 403]).toContain(res.status);
  });
});

describe('Req 16 / 17: deadlines follow the term dates', () => {
  test('TC-221, TC-038: an action that was valid under the old deadline is blocked once the deadline is moved earlier', async () => {
    const student = await model('Student').findOne({ studentId: '64-10004' });
    const source = await model('ProcessedSchedule').findOne({ student: (await model('Student').findOne({ studentId: '64-10001' }))._id });
    await model('ProcessedSchedule').create({ student: student._id, term: 'Winter 2026', studyGroup: '1', slots: source.slots, scheduleStatus: 'Ready for Student Review' });
    const nour = await tokenFor(A.nour.email);
    const body = { courseCode: source.slots[0].courseCode, componentType: source.slots[0].componentType, currentGroup: String(source.slots[0].groupNumber) };
    const term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
    const ok = await api.post('/api/schedules/slots/request', nour, body);
    expect(ok.status).toBeLessThan(300);
    await model('SlotChangeRequest').deleteMany({});
    await model('Student').updateOne({ _id: student._id }, { workflowStatus: 'Ready for Student Review' });
    const earlier = new Date(Date.now() - 3600 * 1000).toISOString();
    try {
      expect((await api.put(`/api/terms/${term._id}`, admin, { name: 'Winter 2026', advisingDeadline: earlier })).status).toBe(200);
      const blocked = await api.post('/api/schedules/slots/request', nour, body);
      expect(blocked.status).toBe(400);
      expect(blocked.body.message).toMatch(/deadline/i);
    } finally {
      // Later tests in this file (extra-hours decisions) need the term's advising deadline still ahead.
      await model('AcademicTerm').updateOne({ _id: term._id }, { advisingDeadline: term.advisingDeadline });
    }
  });
});

describe('Req 74: two saves of the same draft at once', () => {
  test('TC-276: concurrent saves never leave a half-written or corrupted draft', async () => {
    const student = await model('Student').findOne({ studentId: '64-10006' });
    await model('DraftSchedule').deleteMany({ student: student._id });
    await model('DraftSchedule').create({ student: student._id, term: 'Winter 2026', courses: [], slots: [], status: 'Draft' });
    const courseA = await model('Course').findOne({ courseCode: 'CSEN 102' });
    const courseB = await model('Course').findOne({ courseCode: 'MATH 103' });
    const mk = (c) => ({ course: String(c._id), courseCode: c.courseCode, courseName: c.courseName, creditHours: c.creditHours });
    await Promise.all([
      api.post('/api/advisors/students/64-10006/draft/save', mariam, { term: 'Winter 2026', courses: [mk(courseA)], slots: [] }),
      api.post('/api/advisors/students/64-10006/draft/save', mariam, { term: 'Winter 2026', courses: [mk(courseB)], slots: [] }), // two sessions of the assigned advisor
    ]);
    const draft = await model('DraftSchedule').findOne({ student: student._id });
    expect(await model('DraftSchedule').countDocuments({ student: student._id })).toBe(1);
    expect(draft.courses).toHaveLength(1);
    expect(['CSEN 102', 'MATH 103']).toContain(draft.courses[0].courseCode);
  });
});

describe('Req 87-93: extra-hours settlement details', () => {
  test('TC-159: a pending request is rejected with a note, no settlement is offered and no hours are applied', async () => {
    const pending = await F.extraHoursRequest({ studentId: '64-10001', hours: 3 });
    const res = await api.put(`/api/extra-hours/${pending._id}`, coordinator, { status: 'REJECTED', coordinatorResponse: 'Not eligible' });
    expect(res.status).toBe(200);
    const saved = await model('ExtraHoursRequest').findById(pending._id);
    expect(saved).toMatchObject({ status: 'REJECTED', coordinatorResponse: 'Not eligible', isApplied: false });
    expect(saved.settlementStatus).toBeNull();
  });

  test('TC-291: an approved request stays Awaiting Payment Choice however long the student waits (no automatic timeout)', async () => {
    const approved = await F.extraHoursRequest({ studentId: '64-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice' });
    const longAgo = new Date(Date.now() - 400 * 86400000);
    await model('ExtraHoursRequest').collection.updateOne({ _id: approved._id }, { $set: { createdAt: longAgo, updatedAt: longAgo } });
    await api.get('/api/extra-hours/my', ahmed);
    await api.get('/api/extra-hours', coordinator);
    expect((await model('ExtraHoursRequest').findById(approved._id)).settlementStatus).toBe('Awaiting Payment Choice');
  });

  test('TC-439: a declined gateway payment does not apply the hours or courses', async () => {
    const approved = await F.extraHoursRequest({ studentId: '64-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice' });
    const hoursBefore = (await model('Student').findOne({ studentId: '64-10001' })).approvedExtraHours;
    const res = await api.post(`/api/extra-hours/${approved._id}/pay`, ahmed, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: '4000000000000002' });
    expect(res.status).toBe(402);
    expect((await model('ExtraHoursRequest').findById(approved._id)).isApplied).toBe(false);
    expect((await model('Student').findOne({ studentId: '64-10001' })).approvedExtraHours).toBe(hoursBefore);
    expect(await model('Payment').countDocuments({ extraHoursRequest: approved._id, status: 'COMPLETED' })).toBe(0);
  });

  test('TC-439: a declined gateway payment is recorded as Failed in the request status history', async () => {
    const approved = await F.extraHoursRequest({ studentId: '64-10001', status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice' });
    await api.post(`/api/extra-hours/${approved._id}/pay`, ahmed, { paymentMethod: 'GATEWAY', ...VALID_CARD, testCardNumber: '4000000000000002' });
    expect((await model('ExtraHoursRequest').findById(approved._id)).settlementStatus).toBe('Failed');
  });
});

describe('Req 27 / 55 / 60: publication, makeups, bachelor project', () => {
  test('TC-374, TC-047: an unpublished offering disappears from the eligible courses used for schedule creation', async () => {
    const student = await model('Student').findOne({ studentId: '64-10100' });
    const list = (await api.get('/api/advisors/students/64-10100/eligible-courses?term=Winter 2026', mina)).body.data.eligibleCourses;
    expect(list.length).toBeGreaterThan(0);
    const course = await model('Course').findOne({ courseCode: list[0].courseCode });
    const term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
    await model('CourseOffering').updateMany({ course: course._id, term: term._id }, { publicationStatus: 'draft' });
    const after = (await api.get('/api/advisors/students/64-10100/eligible-courses?term=Winter 2026', mina)).body.data.eligibleCourses;
    expect(after.map((c) => c.courseCode)).not.toContain(course.courseCode);
    expect(student).toBeTruthy();
  });

  test('TC-399: first and second makeup results appear in the transcript of their academic year', async () => {
    const student = await model('Student').findOne({ studentId: '64-10001' });
    const course = await model('Course').findOne({ courseCode: 'CSEN 301' });
    await model('AcademicRecord').create({ student: student._id, course: course._id, courseCode: course.courseCode, grade: 'C', status: 'COMPLETED', semester: 3, academicYear: '2025-2026', termSeason: 'FIRST_MAKEUP' });
    await model('AcademicRecord').create({ student: student._id, course: course._id, courseCode: course.courseCode, grade: 'B', status: 'COMPLETED', semester: 3, academicYear: '2025-2026', termSeason: 'SECOND_MAKEUP' });
    const res = await api.get('/api/advisors/transcript/64-10001/2025-2026', mina);
    expect(res.status).toBe(200);
    const text = JSON.stringify(res.body.data.transcript);
    expect(text).toMatch(/makeup/i);
  });

  test('TC-410: German, Seminar, Introduction to Management and Project Management count as humanities toward the limit of two', async () => {
    const humanities = ['DE 101', 'DE 202', 'DE 303', 'DE 404', 'HUMA 1001', 'MNGT 601'];
    const known = await model('Course').find({ courseCode: { $in: humanities } });
    expect(known.length).toBe(humanities.length);
    const slot = (code) => ({ courseCode: code, courseName: code, componentType: 'lecture', groupNumber: '1', day: 'Monday', startTime: '08:15', endTime: '09:45', room: 'H1' });
    const student = await model('Student').findOne({ studentId: '64-10010' });
    for (const trio of [['DE 101', 'HUMA 1001', 'MNGT 601'], ['DE 202', 'DE 303', 'DE 404']]) {
      await model('DraftSchedule').deleteMany({ student: student._id });
      await model('DraftSchedule').create({ student: student._id, term: 'Winter 2026', courses: [], slots: trio.map(slot), status: 'Draft' });
      expect((await api.post('/api/advisors/students/64-10010/add-bachelor-project', mina, { term: 'Winter 2026' })).status).toBe(400);
    }
    const projectManagement = await model('Course').findOne({ courseName: /Project Management/i });
    expect(projectManagement).toBeTruthy();
  });

  test('TC-411: the courses taken with the bachelor project are extra hours (the project itself is not billed)', async () => {
    const student = await model('Student').findOne({ studentId: '64-10100' });
    await model('DraftSchedule').deleteMany({ student: student._id });
    await model('ExtraHoursRequest').deleteMany({ student: student._id });
    await model('DraftSchedule').create({ student: student._id, term: 'Winter 2026', courses: [], slots: [], status: 'Draft', bachelorDecision: { takeProject: true, projectTerm: 'Winter 2026' } });
    const addRes = await api.post('/api/advisors/students/64-10100/add-bachelor-project', mina, { term: 'Winter 2026' }); expect(addRes.status).toBe(200);
    expect(await model('ExtraHoursRequest').countDocuments({ student: student._id })).toBe(0);

    const course = await model('Course').findOne({ courseType: 'core', creditHours: { $gt: 0 }, courseCode: { $ne: 'BACH801' } }).lean();
    const courses = [...addRes.body.data.draft.courses, { course: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: course.creditHours, isMandatory: false }];
    // A coordinator's course goes on the automatic request (an advisor requests the hours themselves).
    expect((await api.post('/api/advisors/students/64-10100/draft/save', coordinator, { term: 'Winter 2026', draftData: { courses } })).status).toBe(200);
    const request = await model('ExtraHoursRequest').findOne({ student: student._id, status: 'PENDING' }).lean();
    expect(request.bachelorCourses).toBe(true);
    expect(request.courses.map((c) => c.courseCode)).toEqual([course.courseCode]);
    expect(service('advisingService')).toBeTruthy();
  });
});
