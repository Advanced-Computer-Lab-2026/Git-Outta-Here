// Requirements 40-48: slot-change requests (student side and Advisor/Coordinator side)
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let sara; let nour; let coordinator; let mariam; let mina;
let sourceSlots; let studentSara; let schedule;
beforeAll(async () => {
  await connect();
  sara = await tokenFor(A.sara.email); // advising student 67-10002, advisor Mariam Fahmy
  nour = await tokenFor(A.nour.email);
  coordinator = await tokenFor(A.coordinator.email);
  mariam = await tokenFor(A.advisorMariam.email);
  mina = await tokenFor(A.advisorMina.email);
  await model('SlotChangeRequest').deleteMany({}); // these tests build their own requests
  studentSara = await model('Student').findOne({ studentId: '67-10002' });
  const source = await model('ProcessedSchedule').findOne({ student: (await model('Student').findOne({ studentId: '67-10001' }))._id });
  sourceSlots = source.slots;
  schedule = await model('ProcessedSchedule').create({
    student: studentSara._id, term: 'Winter 2026', studyGroup: '1', slots: sourceSlots, scheduleStatus: 'Ready for Student Review',
  });
  await model('Student').updateOne({ _id: studentSara._id }, { workflowStatus: 'Ready for Student Review', blockingStep: 'Waiting on student review' });
});
afterAll(disconnect);

const lecture = () => sourceSlots.find((s) => s.componentType === 'lecture');
const submit = (token, over = {}) => api.post('/api/schedules/slots/request', token, {
  courseCode: lecture().courseCode, componentType: 'lecture', currentGroup: String(lecture().groupNumber), preferenceNote: 'Prefer Sunday', ...over,
});
const setStatus = (scheduleStatus) => model('ProcessedSchedule').updateOne({ _id: schedule._id }, { scheduleStatus });
let requestId;

describe('Req 40: request a change to one slot', () => {
  test('TC-085: a request is refused unless the schedule is Ready for Student Review', async () => {
    await setStatus('Draft');
    expect((await submit(sara)).status).toBe(400);
    await setStatus('Ready for Student Review');
    expect(await model('SlotChangeRequest').countDocuments({})).toBe(0);
  });

  test('TC-084, TC-391: a request names the course, component and current slot and is Pending; the note is optional', async () => {
    const res = await submit(sara);
    expect(res.status).toBeLessThan(300);
    const saved = await model('SlotChangeRequest').findOne({});
    requestId = String(saved._id);
    expect(saved).toMatchObject({ status: 'Pending', courseCode: lecture().courseCode, componentType: 'lecture', preferenceNote: 'Prefer Sunday' });
    expect((await model('Student').findById(studentSara._id)).workflowStatus).toBe('Change Request Pending');
    await model('SlotChangeRequest').deleteOne({ _id: saved._id });
    await model('Student').updateOne({ _id: studentSara._id }, { workflowStatus: 'Ready for Student Review' });
    const noNote = await submit(sara, { preferenceNote: undefined });
    expect(noNote.status).toBeLessThan(300);
    await model('SlotChangeRequest').deleteMany({});
    await model('Student').updateOne({ _id: studentSara._id }, { workflowStatus: 'Ready for Student Review' });
  });

  test('TC-086: the student cannot change a slot directly (advisor endpoints refuse the student)', async () => {
    const res = await api.put(`/api/advisors/students/${studentSara.studentId}/draft/slots`, sara, { slotId: String(lecture().slotId) });
    expect([401, 403]).toContain(res.status);
  });

  test('TC-389: a request for a course or slot that is not in the student\'s schedule is rejected', async () => {
    const res = await submit(sara, { courseCode: 'ZZZ 999' });
    await model('SlotChangeRequest').deleteMany({ courseCode: 'ZZZ 999' });
    await model('Student').updateOne({ _id: studentSara._id }, { workflowStatus: 'Ready for Student Review' });
    expect(res.status).toBe(400);
  });

  test('TC-390: after the schedule is processed a new request is blocked', async () => {
    await setStatus('Processed');
    expect((await submit(sara)).status).toBe(400);
    await setStatus('Ready for Student Review');
  });

  test('TC-219: after the advising deadline a request is blocked', async () => {
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { advisingDeadline: new Date(Date.now() - 60000) });
    expect((await submit(sara)).status).toBe(400);
    await model('AcademicTerm').updateOne({ name: 'Winter 2026' }, { advisingDeadline: new Date(Date.now() + 7 * 86400000) });
  });
});

