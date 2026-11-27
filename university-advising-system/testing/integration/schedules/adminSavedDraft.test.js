// Requirements 31, 74: the administrator sees an advising student's draft read-only, as last saved on purpose
// (Save draft, Mark ready for review, Process), never the builder's work in progress.
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

const STUDENT_ID = A.sara.studentId; // 67-10002, advising student
let admin; let coordinator; let student; let term;

const slot = (courseCode) => ({
  courseCode,
  courseName: `${courseCode} course`,
  componentType: 'lecture',
  groupNumber: '1',
  day: 'Sunday',
  startTime: '08:15',
  endTime: '09:45',
  room: 'C7.01',
  instructor: 'Dr. Test',
});

const weekly = (token) => api.get(`/api/schedules/${STUDENT_ID}/weekly`, token);
const save = (slots, extra = {}) => api.post(
  `/api/advisors/students/${STUDENT_ID}/draft/save`,
  coordinator,
  { term, draftData: { courses: [], slots }, ...extra }
);
const codes = (res) => (res.body.data.slots || []).map((s) => s.courseCode);

beforeAll(async () => {
  await connect();
  admin = await tokenFor(A.admin.email);
  coordinator = await tokenFor(A.coordinator.email);
  student = await model('Student').findOne({ studentId: STUDENT_ID });
  // The active term: builder changes are refused for a term whose advising deadline has passed.
  const activeTerm = await model('AcademicTerm').findOne({ status: 'ACTIVE' });
  term = activeTerm ? activeTerm.name : 'Winter 2026';

  // A clean start: an editable draft with work in progress and nothing saved yet.
  await model('ProcessedSchedule').deleteMany({ student: student._id });
  await model('DraftSchedule').deleteMany({ student: student._id });
  await model('DraftSchedule').create({ student: student._id, term, courses: [], slots: [slot('WIP 101')], status: 'Draft' });
  await model('Student').updateOne({ _id: student._id }, { workflowStatus: 'Draft' });
});
afterAll(disconnect);

describe('Administrator view of an advising draft', () => {
  test('nothing saved yet: the administrator gets "No saved draft"; staff who edit still see the live draft', async () => {
    const res = await weekly(admin);
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/no saved draft/i);

    const live = await weekly(coordinator);
    expect(live.status).toBe(200);
    expect(codes(live)).toEqual(['WIP 101']);
  });

  test('Save draft stores the saved copy the administrator sees, with the time it was saved', async () => {
    const res = await save([slot('SAVED 101')], { saveCopy: true });
    expect(res.status).toBe(200);

    const view = await weekly(admin);
    expect(view.status).toBe(200);
    expect(codes(view)).toEqual(['SAVED 101']);
    expect(view.body.data.scheduleStatus).toBe('Draft');
    expect(view.body.data.savedAt).toBeTruthy();
  });

  test('a builder edit (no saveCopy) changes the live draft but not what the administrator sees', async () => {
    expect((await save([slot('EDIT 202')])).status).toBe(200);

    expect(codes(await weekly(admin))).toEqual(['SAVED 101']);
    expect(codes(await weekly(coordinator))).toEqual(['EDIT 202']);

    const draft = await model('DraftSchedule').findOne({ student: student._id });
    expect(draft.slots.map((s) => s.courseCode)).toEqual(['EDIT 202']);
    expect(draft.savedCopy.slots.map((s) => s.courseCode)).toEqual(['SAVED 101']);
  });

  test('a processed schedule is shown to the administrator as processed', async () => {
    await model('ProcessedSchedule').create({
      student: student._id, term, studyGroup: '1', slots: [slot('DONE 303')], scheduleStatus: 'Processed',
    });
    const view = await weekly(admin);
    expect(view.status).toBe(200);
    expect(view.body.data.scheduleStatus).toBe('Processed');
    expect(codes(view)).toEqual(['DONE 303']);
  });

  test('after a reopen the administrator sees the latest saved copy, not the old processed schedule', async () => {
    await model('ProcessedSchedule').updateOne({ student: student._id }, { scheduleStatus: 'Draft' });
    const view = await weekly(admin);
    expect(view.status).toBe(200);
    expect(view.body.data.scheduleStatus).toBe('Draft');
    expect(codes(view)).toEqual(['SAVED 101']);
  });
});
