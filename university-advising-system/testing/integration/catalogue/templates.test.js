// Requirements 28-30: standard schedule templates and group assignment
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');
const offeringService = require('../../../server/services/offeringService');
const { requiredSlotCounts } = require('../../../server/utils/slotRequirements');

// A template must hold every published course of its major, semester and term with exactly the slots its credit hours need
// (docs/api/templates.md). So the CS semester 3 groups below are built from the real published offerings: for each course
// component the slots it needs, with no two on the same day and period. The second group prefers slots the first did not use.
function combinations(list, size) {
  if (size === 0) return [[]];
  if (list.length < size) return [];
  const [head, ...rest] = list;
  return [...combinations(rest, size - 1).map((c) => [head, ...c]), ...combinations(rest, size)];
}

async function buildGroup(items, avoid = new Set()) {
  const used = new Set();
  const chosen = [];
  const solve = (i) => {
    if (i === items.length) return true;
    const { code, type, count, avail } = items[i];
    const ordered = [...avail].sort((a, b) => Number(avoid.has(String(a._id))) - Number(avoid.has(String(b._id))));
    for (const combo of combinations(ordered, count)) {
      const keys = combo.map((slot) => `${slot.day}|${slot.startTime}`);
      if (new Set(keys).size < keys.length || keys.some((k) => used.has(k))) continue;
      keys.forEach((k) => used.add(k));
      chosen.push(...combo.map((slot) => ({
        slotId: String(slot._id), courseCode: code, componentType: type, groupNumber: String(slot.groupNumber),
        day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room,
      })));
      if (solve(i + 1)) return true;
      chosen.length -= combo.length;
      keys.forEach((k) => used.delete(k));
    }
    return false;
  };
  if (!solve(0)) throw new Error('No clash-free group schedule exists for the published CS semester 3 offerings');
  return chosen;
}

async function buildSourceSlots() {
  const offerings = await offeringService.listOfferings({ termName: 'Winter 2026', major: 'CS', semester: 3, status: 'published', skipConflicts: true });
  const items = [];
  offerings.forEach((o) => {
    const need = requiredSlotCounts(o.course);
    ['lecture', 'tutorial', 'lab'].forEach((type) => {
      const avail = (o.slots || []).filter((slot) => (slot.type || slot.componentType) === type);
      const count = Math.min(need[type], avail.length);
      if (count) items.push({ code: o.course.courseCode, type, count, avail });
    });
  });
  const g1 = await buildGroup(items);
  const g2 = await buildGroup(items, new Set(g1.map((slot) => slot.slotId)));
  return { g1, g2 };
}

let coordinator;
let sourceSlots; // two complete CS semester 3 group schedules built from real, linked slots
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  sourceSlots = await buildSourceSlots();
});
afterAll(disconnect);

const body = (over = {}) => ({ major: 'CS', semester: 3, studyGroup: '1', term: 'Winter 2026', slots: [], ...over });
const assign = (studentId, studyGroup) => api.post('/api/schedules/assign-group', coordinator, { studentId, studyGroup, term: 'Winter 2026' });
const seatsById = async (slots) => {
  const ids = [...new Set(slots.map((s) => String(s.slotId)))];
  const found = await Promise.all(ids.map((id) => model('CourseSlot').findById(id)));
  return new Map(ids.map((id, i) => [id, found[i].assignedCount]));
};
const seats = async (slots) => { const map = await seatsById(slots); return slots.map((s) => map.get(String(s.slotId))); };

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

  test('TC-237: a template that uses a slot of an unpublished offering is rejected', async () => {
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
    // An incomplete schedule is refused: every course of the semester needs all its slots.
    expect((await api.put(`/api/templates/${t._id}`, coordinator, { slots: sourceSlots.g1.slice(0, 5) })).status).toBe(400);
    const res = await api.put(`/api/templates/${t._id}`, coordinator, { slots: sourceSlots.g2 });
    expect(res.status).toBe(200);
    expect((await model('ScheduleTemplate').findById(t._id)).slots).toHaveLength(sourceSlots.g2.length);
    expect((await api.put(`/api/templates/${t._id}`, coordinator, { slots: sourceSlots.g1 })).status).toBe(200);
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
    const res = await assign('67-20003', '1');
    expect(res.status).toBeLessThan(300);
    const student = await model('Student').findOne({ studentId: '67-20003' });
    expect(student.workflowStatus).toBe('Schedule Assigned');
    const schedule = await model('ProcessedSchedule').findOne({ student: student._id, term: 'Winter 2026' });
    expect(schedule.scheduleStatus).toBe('Processed');
    expect(schedule.slots.map((s) => String(s.slotId)).sort()).toEqual(sourceSlots.g1.map((s) => String(s.slotId)).sort());
    expect(await seats(sourceSlots.g1)).toEqual(before.map((n) => n + 1));
  });

  test('TC-063, TC-239: reassigning regenerates the schedule from the new group and releases the old seats', async () => {
    const oldBefore = await seatsById(sourceSlots.g1);
    const newBefore = await seatsById(sourceSlots.g2);
    const res = await assign('67-20003', '2');
    expect(res.status).toBeLessThan(300);
    const student = await model('Student').findOne({ studentId: '67-20003' });
    const schedule = await model('ProcessedSchedule').findOne({ student: student._id, term: 'Winter 2026' });
    expect(schedule.studyGroup).toBe('2');
    expect(schedule.slots.map((s) => String(s.slotId)).sort()).toEqual(sourceSlots.g2.map((s) => String(s.slotId)).sort());
    // A slot both groups share keeps its seat; the others move from the old group to the new one.
    const inG1 = new Set(sourceSlots.g1.map((s) => String(s.slotId)));
    const inG2 = new Set(sourceSlots.g2.map((s) => String(s.slotId)));
    const after = await seatsById([...sourceSlots.g1, ...sourceSlots.g2]);
    for (const id of inG2) if (!inG1.has(id)) expect(after.get(id)).toBe(newBefore.get(id) + 1);
    for (const id of inG1) if (!inG2.has(id)) expect(after.get(id)).toBe(oldBefore.get(id) - 1);
  });

  test('TC-240: assigning into a group whose seats are full is blocked', async () => {
    await model('CourseSlot').updateOne({ _id: sourceSlots.g1[0].slotId }, [{ $set: { assignedCount: '$maxCapacity' } }]);
    const res = await assign('67-20005', '1');
    expect(res.status).toBeGreaterThanOrEqual(400);
    const student = await model('Student').findOne({ studentId: '67-20005' });
    expect(student.workflowStatus).toBeNull();
    expect(await model('ProcessedSchedule').countDocuments({ student: student._id })).toBe(0);
  });

  test('TC-238: a template that already has assigned students cannot be edited', async () => {
    const t = await model('ScheduleTemplate').findOne({ major: 'CS', semester: 3, studyGroup: '2' });
    const res = await api.put(`/api/templates/${t._id}`, coordinator, { slots: sourceSlots.g2.slice(1) });
    expect(res.status).toBe(409);
  });

  test('TC-377: an advising student cannot be assigned to a standard group', async () => {
    const res = await assign('67-10001', '1');
    expect(res.status).toBe(404);
  });

  test('assigning to a group with no template is a 404', async () => {
    expect((await assign('67-20003', '9')).status).toBe(404);
  });
});
