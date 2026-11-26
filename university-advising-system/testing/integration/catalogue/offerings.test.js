// Requirements 22-27: course offerings, slots, duplication and publication
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let admin;
let term;
let course;
beforeAll(async () => {
  await connect();
  admin = await tokenFor(A.admin.email);
  term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
  course = await model('Course').create({
    courseCode: 'OFFR 101', courseName: 'Offering Test Course', creditHours: 4, courseType: 'core', faculty: 'MET', major: 'CS',
    recommendedSemester: [3], offeringSeason: ['Winter'], prerequisites: [], lectureHours: 2, tutorialHours: 2, labHours: 0,
  });
});
afterAll(disconnect);

const slot = (over = {}) => ({ type: 'lecture', groupNumber: 1, day: 'Monday', startTime: '08:15', endTime: '09:45', room: 'Z101', maxCapacity: 40, ...over });
const payload = (over = {}) => ({
  courseId: String(course._id), termId: String(term._id), instructors: ['Dr. Offering'], eligibleGroups: [{ major: 'CS', semester: 3 }],
  slots: [slot(), slot({ type: 'tutorial', day: 'Tuesday', startTime: '10:00', endTime: '11:30', room: 'Z102', maxCapacity: 20 })], ...over,
});

let offering;

describe('Req 22 / 23: create and view offerings', () => {
  test('TC-045: an offering is created with lecture and tutorial groups; remaining capacity = max - assigned', async () => {
    const res = await api.post('/api/offerings', admin, payload());
    expect(res.status).toBe(201);
    offering = res.body.data;
    const slots = await model('CourseSlot').find({ offering: offering._id });
    expect(slots).toHaveLength(2);
    for (const s of slots) expect(s.maxCapacity - s.assignedCount).toBe(s.maxCapacity);
  });

  test('TC-046: remaining capacity is system-calculated and cannot be edited', async () => {
    const s = await model('CourseSlot').findOne({ offering: offering._id, type: 'lecture' });
    await api.put(`/api/offerings/${offering._id}/slots/${s._id}`, admin, { remainingCapacity: 999 });
    const after = await model('CourseSlot').findById(s._id);
    expect(after.toObject().remainingCapacity === undefined || after.toObject().remainingCapacity === after.maxCapacity - after.assignedCount).toBe(true);
  });

  test('TC-048, TC-231: offerings of a term are listed and an offering shows all its slots with day, time, room and capacity', async () => {
    const list = await api.get(`/api/offerings?termId=${term._id}`, admin);
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).toContain(String(offering._id));
    const one = await api.get(`/api/offerings/${offering._id}`, admin);
    expect(one.status).toBe(200);
    const slots = await api.get(`/api/offerings/${offering._id}/slots`, admin);
    expect(slots.body.data).toHaveLength(2);
    for (const s of slots.body.data) for (const key of ['type', 'groupNumber', 'day', 'startTime', 'endTime', 'room', 'maxCapacity']) expect(s).toHaveProperty(key);
  });

  test('a second offering for the same course and term is a 409', async () => {
    expect((await api.post('/api/offerings', admin, payload())).status).toBe(409);
  });

  test('TC-230: a slot with capacity 0 is rejected', async () => {
    const other = await model('Course').create({ courseCode: 'OFFR 102', courseName: 'Second Test Course', creditHours: 2, courseType: 'core', faculty: 'MET', major: 'CS', recommendedSemester: [3], offeringSeason: ['Winter'], lectureHours: 2, tutorialHours: 0, labHours: 0 });
    const res = await api.post('/api/offerings', admin, payload({ courseId: String(other._id), slots: [slot({ maxCapacity: 0, room: 'Z201' })] }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await model('CourseOffering').countDocuments({ course: other._id })).toBe(0);
  });

  test('TC-232: a slot that starts after it ends is rejected', async () => {
    const other = await model('Course').findOne({ courseCode: 'OFFR 102' });
    const res = await api.post('/api/offerings', admin, payload({ courseId: String(other._id), slots: [slot({ startTime: '11:00', endTime: '09:00', room: 'Z202' })] }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await model('CourseOffering').countDocuments({ course: other._id })).toBe(0);
  });
});

describe('Req 22: slots per group follow the contact hours (one slot per 2 hours)', () => {
  let tutOnly;
  let tutOffering;
  beforeAll(async () => {
    tutOnly = await model('Course').create({
      courseCode: 'OFFR 401', courseName: 'Tutorial Only Course', creditHours: 4, courseType: 'huma', faculty: 'MET', major: 'BOTH',
      recommendedSemester: [1], offeringSeason: ['Winter'], prerequisites: [], lectureHours: 0, tutorialHours: 4, labHours: 0,
    });
  });

  test('a 4-tutorial-hour course takes two tutorials in one group when the offering is created', async () => {
    const res = await api.post('/api/offerings', admin, payload({
      courseId: String(tutOnly._id),
      slots: [
        slot({ type: 'tutorial', day: 'Thursday', startTime: '08:15', endTime: '09:45', room: 'Z401' }),
        slot({ type: 'tutorial', day: 'Thursday', startTime: '10:00', endTime: '11:30', room: 'Z401' }),
      ],
    }));
    expect(res.status).toBe(201);
    tutOffering = res.body.data;
    expect(await model('CourseSlot').countDocuments({ offering: tutOffering._id, type: 'tutorial', groupNumber: 1 })).toBe(2);
  });

  test('a third tutorial in the same group is rejected, a tutorial in group 2 is accepted', async () => {
    const third = await api.post(`/api/offerings/${tutOffering._id}/slots`, admin,
      slot({ type: 'tutorial', day: 'Thursday', startTime: '11:45', endTime: '13:15', room: 'Z401' }));
    expect(third.status).toBe(409);
    const group2 = await api.post(`/api/offerings/${tutOffering._id}/slots`, admin,
      slot({ type: 'tutorial', groupNumber: 2, day: 'Thursday', startTime: '11:45', endTime: '13:15', room: 'Z401' }));
    expect(group2.status).toBe(201);
  });

  test('a lecture is rejected for a course with no lecture hours', async () => {
    const res = await api.post(`/api/offerings/${tutOffering._id}/slots`, admin,
      slot({ type: 'lecture', groupNumber: 2, day: 'Thursday', startTime: '13:45', endTime: '15:15', room: 'Z401' }));
    expect(res.status).toBe(400);
  });

  test('moving a slot into a group that is already full is rejected', async () => {
    const g2 = await model('CourseSlot').findOne({ offering: tutOffering._id, groupNumber: 2 });
    const res = await api.put(`/api/offerings/${tutOffering._id}/slots/${g2._id}`, admin, { groupNumber: 1 });
    expect(res.status).toBe(409);
  });

  test('a 2-lecture-hour course still allows only one lecture per group', async () => {
    const res = await api.post('/api/offerings', admin, payload({
      courseId: String((await model('Course').findOne({ courseCode: 'OFFR 102' }))._id),
      slots: [
        slot({ day: 'Thursday', startTime: '15:45', endTime: '17:15', room: 'Z402' }),
        slot({ day: 'Wednesday', startTime: '15:45', endTime: '17:15', room: 'Z402' }),
      ],
    }));
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test('the seeded German offerings give every group two tutorials and no lecture', async () => {
    const german = await model('Course').find({ courseCode: /^DE \d{3}$/ }).lean();
    expect(german.length).toBeGreaterThan(0);
    for (const c of german) {
      expect([c.lectureHours, c.tutorialHours, c.labHours]).toEqual([0, 4, 0]);
      const off = await model('CourseOffering').findOne({ course: c._id });
      if (!off) continue;
      const slots = await model('CourseSlot').find({ offering: off._id }).lean();
      expect(slots.some((s) => s.type !== 'tutorial')).toBe(false);
      const perGroup = {};
      slots.forEach((s) => { perGroup[s.groupNumber] = (perGroup[s.groupNumber] || 0) + 1; });
      Object.values(perGroup).forEach((n) => expect(n).toBe(2));
    }
  });
});

describe('Req 25 / 26: update and delete', () => {
  const lecture = () => model('CourseSlot').findOne({ offering: offering._id, type: 'lecture' });
  const tutorial = () => model('CourseSlot').findOne({ offering: offering._id, type: 'tutorial' });

  test('TC-053, TC-375: a slot can be moved and its capacity raised; remaining follows', async () => {
    const s = await lecture();
    await model('CourseSlot').updateOne({ _id: s._id }, { assignedCount: 20 });
    const res = await api.put(`/api/offerings/${offering._id}/slots/${s._id}`, admin, { maxCapacity: 60, room: 'Z150' });
    expect(res.status).toBe(200);
    const after = await lecture();
    expect(after.maxCapacity).toBe(60);
    expect(after.room).toBe('Z150');
    expect(after.maxCapacity - after.assignedCount).toBe(40);
  });

  test('TC-054: capacity cannot drop below the assigned-student count', async () => {
    const s = await lecture();
    const res = await api.put(`/api/offerings/${offering._id}/slots/${s._id}`, admin, { maxCapacity: 15 });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await lecture()).maxCapacity).toBe(60);
  });

  test('TC-055: a move that overlaps another slot in the same room is blocked', async () => {
    const t = await tutorial();
    const res = await api.put(`/api/offerings/${offering._id}/slots/${t._id}`, admin, { day: 'Monday', startTime: '09:00', endTime: '10:30', room: 'Z150' });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test('TC-057: a slot with assigned students cannot be deleted', async () => {
    const s = await lecture();
    const res = await api.del(`/api/offerings/${offering._id}/slots/${s._id}`, admin);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await model('CourseSlot').findById(s._id)).toBeTruthy();
  });

  test('TC-235: an offering with enrolled students cannot be deleted', async () => {
    const res = await api.del(`/api/offerings/${offering._id}`, admin);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await model('CourseOffering').findById(offering._id)).toBeTruthy();
  });

  test('TC-056, TC-234: once nobody is assigned, a slot and then the whole offering can be deleted', async () => {
    await model('CourseSlot').updateMany({ offering: offering._id }, { assignedCount: 0 });
    const t = await tutorial();
    expect((await api.del(`/api/offerings/${offering._id}/slots/${t._id}`, admin)).status).toBe(200);
    expect(await model('CourseSlot').findById(t._id)).toBeNull();
    expect((await api.del(`/api/offerings/${offering._id}`, admin)).status).toBe(200);
    expect(await model('CourseOffering').findById(offering._id)).toBeNull();
    expect(await model('CourseSlot').countDocuments({ offering: offering._id })).toBe(0);
  });
});

describe('Req 24: duplicate offerings into another term', () => {
  let source;
  let target;
  beforeAll(async () => {
    source = await model('AcademicTerm').findOne({ name: 'Spring 2026' });
    target = await model('AcademicTerm').findOne({ name: 'Spring 2027' });
  });
  const duplicate = (body) => api.post('/api/offerings/duplicate', admin, body);
  let firstRun;

  test('TC-371: a target term that does not exist is rejected', async () => {
    expect((await duplicate({ sourceTermId: String(source._id), targetTermId: '000000000000000000000001' })).status).toBe(404);
  });

  test('TC-372: the source and target term cannot be the same', async () => {
    expect((await duplicate({ sourceTermId: String(source._id), targetTermId: String(source._id) })).status).toBe(400);
  });

  test('TC-049, TC-050, TC-373: copies are unpublished drafts with recalculated capacity and no enrolled students', async () => {
    const sourceOfferings = await model('CourseOffering').find({ term: source._id });
    const slotsBefore = await model('CourseSlot').find({ term: source._id });
    await model('CourseSlot').updateOne({ _id: slotsBefore[0]._id }, { assignedCount: 7 });
    // Offerings already in the target (published ones included) are skipped, so only the new copies are checked.
    const existing = (await model('CourseOffering').find({ term: target._id }).select('_id').lean()).map((o) => o._id);

    const res = await duplicate({ sourceTermId: String(source._id), targetTermId: String(target._id) });
    firstRun = res.body.data;
    expect(res.status).toBeLessThan(300);
    const copies = await model('CourseOffering').find({ term: target._id, _id: { $nin: existing }, course: { $in: sourceOfferings.map((o) => o.course) } });
    expect(copies.length).toBeGreaterThan(0);
    for (const c of copies) expect(c.publicationStatus).toBe('draft');
    const copiedSlots = await model('CourseSlot').find({ offering: { $in: copies.map((c) => c._id) } });
    expect(copiedSlots.length).toBeGreaterThan(0);
    for (const s of copiedSlots) expect(s.assignedCount).toBe(0);
    expect(copiedSlots.map((s) => s.maxCapacity).sort()).toEqual(expect.arrayContaining([slotsBefore[0].maxCapacity]));
  });

  test('TC-051: room and instructor conflicts in the source (seeded demo data) are flagged in the result', async () => {
    expect(Array.isArray(firstRun.conflicts)).toBe(true);
    expect(firstRun.conflicts.length).toBeGreaterThan(0);
  });

  test('TC-052: an offering that already exists in the target is skipped, not overwritten', async () => {
    const before = await model('CourseOffering').find({ term: target._id }).lean();
    const res = await duplicate({ sourceTermId: String(source._id), targetTermId: String(target._id) });
    expect(res.status).toBeLessThan(300);
    const after = await model('CourseOffering').find({ term: target._id }).lean();
    expect(after).toHaveLength(before.length);
    expect(JSON.stringify(res.body.data)).toMatch(/skipped/i);
  });
});

describe('Req 27: publish and unpublish', () => {
  let fresh;
  beforeAll(async () => {
    const c = await model('Course').create({ courseCode: 'OFFR 103', courseName: 'Publish Test Course', creditHours: 2, courseType: 'core', faculty: 'MET', major: 'CS', recommendedSemester: [3], offeringSeason: ['Winter'], lectureHours: 2, tutorialHours: 0, labHours: 0 });
    fresh = (await api.post('/api/offerings', admin, payload({ courseId: String(c._id), slots: [slot({ room: 'Z301' })] }))).body.data;
  });
  const setStatus = (id, status) => api.patch(`/api/offerings/${id}/publish`, admin, { status });

  test('TC-058: an unpublished offering can be published and unpublished', async () => {
    expect((await setStatus(fresh._id, 'published')).status).toBe(200);
    expect((await model('CourseOffering').findById(fresh._id)).publicationStatus).toBe('published');
    expect((await setStatus(fresh._id, 'draft')).status).toBe(200);
    expect((await model('CourseOffering').findById(fresh._id)).publicationStatus).toBe('draft');
  });

  test('TC-059: unpublishing is blocked when it would invalidate a processed schedule', async () => {
    const processed = await model('ProcessedSchedule').findOne({ 'slots.slotId': { $exists: true, $ne: null } });
    expect(processed).toBeTruthy();
    const slotId = processed.slots.find((s) => s.slotId).slotId;
    const courseSlot = await model('CourseSlot').findById(slotId);
    const target = await model('CourseOffering').findById(courseSlot.offering);
    await model('CourseOffering').updateOne({ _id: target._id }, { publicationStatus: 'published' });
    const res = await setStatus(target._id, 'draft');
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await model('CourseOffering').findById(target._id)).publicationStatus).toBe('published');
  });
});

