// Requirements 31-39, 49: weekly schedule, registered courses, whole-schedule swaps
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');
const { clearSwapRequests } = require('../../helpers/factories');

let nadia; let mona; let kareem; let ahmed; let sara; let coordinator; let advisorMina; let admin;
beforeAll(async () => {
  await connect();
  nadia = await tokenFor(A.nadia.email); // 70-20001, CS semester 1, group 1
  mona = await tokenFor('mona.sherif@student.guc.edu.eg'); // 70-20012, group 2
  kareem = await tokenFor('kareem.hany@student.guc.edu.eg'); // 70-20013, group 3
  ahmed = await tokenFor(A.ahmed.email);
  sara = await tokenFor(A.sara.email);
  coordinator = await tokenFor(A.coordinator.email);
  advisorMina = await tokenFor(A.advisorMina.email);
  admin = await tokenFor(A.admin.email);
  await clearSwapRequests(); // these tests build their own swap requests
});
afterAll(disconnect);

const schedule = (token, studentId) => api.get(`/api/schedules/${studentId}/weekly`, token);
const groupOf = async (studentId) => (await model('ProcessedSchedule').findOne({ student: (await model('Student').findOne({ studentId }))._id })).studyGroup;

describe('Req 31: weekly schedule', () => {
  test('TC-064: a normal student sees their processed schedule with code, name, type, time, room and days', async () => {
    const res = await schedule(nadia, '70-20001');
    expect(res.status).toBe(200);
    expect(res.body.data.slots.length).toBeGreaterThan(0);
    for (const s of res.body.data.slots) for (const key of ['courseCode', 'componentType', 'day', 'startTime', 'endTime', 'room']) expect(s).toHaveProperty(key);
    expect(res.body.data.scheduleStatus).toBe('Processed');
  });

  test('TC-065, TC-242: an advising student cannot see an incomplete draft (also by direct request)', async () => {
    const res = await schedule(sara, '67-10002');
    expect([403, 404]).toContain(res.status);
  });

  test('TC-066: once the draft is Ready for Student Review the student sees it', async () => {
    const student = await model('Student').findOne({ studentId: '67-10002' });
    const source = await model('ProcessedSchedule').findOne({ student: (await model('Student').findOne({ studentId: '67-10001' }))._id });
    await model('ProcessedSchedule').create({ student: student._id, term: 'Winter 2026', studyGroup: '1', slots: source.slots, scheduleStatus: 'Ready for Student Review' });
    const res = await schedule(sara, '67-10002');
    expect(res.status).toBe(200);
    expect(res.body.data.scheduleStatus).toBe('Ready for Student Review');
  });

  test('TC-379: reopening hides the schedule again until it is ready', async () => {
    const student = await model('Student').findOne({ studentId: '67-10002' });
    await model('ProcessedSchedule').updateOne({ student: student._id }, { scheduleStatus: 'Draft' });
    expect([403, 404]).toContain((await schedule(sara, '67-10002')).status);
    await model('ProcessedSchedule').updateOne({ student: student._id }, { scheduleStatus: 'Ready for Student Review' });
  });

  test('TC-067: an advisor, the coordinator and the administrator may view an advising student\'s schedule', async () => {
    for (const token of [advisorMina, coordinator, admin]) {
      expect((await schedule(token, '67-10002')).status).toBe(200);
    }
  });

  test('TC-068: the administrator has read-only access (no write endpoint accepts the administrator)', async () => {
    const res = await api.post('/api/schedules/assign-group', admin, { studentId: '67-20003', studyGroup: '1', term: 'Winter 2026' });
    expect([401, 403]).toContain(res.status);
  });

  test('TC-378: a normal student cannot read another student\'s weekly schedule', async () => {
    expect((await schedule(nadia, '70-20012')).status).toBe(403);
    expect((await schedule(nadia, '67-10001')).status).toBe(403);
  });

  test('an unknown student id is a 404', async () => {
    expect((await schedule(coordinator, '99-99999')).status).toBe(404);
  });
});

