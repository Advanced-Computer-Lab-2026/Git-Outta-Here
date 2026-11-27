// Requirements 77, 78: change and remove draft slots that were saved without a slotId
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let coordinator;
let term;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  term = await model('AcademicTerm').findOne({ status: 'ACTIVE' });
});
afterAll(disconnect);

// A draft with one lecture entry that has no slotId, and the CourseSlots of that course.
const setup = async () => {
  const student = await model('Student').findOne({ studentId: '64-10002' });
  const slot = await model('CourseSlot').findOne({ term: term._id, type: 'lecture' }).populate({ path: 'offering', populate: { path: 'course' } });
  const course = slot.offering.course;
  const other = await model('CourseSlot').findOne({ offering: slot.offering._id, type: 'lecture', _id: { $ne: slot._id } });
  await model('DraftSchedule').deleteMany({ student: student._id });
  await model('DraftSchedule').create({
    student: student._id,
    term: term.name,
    status: 'Draft',
    courses: [{ course: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: course.creditHours, isMandatory: false }],
    slots: [{
      courseCode: course.courseCode, componentType: 'lecture', groupNumber: slot.groupNumber,
      day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room,
    }],
  });
  return { student, slot, other, course };
};

describe('Req 77, 78: draft slots saved without a slotId', () => {
  test('TC-479: removing by the CourseSlot id finds the entry by course, component and group', async () => {
    const { student, slot } = await setup();
    const res = await api.del(`/api/advisors/students/64-10002/draft/slots/${slot._id}?term=${encodeURIComponent(term.name)}`, coordinator);
    expect(res.status).toBe(200);
    const draft = await model('DraftSchedule').findOne({ student: student._id, term: term.name });
    expect(draft.slots).toHaveLength(0);
  });

  test('TC-479: changing to another group works the same way', async () => {
    const { student, slot, other } = await setup();
    if (!other) return; // the seed always has more than one lecture group; guard against a smaller seed
    const res = await api.put('/api/advisors/students/64-10002/draft/slots', coordinator, {
      term: term.name, oldSlotId: String(slot._id), newSlotId: String(other._id),
    });
    expect(res.status).toBe(200);
    const draft = await model('DraftSchedule').findOne({ student: student._id, term: term.name });
    expect(draft.slots).toHaveLength(1);
    expect(String(draft.slots[0].slotId)).toBe(String(other._id));
    expect(String(draft.slots[0].groupNumber)).toBe(String(other.groupNumber));
  });
});

describe('Reqs 76-78: only a seat that was taken is given back, and never below zero', () => {
  const countOf = async (id) => (await model('CourseSlot').findById(id).lean()).assignedCount;

  test('TC-482: removing an entry saved without a slotId leaves the seat count unchanged', async () => {
    const { slot } = await setup();
    const before = await countOf(slot._id);
    const res = await api.del(`/api/advisors/students/64-10002/draft/slots/${slot._id}?term=${encodeURIComponent(term.name)}`, coordinator);
    expect(res.status).toBe(200);
    expect(await countOf(slot._id)).toBe(before);
  });

  test('TC-482: changing an entry saved without a slotId takes a seat on the new group only', async () => {
    const { slot, other } = await setup();
    if (!other) return; // the seed always has more than one lecture group; guard against a smaller seed
    const [oldBefore, newBefore] = [await countOf(slot._id), await countOf(other._id)];
    const res = await api.put('/api/advisors/students/64-10002/draft/slots', coordinator, {
      term: term.name, oldSlotId: String(slot._id), newSlotId: String(other._id),
    });
    expect(res.status).toBe(200);
    expect(await countOf(slot._id)).toBe(oldBefore);
    expect(await countOf(other._id)).toBe(newBefore + 1);
  });

  test('TC-482: removing a linked entry whose slot count is already zero keeps it at zero', async () => {
    const { student, slot } = await setup();
    await model('DraftSchedule').updateOne(
      { student: student._id, term: term.name },
      { $set: { 'slots.0.slotId': slot._id } }
    );
    await model('CourseSlot').updateOne({ _id: slot._id }, { $set: { assignedCount: 0 } });
    const res = await api.del(`/api/advisors/students/64-10002/draft/slots/${slot._id}?term=${encodeURIComponent(term.name)}`, coordinator);
    expect(res.status).toBe(200);
    expect(await countOf(slot._id)).toBe(0);
  });
});