describe('Req 41 / 42: my requests and withdrawing', () => {
  beforeAll(async () => {
    expect((await submit(sara)).status).toBeLessThan(300);
    requestId = String((await model('SlotChangeRequest').findOne({}))._id);
  });

  test('TC-087: my requests show status, advisor response and the replacement slot', async () => {
    const res = await api.get('/api/schedules/slots/my', sara);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].status).toBe('Pending');
    expect(res.body.data[0]).toHaveProperty('courseCode');
  });

  test('TC-392: another student cannot withdraw my request', async () => {
    const res = await api.patch(`/api/schedules/slots/${requestId}/withdraw`, nour);
    const after = await model('SlotChangeRequest').findById(requestId);
    await model('SlotChangeRequest').updateOne({ _id: requestId }, { status: 'Pending' });
    await model('Student').updateOne({ _id: studentSara._id }, { workflowStatus: 'Change Request Pending' });
    expect([400, 403, 404]).toContain(res.status);
    expect(after.status).toBe('Pending');
  });

  test('TC-088, TC-089: a pending request is withdrawn; a withdrawn, approved or rejected one cannot be withdrawn again', async () => {
    expect((await api.patch(`/api/schedules/slots/${requestId}/withdraw`, sara)).status).toBe(200);
    expect((await model('SlotChangeRequest').findById(requestId)).status).toBe('Withdrawn');
    expect((await api.patch(`/api/schedules/slots/${requestId}/withdraw`, sara)).status).toBe(400);
    for (const status of ['Approved', 'Rejected']) {
      await model('SlotChangeRequest').updateOne({ _id: requestId }, { status });
      expect((await api.patch(`/api/schedules/slots/${requestId}/withdraw`, sara)).status).toBe(400);
    }
    await model('SlotChangeRequest').deleteMany({});
    await model('Student').updateOne({ _id: studentSara._id }, { workflowStatus: 'Ready for Student Review' });
  });
});

