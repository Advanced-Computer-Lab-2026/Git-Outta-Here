// Requirement 82: reopen a processed advising schedule that has no draft document
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let coordinator;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
});
afterAll(disconnect);

describe('Req 82: reopening a processed schedule without a draft', () => {
  test('TC-478: the draft is rebuilt from the processed schedule, then reopened', async () => {
    const student = await model('Student').findOne({ studentId: '67-10001' });
    const term = await model('AcademicTerm').findOne({ status: 'ACTIVE' });
    const processed = await model('ProcessedSchedule').findOne({ student: student._id, term: term.name });
    expect(processed).toBeTruthy();
    expect(processed.scheduleStatus).toBe('Processed');
    await model('DraftSchedule').deleteMany({ student: student._id });

    const res = await api.post('/api/advisors/students/67-10001/draft/reopen', coordinator, {
      term: term.name,
      reason: 'Slot change after processing',
    });
    expect(res.status).toBe(200);

    const draft = await model('DraftSchedule').findOne({ student: student._id, term: term.name });
    expect(draft).toBeTruthy();
    expect(draft.status).toBe('Draft');
    expect(draft.slots.map((s) => s.courseCode).sort()).toEqual(processed.slots.map((s) => s.courseCode).sort());
    expect(draft.courses.length).toBe(new Set(processed.slots.map((s) => s.courseCode)).size);

    expect((await model('Student').findById(student._id)).workflowStatus).toBe('Reopened');
    expect((await model('ProcessedSchedule').findById(processed._id)).scheduleStatus).toBe('Draft');
  });

  test('TC-478: with neither a draft nor a processed schedule, reopening still answers 404', async () => {
    const student = await model('Student').findOne({ studentId: '64-10003' });
    await model('DraftSchedule').deleteMany({ student: student._id });
    await model('ProcessedSchedule').deleteMany({ student: student._id });
    const res = await api.post('/api/advisors/students/64-10003/draft/reopen', coordinator, {
      term: 'Winter 2026',
      reason: 'Test',
    });
    expect(res.status).toBe(404);
  });
});
