// Requirements 16, 17, 62-82, 64-69, 96: what closes at the term's advising deadline
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');
const F = require('../../helpers/factories');

let coordinator; let mina; let term; let originalDeadline;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  mina = await tokenFor(A.advisorMina.email);
  term = await model('AcademicTerm').findOne({ status: 'ACTIVE' });
  originalDeadline = term.advisingDeadline;
});
afterAll(async () => {
  await model('AcademicTerm').updateOne({ _id: term._id }, { advisingDeadline: originalDeadline });
  await disconnect();
});

const closeAdvising = () => model('AcademicTerm').updateOne({ _id: term._id }, { advisingDeadline: new Date(Date.now() - 1000) });
const openAdvising = () => model('AcademicTerm').updateOne({ _id: term._id }, { advisingDeadline: originalDeadline });

describe('Reqs 16, 17, 62-82: the schedule builder closes at the advising deadline', () => {
  afterEach(openAdvising);

  test('TC-501: after the deadline every builder change (create draft, save, slots, process, reopen) is refused; reading still works', async () => {
    const student = await model('Student').findOne({ studentId: '64-10001' });
    const processedBefore = await model('ProcessedSchedule').findOne({ student: student._id, term: term.name }).lean();
    await closeAdvising();

    const base = '/api/advisors/students/64-10001';
    const refused = [
      await api.post(`${base}/create-draft-schedule`, coordinator, { term: term.name }),
      await api.post(`${base}/draft/save`, coordinator, { term: term.name, draftData: { courses: [], slots: [] } }),
      await api.del(`${base}/draft/all-slots`, coordinator),
      await api.post(`${base}/draft/process`, coordinator, { term: term.name }),
      await api.post(`${base}/draft/reopen`, mina, { term: term.name, reason: 'Late change' }),
    ];
    for (const res of refused) {
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/advising deadline/i);
    }

    // Nothing changed: the processed schedule is still processed.
    const processedAfter = await model('ProcessedSchedule').findOne({ student: student._id, term: term.name }).lean();
    expect(processedAfter?.scheduleStatus).toBe(processedBefore?.scheduleStatus);

    // Reading the draft is still allowed (the processed schedule stays viewable).
    expect((await api.get(`${base}/draft`, coordinator)).status).toBeLessThan(500);
  });

  test('TC-502: before the deadline the builder is open (the guard does not block it)', async () => {
    const res = await api.post('/api/advisors/students/64-10001/draft/reopen', coordinator, { term: term.name });
    // Refused for the missing reason, not for the deadline.
    expect(res.status).toBe(400);
    expect(res.body.message).not.toMatch(/advising deadline/i);
  });
});

describe('Reqs 16, 17, 64-69: pending removal requests expire at the advising deadline', () => {
  afterEach(openAdvising);

  test('TC-503: a pending removal request becomes EXPIRED, cannot be decided, and new requests are refused', async () => {
    const student = await model('Student').findOne({ studentId: '64-10002' });
    const course = await F.course();
    const pending = await model('MandatoryCourseRemovalRequest').create({
      student: student._id, course: course._id, advisor: student.advisor, reason: 'First makeup eligibility',
      status: 'PENDING', submittedAt: new Date(Date.now() - 60 * 60 * 1000),
    });
    try {
      await closeAdvising();

      const list = await api.get('/api/mandatory-courses/requests?status=EXPIRED', coordinator);
      expect(list.status).toBe(200);
      expect(list.body.data.items.map((r) => String(r.id))).toContain(String(pending._id));
      expect((await model('MandatoryCourseRemovalRequest').findById(pending._id)).status).toBe('EXPIRED');

      const decided = await api.patch(`/api/mandatory-courses/requests/${pending._id}/respond`, coordinator, { status: 'APPROVED', note: 'Approved' });
      expect(decided.status).toBe(400);
      expect((await model('MandatoryCourseRemovalRequest').findById(pending._id)).status).toBe('EXPIRED');

      const mariam = await tokenFor(A.advisorMariam.email);
      const created = await api.post('/api/advisors/students/64-10002/request-mandatory-course-removal', mariam, { courseId: course._id, reason: 'First makeup eligibility' });
      expect(created.status).toBe(400);
    } finally {
      await model('MandatoryCourseRemovalRequest').deleteOne({ _id: pending._id });
    }
  });
});

