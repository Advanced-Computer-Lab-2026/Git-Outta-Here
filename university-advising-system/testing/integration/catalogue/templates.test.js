// Requirements 28-30: standard schedule templates and group assignment
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor, knownBug } = require('../../helpers');

let coordinator;
let sourceSlots; // real, linked slots copied from the seeded CS semester 1 templates
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  const g1 = await model('ScheduleTemplate').findOne({ major: 'CS', semester: 1, studyGroup: '1', term: 'Winter 2026' }).lean();
  const g2 = await model('ScheduleTemplate').findOne({ major: 'CS', semester: 1, studyGroup: '2', term: 'Winter 2026' }).lean();
  sourceSlots = { g1: g1.slots, g2: g2.slots };
});
afterAll(disconnect);

const body = (over = {}) => ({ major: 'CS', semester: 3, studyGroup: '1', term: 'Winter 2026', slots: [], ...over });
const assign = (studentId, studyGroup) => api.post('/api/schedules/assign-group', coordinator, { studentId, studyGroup, term: 'Winter 2026' });
const seats = async (slots) => (await Promise.all(slots.map((s) => model('CourseSlot').findById(s.slotId)))).map((s) => s.assignedCount);

describe('Req 28 / 29: create and update a template', () => {
  test('TC-060: a template is saved for a major, semester and study group', async () => {
    const res = await api.post('/api/templates', coordinator, body({ slots: sourceSlots.g1 }));
    expect(res.status).toBe(201);
    expect(await model('ScheduleTemplate').countDocuments({ major: 'CS', semester: 3, studyGroup: '1' })).toBe(1);
  });

  test('a second template for the same major, semester, group and term is a 409', async () => {
    expect((await api.post('/api/templates', coordinator, body({ slots: sourceSlots.g1 }))).status).toBe(409);
  });

  test('TC-236: a template for a major or semester that does not exist is rejected', async () => {
    for (const bad of [{ major: 'MECH' }, { semester: 0 }, { semester: 'x' }]) {
      const res = await api.post('/api/templates', coordinator, body({ studyGroup: '9', ...bad }));
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
    expect(await model('ScheduleTemplate').countDocuments({ studyGroup: '9' })).toBe(0);
  });

  knownBug('BUG-009', 'TC-237: a template that uses a slot of an unpublished offering is rejected', async () => {
    const draft = await model('CourseOffering').findOne({ publicationStatus: 'draft' });
    const draftSlot = await model('CourseSlot').findOne({ offering: draft._id });
    const res = await api.post('/api/templates', coordinator, body({
      studyGroup: '8',
      slots: [{ slotId: String(draftSlot._id), courseCode: 'X', componentType: draftSlot.type, groupNumber: '1', day: draftSlot.day, startTime: draftSlot.startTime, endTime: draftSlot.endTime, room: draftSlot.room }],
    }));
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test('TC-061: an unassigned template can be updated', async () => {
    const t = await model('ScheduleTemplate').findOne({ major: 'CS', semester: 3, studyGroup: '1' });
    const res = await api.put(`/api/templates/${t._id}`, coordinator, { slots: sourceSlots.g1.slice(0, 5) });
    expect(res.status).toBe(200);
    expect((await model('ScheduleTemplate').findById(t._id)).slots).toHaveLength(5);
    await api.put(`/api/templates/${t._id}`, coordinator, { slots: sourceSlots.g1 });
  });

  test('a template with overlapping slots is refused', async () => {
    const clash = [{ ...sourceSlots.g1[0] }, { ...sourceSlots.g1[0], slotId: undefined }];
    const res = await api.post('/api/templates', coordinator, body({ studyGroup: '7', slots: clash }));
    expect(res.status).toBe(400);
  });
});

describe('Req 30: assign and reassign normal students', () => {
  beforeAll(async () => {
    expect((await api.post('/api/templates', coordinator, body({ studyGroup: '2', slots: sourceSlots.g2 }))).status).toBe(201);
  });

  test('TC-062: assigning creates a processed schedule from the group template and moves seats', async () => {
    const before = await seats(sourceSlots.g1);
    const res = await assign('64-20003', '1');
    expect(res.status).toBeLessThan(300);
    const student = await model('Student').findOne({ studentId: '64-20003' });
    expect(student.workflowStatus).toBe('Schedule Assigned');
    const schedule = await model('ProcessedSchedule').findOne({ student: student._id, term: 'Winter 2026' });
    expect(schedule.scheduleStatus).toBe('Processed');
    expect(schedule.slots.map((s) => String(s.slotId)).sort()).toEqual(sourceSlots.g1.map((s) => String(s.slotId)).sort());
    expect(await seats(sourceSlots.g1)).toEqual(before.map((n) => n + 1));
  });

  knownBug('BUG-010', 'TC-063, TC-239: reassigning regenerates the schedule from the new group and releases the old seats', async () => {
    const oldBefore = await seats(sourceSlots.g1);
    const newBefore = await seats(sourceSlots.g2);
    const res = await assign('64-20003', '2');
    expect(res.status).toBeLessThan(300);
    const student = await model('Student').findOne({ studentId: '64-20003' });
    const schedule = await model('ProcessedSchedule').findOne({ student: student._id, term: 'Winter 2026' });
    expect(schedule.studyGroup).toBe('2');
    expect(schedule.slots.map((s) => String(s.slotId)).sort()).toEqual(sourceSlots.g2.map((s) => String(s.slotId)).sort());
    expect(await seats(sourceSlots.g2)).toEqual(newBefore.map((n) => n + 1));
    expect(await seats(sourceSlots.g1)).toEqual(oldBefore.map((n) => n - 1));
  });

  knownBug('BUG-011', 'TC-240: assigning into a group whose seats are full is blocked', async () => {
    await model('CourseSlot').updateOne({ _id: sourceSlots.g1[0].slotId }, [{ $set: { assignedCount: '$maxCapacity' } }]);
    const res = await assign('64-20005', '1');
    expect(res.status).toBeGreaterThanOrEqual(400);
    const student = await model('Student').findOne({ studentId: '64-20005' });
    expect(student.workflowStatus).toBeNull();
    expect(await model('ProcessedSchedule').countDocuments({ student: student._id })).toBe(0);
  });

  test('TC-238: a template that already has assigned students cannot be edited', async () => {
    const t = await model('ScheduleTemplate').findOne({ major: 'CS', semester: 3, studyGroup: '2' });
    const res = await api.put(`/api/templates/${t._id}`, coordinator, { slots: sourceSlots.g2.slice(1) });
    expect(res.status).toBe(409);
  });

  test('TC-377: an advising student cannot be assigned to a standard group', async () => {
    const res = await assign('64-10001', '1');
    expect(res.status).toBe(404);
  });

  test('assigning to a group with no template is a 404', async () => {
    expect((await assign('64-20003', '9')).status).toBe(404);
  });
});
