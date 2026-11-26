// Requirements 16, 17, 28-30: normal-student group assignment closes at the term's swap deadline
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor, oid } = require('../../helpers');

let coordinator; let term; let originalDeadline; let template;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
  originalDeadline = term.scheduleSwapDeadline;
  template = await model('ScheduleTemplate').findOne({ term: 'Winter 2026' });
});
afterAll(async () => {
  await model('AcademicTerm').updateOne({ _id: term._id }, { scheduleSwapDeadline: originalDeadline });
  await disconnect();
});

describe('Reqs 16, 17, 30: group assignment after the swap deadline', () => {
  test('TC-505: assign, unassign, move, remove and assign-group are refused once the swap deadline has passed', async () => {
    expect(template).toBeTruthy();
    const assignedBefore = await model('ProcessedSchedule').countDocuments({ term: 'Winter 2026', studyGroup: String(template.studyGroup) });
    await model('AcademicTerm').updateOne({ _id: term._id }, { scheduleSwapDeadline: new Date(Date.now() - 1000) });
    try {
      const responses = [
        await api.post(`/api/templates/${template._id}/assign`, coordinator, { count: 1 }),
        await api.post(`/api/templates/${template._id}/unassign`, coordinator, { count: 1 }),
        await api.post(`/api/templates/${template._id}/move`, coordinator, { studentId: String(oid()), toTemplateId: String(oid()) }),
        await api.del(`/api/templates/${template._id}/students/${oid()}`, coordinator),
        await api.post('/api/schedules/assign-group', coordinator, { studentId: '64-20003', studyGroup: String(template.studyGroup), term: 'Winter 2026' }),
      ];
      for (const res of responses) {
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/swap deadline/i);
      }
      const assignedAfter = await model('ProcessedSchedule').countDocuments({ term: 'Winter 2026', studyGroup: String(template.studyGroup) });
      expect(assignedAfter).toBe(assignedBefore);
      // Reading the roster still works.
      expect((await api.get(`/api/templates/${template._id}/students`, coordinator)).status).toBe(200);
    } finally {
      await model('AcademicTerm').updateOne({ _id: term._id }, { scheduleSwapDeadline: originalDeadline });
    }
  });

  test('TC-506: before the swap deadline the routes are not blocked by the guard', async () => {
    // A bad count is refused by the controller, not by the deadline.
    const res = await api.post(`/api/templates/${template._id}/unassign`, coordinator, { count: 0 });
    expect(res.status).toBe(400);
    expect(res.body.message).not.toMatch(/swap deadline/i);
  });
});