describe('Reqs 16, 17, 103-108: graduation plans and exit exam requests close at the advising deadline', () => {
  afterEach(openAdvising);

  test('TC-507: after the deadline a plan cannot be created, edited, deleted or submitted, and no exit exam request can be created', async () => {
    const student = await model('Student').findOne({ studentId: '64-10001' });
    const advisor = await F.advisorOf(A.advisorMina.email);
    const draft = await model('GraduationPlan').create({ student: student._id, advisor: advisor._id, status: 'DRAFT', plannedTerms: [], totalRemainingCredits: 0 });
    const course = await F.course();
    try {
      await closeAdvising();
      const responses = [
        await api.post('/api/graduation', mina, { studentId: String(student._id), plannedTerms: [] }),
        await api.put(`/api/graduation/${draft._id}`, mina, { plannedTerms: [] }),
        await api.del(`/api/graduation/${draft._id}`, mina),
        await api.post(`/api/graduation/${draft._id}/submit`, mina),
        await api.post('/api/exit-exams', mina, { studentId: String(student._id), courseId: String(course._id), reason: 'Final course' }),
      ];
      for (const res of responses) {
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/advising deadline/i);
      }
      const after = await model('GraduationPlan').findById(draft._id);
      expect(after).toBeTruthy();
      expect(after.status).toBe('DRAFT');
      // Reading the plan still works.
      expect((await api.get(`/api/graduation/${draft._id}`, mina)).status).toBe(200);
    } finally {
      await model('GraduationPlan').deleteOne({ _id: draft._id });
    }
  });
});

describe('Reqs 16, 17, 31, 32, 80: a schedule not processed by the deadline is hidden from the student', () => {
  afterEach(openAdvising);

  test('TC-508: after the deadline Sara sees no schedule, no registered courses and cannot accept it; staff still see it', async () => {
    const sara = await tokenFor(A.sara.email);
    const student = await model('Student').findOne({ studentId: '64-10002' });
    const source = await model('ProcessedSchedule').findOne({ student: (await model('Student').findOne({ studentId: '64-10001' }))._id }).lean();
    const review = await model('ProcessedSchedule').create({
      student: student._id, term: term.name, studyGroup: '1', slots: source.slots, scheduleStatus: 'Ready for Student Review',
    });
    try {
      // Before the deadline she sees the schedule under review.
      expect((await api.get('/api/schedules/64-10002/weekly', sara)).status).toBe(200);

      await closeAdvising();
      const weekly = await api.get('/api/schedules/64-10002/weekly', sara);
      expect(weekly.status).toBe(404);
      expect(weekly.body.message).toMatch(/advising deadline has passed/i);

      const accepted = await api.post('/api/schedules/64-10002/accept', sara);
      expect(accepted.status).toBe(400);
      expect((await model('ProcessedSchedule').findById(review._id)).scheduleStatus).toBe('Ready for Student Review');

      // The document is kept: staff still see it.
      expect((await api.get('/api/schedules/64-10002/weekly', coordinator)).status).toBe(200);
    } finally {
      await model('ProcessedSchedule').deleteOne({ _id: review._id });
    }
  });

  test('TC-509: a processed schedule stays visible to its student after the deadline', async () => {
    const ahmed = await tokenFor(A.ahmed.email);
    await closeAdvising();
    const res = await api.get('/api/schedules/64-10001/weekly', ahmed);
    expect(res.status).toBe(200);
    expect(res.body.data.scheduleStatus).toBe('Processed');
  });
});

describe('Reqs 16, 17, 96: an expired extra-hours request stays as it is', () => {
  afterEach(openAdvising);

  test('TC-504: after the deadline the advisor cannot withdraw a pending (expired) extra-hours request', async () => {
    const pending = await F.extraHoursRequest({ studentId: '64-10001' });
    try {
      await closeAdvising();
      const res = await api.put(`/api/extra-hours/${pending._id}/withdraw`, mina, { reason: 'No longer needed' });
      expect(res.status).toBe(400);
      expect((await model('ExtraHoursRequest').findById(pending._id)).status).toBe('PENDING');
    } finally {
      await model('ExtraHoursRequest').deleteOne({ _id: pending._id });
    }
  });
});
