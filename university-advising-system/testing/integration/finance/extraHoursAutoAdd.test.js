// Requirements 71-74, 81, 90-92, 102: courses paid for (or deferred) as extra hours go into the draft on their own,
// they stay there until the request is refunded, and the advisor is told to pick slots or reopen a processed schedule.
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');
const F = require('../../helpers/factories');

const STUDENT = '67-10001'; // Ahmed, advisor Mina
const TERM = 'Winter 2026';
let mina; let ahmed;
let studentId; let minaUserId; let processedBackup;

beforeAll(async () => {
  await connect();
  mina = await tokenFor(A.advisorMina.email);
  ahmed = await tokenFor(A.ahmed.email);
  studentId = (await F.studentDoc(STUDENT))._id;
  minaUserId = (await model('User').findOne({ email: A.advisorMina.email }))._id;
  await F.wallet(STUDENT, 50000);
  // Ahmed's seeded schedule is processed. It is set aside for the cases that need an editable draft.
  processedBackup = await model('ProcessedSchedule').findOne({ student: studentId, term: TERM }).lean();
  await setProcessed(false);
});
afterAll(disconnect);

// Processed means a ProcessedSchedule with scheduleStatus Processed (the workflow status follows it).
const setProcessed = async (on) => {
  await model('ProcessedSchedule').deleteMany({ student: studentId, term: TERM });
  if (on && processedBackup) await model('ProcessedSchedule').create({ ...processedBackup, scheduleStatus: 'Processed' });
  await model('Student').updateOne({ _id: studentId }, { $set: { workflowStatus: on ? 'Processed' : 'Draft' } });
};
const draftOf = () => model('DraftSchedule').findOne({ student: studentId, term: TERM }).lean();
const freshDraft = async () => {
  await model('DraftSchedule').deleteOne({ student: studentId, term: TERM });
  expect((await api.post(`/api/advisors/students/${STUDENT}/create-draft-schedule`, mina, { term: TERM })).status).toBeLessThan(300);
};
const approved = (hours = 1) => F.extraHoursRequest({ studentId: STUDENT, status: 'APPROVED', settlementStatus: 'Awaiting Payment Choice', hours });
const entryOf = (draft, code) => (draft.courses || []).find((c) => c.courseCode === code);
const paidNotice = (code) => model('Notification').findOne({ userId: minaUserId, 'metadata.event': 'PAID', 'metadata.courseCodes': code }).lean();

describe('paid extra-hours courses are added to the draft', () => {
  test('a wallet payment adds the paid course to the draft, marked as extra hours, and tells the advisor to pick slots', async () => {
    await freshDraft();
    const request = await approved();
    const code = request.courses[0].courseCode;
    expect((await api.post(`/api/extra-hours/${request._id}/pay`, ahmed, { paymentMethod: 'WALLET' })).status).toBe(200);
    const entry = entryOf(await draftOf(), code);
    expect(entry).toBeTruthy();
    expect(entry.fromExtraHours).toBe(true);
    expect((await draftOf()).slots.some((s) => s.courseCode === code)).toBe(false);
    const notice = await paidNotice(code);
    expect(notice).toBeTruthy();
    expect(notice.metadata.processed).toBe(false);
  });

  test('deferring to the next installment adds the course too', async () => {
    await freshDraft();
    const request = await approved();
    const code = request.courses[0].courseCode;
    expect((await api.post(`/api/extra-hours/${request._id}/settlement-choice`, ahmed, { choice: 'INSTALLMENT' })).status).toBe(200);
    expect(entryOf(await draftOf(), code)?.fromExtraHours).toBe(true);
  });

  test('a course already in the draft is not added twice; it is marked as extra hours', async () => {
    await freshDraft();
    const request = await approved();
    const [c] = request.courses;
    await model('DraftSchedule').updateOne({ student: studentId, term: TERM }, { $push: { courses: { course: c.course, courseCode: c.courseCode, creditHours: c.creditHours } } });
    expect((await api.post(`/api/extra-hours/${request._id}/pay`, ahmed, { paymentMethod: 'WALLET' })).status).toBe(200);
    const matches = (await draftOf()).courses.filter((x) => x.courseCode === c.courseCode);
    expect(matches).toHaveLength(1);
    expect(matches[0].fromExtraHours).toBe(true);
  });

  test('a draft created after the payment starts with the paid course', async () => {
    await model('DraftSchedule').deleteOne({ student: studentId, term: TERM });
    const request = await approved();
    const code = request.courses[0].courseCode;
    expect((await api.post(`/api/extra-hours/${request._id}/pay`, ahmed, { paymentMethod: 'WALLET' })).status).toBe(200);
    expect(await draftOf()).toBeNull();
    await freshDraft();
    expect(entryOf(await draftOf(), code)?.fromExtraHours).toBe(true);
  });

  test('with a processed schedule the course goes into the draft, the processed schedule is untouched, and the advisor is asked to reopen', async () => {
    await freshDraft();
    await setProcessed(true);
    try {
      const processedBefore = await model('ProcessedSchedule').findOne({ student: studentId, term: TERM }).lean();
      const request = await approved();
      const code = request.courses[0].courseCode;
      expect((await api.post(`/api/extra-hours/${request._id}/pay`, ahmed, { paymentMethod: 'WALLET' })).status).toBe(200);
      expect(entryOf(await draftOf(), code)?.fromExtraHours).toBe(true);
      const processedAfter = await model('ProcessedSchedule').findOne({ student: studentId, term: TERM }).lean();
      expect(JSON.stringify(processedAfter.slots)).toBe(JSON.stringify(processedBefore.slots));
      expect(processedAfter.slots.some((x) => x.courseCode === code)).toBe(false);
      expect((await model('Student').findById(studentId).lean()).workflowStatus).toBe('Processed');
      const notice = await paidNotice(code);
      expect(notice.metadata.processed).toBe(true);
      expect(notice.message).toMatch(/Reopen it to pick the slots/);
    } finally {
      await setProcessed(false);
    }
  });
});

describe('a paid course stays in the draft until it is refunded', () => {
  let code;
  beforeAll(async () => {
    await freshDraft();
    const request = await approved();
    code = request.courses[0].courseCode;
    expect((await api.post(`/api/extra-hours/${request._id}/pay`, ahmed, { paymentMethod: 'WALLET' })).status).toBe(200);
  });

  test('removing it from the draft is refused', async () => {
    const res = await api.del(`/api/advisors/students/${STUDENT}/draft/courses/${code}?term=${encodeURIComponent(TERM)}`, mina);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Cancel and refund/);
    expect(entryOf(await draftOf(), code)).toBeTruthy();
  });

  test('saving a course list without it keeps it in the draft', async () => {
    const res = await api.put(`/api/advisors/students/${STUDENT}/draft`, mina, { term: TERM, draftData: { courses: [], slots: [] } });
    expect(res.status).toBeLessThan(300);
    expect(entryOf(await draftOf(), code)?.fromExtraHours).toBe(true);
  });
});