describe('Req 27: publishing needs every component slot of every group', () => {
  // OFFR 104: 2 lecture hours + 2 tutorial hours, so each group needs 1 lecture and 1 tutorial slot.
  let c;
  let n = 0;
  beforeAll(async () => {
    c = await model('Course').create({ courseCode: 'OFFR 104', courseName: 'Publish Completeness Course', creditHours: 4, courseType: 'core', faculty: 'MET', major: 'CS', recommendedSemester: [3], offeringSeason: ['Winter'], lectureHours: 2, tutorialHours: 2, labHours: 0 });
  });
  const setStatus = (id, status) => api.patch(`/api/offerings/${id}/publish`, admin, { status });
  // Offerings and slots are written directly so slot-conflict rules do not interfere with this check.
  const makeOffering = async (slots) => {
    await model('CourseOffering').deleteMany({ course: c._id, term: term._id });
    const off = await model('CourseOffering').create({ course: c._id, term: term._id, instructors: ['Dr. Offering'], eligibleGroups: [{ major: 'CS', semester: 3 }] });
    for (const [type, groupNumber] of slots) {
      n += 1;
      await model('CourseSlot').create({ offering: off._id, term: term._id, type, groupNumber, day: 'Thursday', startTime: '08:15', endTime: '09:45', room: `P${n}`, maxCapacity: 30 });
    }
    return off;
  };

  test('an offering with no slots cannot be published', async () => {
    const off = await makeOffering([]);
    const res = await setStatus(off._id, 'published');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/no slots/i);
    expect((await model('CourseOffering').findById(off._id)).publicationStatus).toBe('draft');
  });

  test('a group missing a component blocks publishing and the message names the group', async () => {
    const off = await makeOffering([['lecture', 1], ['tutorial', 1], ['lecture', 2], ['tutorial', 2], ['tutorial', 3]]);
    const res = await setStatus(off._id, 'published');
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Group 3: lecture 0 of 1');
    expect(res.body.message).not.toContain('Group 1');
    expect((await model('CourseOffering').findById(off._id)).publicationStatus).toBe('draft');
  });

  test('publishing through the offering update is blocked the same way', async () => {
    const off = await makeOffering([['lecture', 1]]);
    const res = await api.put(`/api/offerings/${off._id}`, admin, { publicationStatus: 'published' });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Group 1: tutorial 0 of 1');
    expect((await model('CourseOffering').findById(off._id)).publicationStatus).toBe('draft');
  });

  test('an offering whose every group has all its slots can be published', async () => {
    const off = await makeOffering([['lecture', 1], ['tutorial', 1], ['lecture', 2], ['tutorial', 2]]);
    expect((await setStatus(off._id, 'published')).status).toBe(200);
    expect((await model('CourseOffering').findById(off._id)).publicationStatus).toBe('published');
  });
});