describe('Req 32 / 33: registered courses', () => {
  test('TC-069, TC-244: courses with credit hours and a total that equals their sum', async () => {
    const res = await api.get('/api/schedules/70-20001/courses', nadia);
    expect(res.status).toBe(200);
    const { courses, totalCreditHours } = res.body.data;
    expect(courses.length).toBeGreaterThan(0);
    expect(totalCreditHours).toBe(courses.reduce((sum, c) => sum + c.creditHours, 0));
  });

  test('TC-070: selecting a course shows its assigned lecture, tutorial and lab details', async () => {
    const list = await api.get('/api/schedules/70-20001/courses', nadia);
    const code = list.body.data.courses[0].courseCode;
    const res = await api.get(`/api/schedules/70-20001/courses/${encodeURIComponent(code)}`, nadia);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body.data)).toMatch(/lecture|tutorial|lab/i);
  });

  test('TC-380, TC-245: another student cannot read registered courses or a course they are not registered in', async () => {
    expect((await api.get('/api/schedules/70-20012/courses', nadia)).status).toBe(403);
    expect((await api.get('/api/schedules/70-20012/courses/CSEN%20102', nadia)).status).toBe(403);
  });

  test('TC-243: the total is computed by the server from the schedule, not supplied by the client', async () => {
    const res = await api.get('/api/schedules/70-20001/courses?totalCreditHours=999', nadia);
    expect(res.body.data.totalCreditHours).not.toBe(999);
  });

  test('Req 33: a registered course lists every group of its active-term offering with group numbers, without seat counts', async () => {
    const res = await api.get(`/api/schedules/70-20001/courses/${encodeURIComponent('MATH 103')}`, nadia);
    expect(res.status).toBe(200);
    const { slots, term } = res.body.data;
    expect(term).toBe('Winter 2026');
    const course = await model('Course').findOne({ courseCode: 'MATH 103' });
    const offering = await model('CourseOffering').findOne({ course: course._id, publicationStatus: 'published' });
    expect(slots).toHaveLength(await model('CourseSlot').countDocuments({ offering: offering._id }));
    expect(new Set(slots.map((s) => s.groupNumber)).size).toBeGreaterThan(1);
    for (const s of slots) for (const key of ['componentType', 'groupNumber', 'day', 'startTime', 'room']) expect(s).toHaveProperty(key);
    // Students see no seat counts, and their own slots are not singled out.
    for (const s of slots) for (const key of ['remainingCapacity', 'maxCapacity', 'assignedCount', 'isAssigned']) expect(s).not.toHaveProperty(key);
  });

  test('Req 33: a course that is not registered is a 404', async () => {
    expect((await api.get(`/api/schedules/70-20001/courses/${encodeURIComponent('CSEN 701')}`, nadia)).status).toBe(404);
  });

  test('Req 32: an advising student with a processed active-term schedule sees their courses; a draft-only one sees none', async () => {
    const mine = await api.get('/api/schedules/67-10001/courses', ahmed);
    expect(mine.status).toBe(200);
    expect(mine.body.data.courses.length).toBeGreaterThan(0);
    const draftOnly = await api.get('/api/schedules/67-10002/courses', sara);
    expect(draftOnly.status).toBe(200);
    expect(draftOnly.body.data.courses).toEqual([]);
  });

  test('Req 32: a schedule that is not processed, or not in the active term, is no registration', async () => {
    const student = await model('Student').findOne({ studentId: '70-20001' });
    const sched = await model('ProcessedSchedule').findOne({ student: student._id });
    try {
      await model('ProcessedSchedule').updateOne({ _id: sched._id }, { scheduleStatus: 'Reopened' });
      expect((await api.get('/api/schedules/70-20001/courses', nadia)).body.data.courses).toEqual([]);
      expect((await api.get(`/api/schedules/70-20001/courses/${encodeURIComponent('MATH 103')}`, nadia)).status).toBe(404);
      await model('ProcessedSchedule').updateOne({ _id: sched._id }, { scheduleStatus: 'Processed', term: 'Spring 2026' });
      expect((await api.get('/api/schedules/70-20001/courses', nadia)).body.data.courses).toEqual([]);
    } finally {
      await model('ProcessedSchedule').updateOne({ _id: sched._id }, { scheduleStatus: 'Processed', term: sched.term });
    }
  });
});

