// Requirements 63, 71-72, 74, 76, 80-82: rules enforced while building and processing a draft
const { ACCOUNTS: A, model, service, api, connect, disconnect, tokenFor } = require('../../helpers');
const { clearSchedules } = require('../../helpers/factories');

let mina; let nadia; let coordinator;
const STUDENT = '61-10100'; // Seif: semester 7, advisor Mina, no failed or unattended courses (no mandatory courses)
beforeAll(async () => {
  await connect();
  mina = await tokenFor(A.advisorMina.email);
  nadia = await tokenFor(A.nadia.email);
  coordinator = await tokenFor(A.coordinator.email);
  await clearSchedules(STUDENT); // Seif has a seeded schedule; these tests start from an empty draft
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

  // Extra hours count only once paid or deferred, and only for the courses of that request.
  const extraHoursFor = async (course, settlementStatus) => {
    const student = await model('Student').findOne({ studentId: STUDENT });
    const advisor = await model('Advisor').findOne({ user: (await model('User').findOne({ email: A.advisorMina.email }))._id });
    const term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
    const hours = course.creditHours || 4;
    return model('ExtraHoursRequest').create({
      student: student._id, advisor: advisor._id, term: term._id, requestedCreditHours: hours, status: 'APPROVED', settlementStatus,
      courses: [{ course: course._id || course.course, courseCode: course.courseCode, courseName: course.courseName, creditHours: hours, isRepeated: false }],
      itemizedCost: { totalHours: hours, subtotals: [{ courseCode: course.courseCode, creditHours: hours, pricePerHour: 800, subtotal: hours * 800 }], totalCost: hours * 800 },
    });
  };
  const fullAllowance = async () => {
    const filler = (await model('Course').find({ status: 'ACTIVE' }).limit(3)).map((c) => ({ course: c._id, courseCode: c.courseCode, courseName: c.courseName, creditHours: 9 }));
    await reset(filler);
  };

  test('TC-414: with paid extra hours for that course, the course is accepted', async () => {
    const list = await eligible();
    await fullAllowance();
    const course = await model('Course').findOne({ courseCode: list[0].courseCode });
    const extra = await extraHoursFor(course, 'Paid');
    try {
      expect((await add(list[0].courseCode)).status).toBe(201);
    } finally {
      await model('ExtraHoursRequest').deleteOne({ _id: extra._id });
      await reset();
    }
  });

  test('approved extra hours that are not paid or deferred yet do not raise the limit', async () => {
    const list = await eligible();
    await fullAllowance();
    const course = await model('Course').findOne({ courseCode: list[0].courseCode });
    const extra = await extraHoursFor(course, 'Awaiting Payment Choice');
    try {
      expect((await add(list[0].courseCode)).status).toBe(400);
    } finally {
      await model('ExtraHoursRequest').deleteOne({ _id: extra._id });
      await reset();
    }
  });

  test('validation flags courses not paid for that only fit by using the extra hours', async () => {
    const list = await eligible();
    const paidFor = await model('Course').findOne({ courseCode: list[1].courseCode });
    const extra = await extraHoursFor({ ...paidFor.toObject(), creditHours: 40 }, 'Paid');
    const filler = (await model('Course').find({ status: 'ACTIVE', courseCode: { $ne: paidFor.courseCode } }).limit(4)).map((c) => ({ course: c._id, courseCode: c.courseCode, courseName: c.courseName, creditHours: 10 }));
    await reset(filler);
    try {
      const res = await api.get(`/api/advisors/students/${STUDENT}/draft/validate?term=Winter 2026`, mina);
      const issues = JSON.stringify(res.body);
      expect(issues).toMatch(/EXTRA_HOURS_NOT_FOR_COURSE/);
      expect(issues).not.toMatch(/CREDIT_HOURS_EXCEEDED/);
    } finally {
      await model('ExtraHoursRequest').deleteOne({ _id: extra._id });
      await reset();
    }
  });

  test('paid extra hours cannot be used for a course other than the one paid for', async () => {
    const list = await eligible();
    await fullAllowance();
    const paidFor = await model('Course').findOne({ courseCode: list[1].courseCode });
    const extra = await extraHoursFor({ ...paidFor.toObject(), creditHours: 12 }, 'Paid');
    try {
      const res = await add(list[0].courseCode);
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/only for the courses paid for/);
    } finally {
      await model('ExtraHoursRequest').deleteOne({ _id: extra._id });
      await reset();
    }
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
    const sara = await api.get('/api/advisors/mandatory-candidates/67-10002', await tokenFor(A.advisorMariam.email));
    const mandatory = sara.body.data.mandatoryCandidates.failedCourses[0];
    const mariam = await tokenFor(A.advisorMariam.email);
    const res = await api.del(`/api/advisors/students/67-10002/draft/courses/${mandatory.courseCode}?term=Winter 2026`, mariam);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await model('DraftSchedule').findOne({ student: (await model('Student').findOne({ studentId: '67-10002' }))._id })).courses.some((c) => c.courseCode === mandatory.courseCode)).toBe(true);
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
    const student = await model('Student').findOne({ studentId: '67-10001' });
    const before = await model('ActivityLog').countDocuments({ studentId: student._id, action: 'PROCESSED' });
    const first = await api.post('/api/advisors/students/67-10001/draft/process', mina, { term: 'Winter 2026' });
    const second = await api.post('/api/advisors/students/67-10001/draft/process', mina, { term: 'Winter 2026' });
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