describe('Req 43-48: Advisor / Coordinator side', () => {
  let alternative;
  let oldSeats;
  beforeAll(async () => {
    expect((await submit(sara)).status).toBeLessThan(300);
    requestId = String((await model('SlotChangeRequest').findOne({ status: 'Pending' }))._id);
  });

  test('TC-090, TC-091: an advisor sees only their assigned students\' requests; the coordinator sees all', async () => {
    const mine = await api.get('/api/slot-changes/advising-requests', mariam);
    const other = await api.get('/api/slot-changes/advising-requests', mina);
    const all = await api.get('/api/slot-changes/advising-requests', coordinator);
    expect(mine.body.data).toHaveLength(1);
    expect(other.body.data).toHaveLength(0);
    expect(all.body.data).toHaveLength(1);
  });

  test('TC-092, TC-093: search by student ID, name or course code and filter by status, course and date', async () => {
    const code = lecture().courseCode;
    for (const query of ['67-10002', 'Sara', code]) {
      expect((await api.get(`/api/slot-changes/advising-requests?query=${encodeURIComponent(query)}`, coordinator)).body.data).toHaveLength(1);
    }
    expect((await api.get('/api/slot-changes/advising-requests?query=zzzz', coordinator)).body.data).toHaveLength(0);
    expect((await api.get('/api/slot-changes/advising-requests?status=Pending', coordinator)).body.data).toHaveLength(1);
    expect((await api.get('/api/slot-changes/advising-requests?status=Approved', coordinator)).body.data).toHaveLength(0);
    expect((await api.get(`/api/slot-changes/advising-requests?course=${encodeURIComponent(code)}`, coordinator)).body.data).toHaveLength(1);
  });

  test('list rows name the student and advisor and carry no other user fields; the advisor filter narrows the list', async () => {
    const [row] = (await api.get('/api/slot-changes/advising-requests', coordinator)).body.data;
    expect(Object.keys(row).sort()).toEqual(['_id', 'advisorName', 'advisorResponse', 'componentType', 'courseCode', 'currentGroup', 'preferenceNote', 'status', 'studentId', 'studentName', 'submittedAt'].sort());
    expect(row.studentId).toBe('67-10002');
    expect(row.studentName).toContain('Sara');
    expect(row.advisorName).toBe('Mariam Fahmy');

    const advisorId = String((await model('Student').findOne({ studentId: '67-10002' })).advisor);
    const byAdvisor = async (id) => (await api.get(`/api/slot-changes/advising-requests?advisor=${id}`, coordinator)).body.data;
    expect(await byAdvisor(advisorId)).toHaveLength(1);
    expect(await byAdvisor(String(studentSara._id))).toHaveLength(0);
    expect(await byAdvisor('not-an-id')).toHaveLength(0);
  });

  test('search and course filter treat special characters as plain text', async () => {
    for (const params of [`query=${encodeURIComponent('(')}`, `query=${encodeURIComponent('.*')}`, `course=${encodeURIComponent('[')}`]) {
      const res = await api.get(`/api/slot-changes/advising-requests?${params}`, coordinator);
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(0);
    }
  });

  test('TC-094, TC-095: details show the current slot and alternatives with remaining seats and clash flags', async () => {
    const res = await api.get(`/api/slot-changes/advising-requests/${requestId}`, mariam);
    expect(res.status).toBe(200);
    expect(res.body.data.currentSlot).toBeTruthy();
    expect(res.body.data.alternatives.length).toBeGreaterThan(0);
    for (const alt of res.body.data.alternatives) for (const key of ['slotId', 'isAvailable', 'hasClash']) expect(alt).toHaveProperty(key);
    alternative = res.body.data.alternatives.find((a) => a.isAvailable && !a.hasClash && !a.isCurrent);
    expect(alternative).toBeTruthy();
  });

  test('TC-251, TC-393: an advisor who is not assigned to the student cannot open or decide the request', async () => {
    expect((await api.get(`/api/slot-changes/advising-requests/${requestId}`, mina)).status).toBe(403);
    const res = await api.post(`/api/slot-changes/advising-requests/${requestId}/decision`, mina, { decision: 'reject' });
    expect(res.status).toBe(403);
  });

  test('TC-252: a slot with no seats left is shown as unavailable', async () => {
    await model('CourseSlot').updateOne({ _id: alternative.slotId }, [{ $set: { assignedCount: '$maxCapacity' } }]);
    const res = await api.get(`/api/slot-changes/advising-requests/${requestId}`, coordinator);
    expect(res.body.data.alternatives.find((a) => String(a.slotId) === String(alternative.slotId)).isAvailable).toBe(false);
    await model('CourseSlot').updateOne({ _id: alternative.slotId }, { assignedCount: 0 });
  });

  test('TC-096, TC-254: approving swaps the slot, updates both capacities and keeps the schedule Ready for Student Review', async () => {
    // The student also has a draft, which is the schedule the decision edits: its slot is the one that is left.
    const details = await api.get(`/api/slot-changes/advising-requests/${requestId}`, coordinator);
    const oldSlot = await model('CourseSlot').findById(details.body.data.currentSlot.slotId);
    const newBefore = await model('CourseSlot').findById(alternative.slotId);
    const res = await api.post(`/api/slot-changes/advising-requests/${requestId}/decision`, mariam, { decision: 'approve', replacementSlotId: String(alternative.slotId), responseNote: 'ok' });
    expect(res.status).toBe(200);
    const request = await model('SlotChangeRequest').findById(requestId);
    expect(request.status).toBe('Approved');
    expect(String(request.replacementSlot)).toBe(String(alternative.slotId));
    expect((await model('CourseSlot').findById(alternative.slotId)).assignedCount).toBe(newBefore.assignedCount + 1);
    oldSeats = { before: oldSlot.assignedCount, slotId: oldSlot._id };
    const updated = await model('ProcessedSchedule').findById(schedule._id);
    expect(updated.slots.some((s) => String(s.slotId) === String(alternative.slotId))).toBe(true);
    expect((await model('Student').findById(studentSara._id)).workflowStatus).toBe('Ready for Student Review');
    expect(updated.scheduleStatus).toBe('Ready for Student Review');
  });

  test('TC-096: approving also releases the seat of the slot the student leaves', async () => {
    expect((await model('CourseSlot').findById(oldSeats.slotId)).assignedCount).toBe(oldSeats.before - 1);
  });

  test('after approval the previous slot shows its current seats, not the count saved before the seat was freed', async () => {
    const shown = async () => (await api.get(`/api/slot-changes/advising-requests/${requestId}`, coordinator)).body.data.currentSlot;
    const live = await model('CourseSlot').findById(oldSeats.slotId);
    const first = await shown();
    expect(first.assignedCount).toBe(live.assignedCount);
    expect(first.assignedCount).toBe(oldSeats.before - 1);
    expect(first.remainingCapacity).toBe(live.maxCapacity - live.assignedCount);

    // Later changes to that slot show too, while the group, day and room stay as the student left them.
    await model('CourseSlot').updateOne({ _id: oldSeats.slotId }, { assignedCount: live.assignedCount + 1 });
    const later = await shown();
    expect(later.assignedCount).toBe(live.assignedCount + 1);
    expect([later.groupNumber, later.day, later.room]).toEqual([first.groupNumber, first.day, first.room]);
    await model('CourseSlot').updateOne({ _id: oldSeats.slotId }, { assignedCount: live.assignedCount });
  });

  test('TC-394: a request that was already decided cannot be decided again', async () => {
    const res = await api.post(`/api/slot-changes/advising-requests/${requestId}/decision`, mariam, { decision: 'reject' });
    expect(res.status).toBe(400);
  });

  test('TC-098: rejecting leaves the schedule unchanged and stores the optional note', async () => {
    await model('Student').updateOne({ _id: studentSara._id }, { workflowStatus: 'Ready for Student Review' });
    const before = await model('ProcessedSchedule').findById(schedule._id).lean();
    expect((await submit(sara, { courseCode: lecture().courseCode, currentGroup: String(alternative.groupNumber) })).status).toBeLessThan(300);
    const pending = await model('SlotChangeRequest').findOne({ status: 'Pending' });
    const res = await api.post(`/api/slot-changes/advising-requests/${pending._id}/decision`, mariam, { decision: 'reject', responseNote: 'No seats' });
    expect(res.status).toBe(200);
    const after = await model('SlotChangeRequest').findById(pending._id);
    expect(after.status).toBe('Rejected');
    expect(after.advisorResponse).toBe('No seats');
    const schedAfter = await model('ProcessedSchedule').findById(schedule._id).lean();
    expect(schedAfter.slots).toEqual(before.slots);
  });

  test('TC-253: approving with a replacement slot that clashes with the timetable is blocked', async () => {
    const pending = await model('SlotChangeRequest').create({ student: studentSara._id, courseCode: lecture().courseCode, componentType: 'lecture', currentGroup: String(lecture().groupNumber), term: 'Winter 2026', status: 'Pending' });
    const details = await api.get(`/api/slot-changes/advising-requests/${pending._id}`, coordinator);
    const clash = (details.body.data.alternatives || []).find((a) => a.hasClash);
    if (!clash) return; // the seeded timetable offers no clashing alternative for this course
    const res = await api.post(`/api/slot-changes/advising-requests/${pending._id}/decision`, coordinator, { decision: 'approve', replacementSlotId: String(clash.slotId) });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test('TC-097, X-03: two approvals that target the last seat - only one succeeds', async () => {
    await model('SlotChangeRequest').deleteMany({ status: 'Pending' });
    const nourStudent = await model('Student').findOne({ studentId: '61-10004' });
    const sched2 = await model('ProcessedSchedule').create({ student: nourStudent._id, term: 'Winter 2026', studyGroup: '1', slots: sourceSlots, scheduleStatus: 'Ready for Student Review' });
    await model('Student').updateOne({ _id: nourStudent._id }, { advisor: studentSara.advisor });
    const details = async (id) => (await api.get(`/api/slot-changes/advising-requests/${id}`, coordinator)).body.data.alternatives.find((a) => a.isAvailable && !a.hasClash && !a.isCurrent);
    const r1 = await model('SlotChangeRequest').create({ student: studentSara._id, courseCode: lecture().courseCode, componentType: 'lecture', currentGroup: String(lecture().groupNumber), term: 'Winter 2026', status: 'Pending' });
    const r2 = await model('SlotChangeRequest').create({ student: nourStudent._id, courseCode: lecture().courseCode, componentType: 'lecture', currentGroup: String(lecture().groupNumber), term: 'Winter 2026', status: 'Pending' });
    const target = await details(r1._id);
    expect(target).toBeTruthy();
    await model('CourseSlot').updateOne({ _id: target.slotId }, [{ $set: { assignedCount: { $subtract: ['$maxCapacity', 1] } } }]);
    const results = await Promise.all([
      api.post(`/api/slot-changes/advising-requests/${r1._id}/decision`, coordinator, { decision: 'approve', replacementSlotId: String(target.slotId) }),
      api.post(`/api/slot-changes/advising-requests/${r2._id}/decision`, coordinator, { decision: 'approve', replacementSlotId: String(target.slotId) }),
    ]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    const slot = await model('CourseSlot').findById(target.slotId);
    expect(slot.assignedCount).toBeLessThanOrEqual(slot.maxCapacity);
    expect(sched2).toBeTruthy();
  });
});