describe('Req 34: swap destinations', () => {
  test('TC-071, TC-072: only groups of the same term with exactly the same course-code set are offered, with full schedules', async () => {
    const res = await api.get('/api/schedules/70-20001/swap-eligible-groups', nadia);
    expect(res.status).toBe(200);
    const groups = JSON.stringify(res.body.data);
    expect(groups).toContain('"2"');
    expect(groups).toContain('"3"');
    const own = await model('ScheduleTemplate').findOne({ major: 'CS', semester: 1, studyGroup: '2', term: 'Winter 2026' });
    // Group 4 drops one whole course (all of its slots, e.g. both German tutorials), so its course set differs.
    const dropped = own.slots[0].courseCode;
    await model('ScheduleTemplate').create({ major: 'CS', semester: 1, studyGroup: '4', term: 'Winter 2026', slots: own.slots.filter((s) => s.courseCode !== dropped) });
    const again = await api.get('/api/schedules/70-20001/swap-eligible-groups', nadia);
    expect(JSON.stringify(again.body.data)).not.toContain('"4"');
  });

  test('TC-382: a normal student with no processed schedule gets an empty list or a clear refusal, not a server error', async () => {
    const res = await api.get('/api/schedules/70-20004/swap-eligible-groups', await tokenFor('tarek.samir@student.guc.edu.eg'));
    expect(res.status).toBeLessThan(500);
  });
});

describe('Req 35-39: whole-schedule swaps', () => {
  let swapId;
  const submit = (token, desiredGroups) => api.post('/api/schedules/swaps', token, { desiredGroups });

  test('TC-383, TC-384: a request needs at least one eligible desired group', async () => {
    expect((await submit(nadia, [])).status).toBe(400);
    expect((await submit(nadia, ['99'])).status).toBe(400);
    expect(await model('SwapRequest').countDocuments({})).toBe(0);
  });

  test('TC-073: a swap is created with the current group filled in from the processed record', async () => {
    const res = await submit(nadia, ['2']);
    expect(res.status).toBe(201);
    swapId = res.body.data._id || res.body.data.request?._id;
    const saved = await model('SwapRequest').findOne({});
    expect(saved.requesterGroup).toBe('1');
    expect(saved.desiredGroups).toEqual(['2']);
    expect(saved.status).toBe('Open');
    expect((await model('Student').findOne({ studentId: '70-20001' })).workflowStatus).toBe('Swap Request Open');
  });

  test('TC-074: a student may have only one active swap request', async () => {
    expect((await submit(nadia, ['3'])).status).toBe(400);
    expect(await model('SwapRequest').countDocuments({ status: 'Open' })).toBe(1);
  });

  test('TC-385: an advising student cannot submit a swap', async () => {
    expect((await submit(ahmed, ['2'])).status).toBe(403);
  });

  const own = async (studentId, group, wants) => {
    const student = await model('Student').findOne({ studentId });
    return model('SwapRequest').create({ requester: student._id, requesterGroup: group, desiredGroups: wants, term: 'Winter 2026', status: 'Open' });
  };

  test('TC-076: a student whose group is desired sees the request even if they have no swap request of their own', async () => {
    const seen = await api.get('/api/schedules/swaps/eligible', mona);
    expect(seen.status).toBe(200);
    expect(seen.body.data.length).toBe(1);
  });

  test('TC-076, TC-246: when the viewer also wants the group of the requester, the request is shown without revealing the requester', async () => {
    const mine = await own('70-20012', '2', ['1']);
    const seen = await api.get('/api/schedules/swaps/eligible', mona);
    expect(seen.body.data.length).toBe(1);
    expect(seen.body.data[0].requesterGroup).toBe('1');
    expect(seen.body.data[0].requesterSchedule.length).toBeGreaterThan(0);
    const text = JSON.stringify(seen.body);
    // Her full name, not the bare first name: an instructor on her schedule (AS 102, Dr. Nadia Soliman) shares it.
    for (const secret of ['Nadia Hassan', '70-20001', A.nadia.email, 'hassan']) expect(text).not.toContain(secret);
    await model('SwapRequest').deleteOne({ _id: mine._id });
  });

  test('TC-247: a viewer whose current group is not among the desired groups does not see it', async () => {
    const mine = await own('70-20013', '3', ['1']);
    expect((await api.get('/api/schedules/swaps/eligible', kareem)).body.data).toHaveLength(0);
    await model('SwapRequest').deleteOne({ _id: mine._id });
  });

  test('TC-077, TC-386: a viewer with a different course set, or a requester/viewer schedule that is not processed, does not see it', async () => {
    const mine = await own('70-20012', '2', ['1']);
    const student = await model('Student').findOne({ studentId: '70-20012' });
    const sched = await model('ProcessedSchedule').findOne({ student: student._id });
    const original = sched.slots;
    try {
      expect((await api.get('/api/schedules/swaps/eligible', mona)).body.data).toHaveLength(1);
      // Drop one whole course (all of its slots), so the viewer's course set differs.
      await model('ProcessedSchedule').updateOne({ _id: sched._id }, { slots: original.filter((s) => s.courseCode !== original[0].courseCode) });
      expect((await api.get('/api/schedules/swaps/eligible', mona)).body.data).toHaveLength(0);
      await model('ProcessedSchedule').updateOne({ _id: sched._id }, { slots: original });
      const requester = await model('Student').findOne({ studentId: '70-20001' });
      await model('ProcessedSchedule').updateOne({ student: requester._id }, { scheduleStatus: 'Draft' });
      expect((await api.get('/api/schedules/swaps/eligible', mona)).body.data).toHaveLength(0);
      await model('ProcessedSchedule').updateOne({ student: requester._id }, { scheduleStatus: 'Processed' });
    } finally {
      await model('ProcessedSchedule').updateOne({ _id: sched._id }, { slots: original, scheduleStatus: 'Processed' });
      await model('SwapRequest').deleteOne({ _id: mine._id });
    }
  });

  test('TC-387: the requester cannot complete their own request', async () => {
    expect((await api.patch(`/api/schedules/swaps/${swapId}/complete`, nadia)).status).toBe(400);
  });

  test('TC-075, TC-220, TC-038: after the swap deadline a new request is blocked', async () => {
    await model('SwapRequest').updateOne({ _id: swapId }, { status: 'Withdrawn' });
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() - 60 * 1000) });
    expect((await submit(nadia, ['2'])).status).toBe(400);
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() + 7 * 86400000) });
    await model('SwapRequest').updateOne({ _id: swapId }, { status: 'Open' });
  });

  test('TC-078, TC-248: completing exchanges the groups and every slot, and leaves the subjects unchanged', async () => {
    const nBefore = await model('ProcessedSchedule').findOne({ student: (await model('Student').findOne({ studentId: '70-20001' }))._id }).lean();
    const mBefore = await model('ProcessedSchedule').findOne({ student: (await model('Student').findOne({ studentId: '70-20012' }))._id }).lean();
    const codes = (s) => [...new Set(s.slots.map((x) => x.courseCode))].sort();

    const res = await api.patch(`/api/schedules/swaps/${swapId}/complete`, mona);
    expect(res.status).toBe(200);
    const nAfter = await model('ProcessedSchedule').findOne({ _id: nBefore._id }).lean();
    const mAfter = await model('ProcessedSchedule').findOne({ _id: mBefore._id }).lean();
    expect(nAfter.studyGroup).toBe('2');
    expect(mAfter.studyGroup).toBe('1');
    expect(nAfter.slots.map((s) => String(s.slotId)).sort()).toEqual(mBefore.slots.map((s) => String(s.slotId)).sort());
    expect(mAfter.slots.map((s) => String(s.slotId)).sort()).toEqual(nBefore.slots.map((s) => String(s.slotId)).sort());
    expect(codes(nAfter)).toEqual(codes(nBefore));
    expect(codes(mAfter)).toEqual(codes(mBefore));
    expect((await model('SwapRequest').findById(swapId)).status).toBe('Completed');
    expect((await model('Student').findOne({ studentId: '70-20001' })).workflowStatus).toBe('Swap Completed');
  });

  test('TC-079: a request that is already completed cannot be completed again (only the first completion succeeds)', async () => {
    const res = await api.patch(`/api/schedules/swaps/${swapId}/complete`, kareem);
    expect(res.status).toBe(400);
    expect(await groupOf('70-20013')).toBe('3');
  });

  test('TC-079, X-03: two students completing the same open request at once - exactly one wins', async () => {
    const open = await model('SwapRequest').create({ requester: (await model('Student').findOne({ studentId: '70-20011' }))._id, requesterGroup: '1', desiredGroups: ['2', '3'], term: 'Winter 2026', status: 'Open' });
    const results = await Promise.all([
      api.patch(`/api/schedules/swaps/${open._id}/complete`, mona),
      api.patch(`/api/schedules/swaps/${open._id}/complete`, kareem),
    ]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await model('SwapRequest').findById(open._id)).status).toBe('Completed');
  });

  test('TC-080, X-04: after the swap deadline passes, completion is blocked', async () => {
    const open = await model('SwapRequest').create({ requester: (await model('Student').findOne({ studentId: '70-20013' }))._id, requesterGroup: '3', desiredGroups: ['2'], term: 'Winter 2026', status: 'Open' });
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() - 1000) });
    const res = await api.patch(`/api/schedules/swaps/${open._id}/complete`, nadia);
    expect(res.status).toBe(400);
    expect((await model('SwapRequest').findById(open._id)).status).not.toBe('Completed');
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() + 7 * 86400000) });
  });

  test('TC-249: a request whose requester schedule changed after it was viewed is revalidated at completion', async () => {
    const requester = await model('Student').findOne({ studentId: '70-20013' });
    const open = await model('SwapRequest').findOne({ requester: requester._id, status: 'Open' });
    await model('ProcessedSchedule').updateOne({ student: requester._id }, { scheduleStatus: 'Draft' });
    expect((await api.patch(`/api/schedules/swaps/${open._id}/complete`, nadia)).status).toBe(400);
    await model('ProcessedSchedule').updateOne({ student: requester._id }, { scheduleStatus: 'Processed' });
  });

  test('TC-081, TC-250: my requests show Open, Completed, Withdrawn and Expired with their groups', async () => {
    const res = await api.get('/api/schedules/swaps/my', nadia);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const r of res.body.data) expect(['Open', 'Completed', 'Withdrawn', 'Expired']).toContain(r.status);
  });

  test('TC-250: an open request past the swap deadline is reported as Expired', async () => {
    const student = await model('Student').findOne({ studentId: '70-20011' });
    await model('SwapRequest').deleteMany({ requester: student._id });
    const open = await model('SwapRequest').create({ requester: student._id, requesterGroup: '1', desiredGroups: ['3'], term: 'Winter 2026', status: 'Open' });
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() - 1000) });
    const res = await api.get('/api/schedules/swaps/my', await tokenFor('ziad.ashraf@student.guc.edu.eg'));
    expect(res.body.data.find((r) => String(r._id) === String(open._id)).status).toBe('Expired');
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() + 7 * 86400000) });
  });

  test('TC-497: Req 36, 38: after the swap deadline other students see no requests and the open one is Expired', async () => {
    const student = await model('Student').findOne({ studentId: '70-20011' });
    await model('SwapRequest').deleteMany({ requester: student._id });
    const open = await model('SwapRequest').create({ requester: student._id, requesterGroup: '1', desiredGroups: ['2'], term: 'Winter 2026', status: 'Open' });
    try {
      await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() - 1000) });
      const seen = await api.get('/api/schedules/swaps/eligible', mona);
      expect(seen.status).toBe(200);
      expect(seen.body.data).toHaveLength(0);
      // The requester did not open their own list: the request is still expired.
      expect((await model('SwapRequest').findById(open._id)).status).toBe('Expired');
    } finally {
      await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() + 7 * 86400000) });
      await model('SwapRequest').deleteOne({ _id: open._id });
    }
  });

  test('TC-498: Req 6, 38: the expiry job expires open requests and moves the requester to Swap Expired', async () => {
    const { expirePastDeadlineSwaps } = require('../../../server/services/swapExpiryService');
    const student = await model('Student').findOne({ studentId: '70-20011' });
    const previous = { workflowStatus: student.workflowStatus, blockingStep: student.blockingStep };
    await model('SwapRequest').deleteMany({ requester: student._id });
    const open = await model('SwapRequest').create({ requester: student._id, requesterGroup: '1', desiredGroups: ['3'], term: 'Winter 2026', status: 'Open' });
    await model('Student').updateOne({ _id: student._id }, { workflowStatus: 'Swap Request Open' });
    try {
      // Before the deadline nothing changes.
      expect(await expirePastDeadlineSwaps()).toBe(0);
      expect((await model('SwapRequest').findById(open._id)).status).toBe('Open');

      await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() - 1000) });
      expect(await expirePastDeadlineSwaps()).toBe(1);
      expect((await model('SwapRequest').findById(open._id)).status).toBe('Expired');
      expect((await model('Student').findById(student._id)).workflowStatus).toBe('Swap Expired');
    } finally {
      await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { scheduleSwapDeadline: new Date(Date.now() + 7 * 86400000) });
      await model('SwapRequest').deleteOne({ _id: open._id });
      await model('Student').updateOne({ _id: student._id }, previous);
    }
  });

  test('TC-499: Req 35: a swap request is refused when the schedule term cannot be found (no other term is used)', async () => {
    const student = await model('Student').findOne({ studentId: '70-20013' });
    await model('SwapRequest').updateMany({ requester: student._id, status: 'Open' }, { status: 'Withdrawn' });
    const sched = await model('ProcessedSchedule').findOne({ student: student._id });
    const originalTerm = sched.term;
    await model('ProcessedSchedule').updateOne({ _id: sched._id }, { term: 'No Such Term' });
    try {
      const res = await api.post('/api/schedules/swaps', kareem, { desiredGroups: ['1'] });
      expect(res.status).toBe(400);
      expect(await model('SwapRequest').exists({ requester: student._id, status: 'Open' })).toBeFalsy();
    } finally {
      await model('ProcessedSchedule').updateOne({ _id: sched._id }, { term: originalTerm });
    }
  });

  test('TC-082, TC-083, TC-388: only an open request can be withdrawn, and only by its owner', async () => {
    const student = await model('Student').findOne({ studentId: '70-20012' });
    const fresh = await model('SwapRequest').create({ requester: student._id, requesterGroup: '1', desiredGroups: ['3'], term: 'Winter 2026', status: 'Open' });
    expect([403, 400]).toContain((await api.patch(`/api/schedules/swaps/${fresh._id}/withdraw`, kareem)).status);
    expect((await model('SwapRequest').findById(fresh._id)).status).toBe('Open');
    expect((await api.patch(`/api/schedules/swaps/${fresh._id}/withdraw`, mona)).status).toBe(200);
    expect((await model('SwapRequest').findById(fresh._id)).status).toBe('Withdrawn');
    expect((await api.patch(`/api/schedules/swaps/${fresh._id}/withdraw`, mona)).status).toBe(400);
    const done = await model('SwapRequest').findOne({ status: 'Completed' });
    const owner = await model('Student').findById(done.requester).populate('user');
    expect((await api.patch(`/api/schedules/swaps/${done._id}/withdraw`, await tokenFor(owner.user.email))).status).toBe(400);
  });
});

describe('Req 49: download my processed schedule', () => {
  test('TC-099, TC-381: the owner gets the schedule data; another student is refused', async () => {
    expect((await schedule(nadia, '70-20001')).status).toBe(200);
    expect((await schedule(mona, '70-20001')).status).toBe(403);
  });
});
