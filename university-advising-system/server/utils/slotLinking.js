// Requirements: none — seed helper linking schedule slots

const CourseSlot = require('../models/CourseSlot');
const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const Course = require('../models/Course');

// Template and schedule slots are display copies (course code, type, group, day, time, room).
// Seats are only counted through `slotId`, the id of the real CourseSlot. Copies made from the
// seed data never had it, so these helpers find each slot's CourseSlot by
// term + course code + type + group number and fill it in.

const keyOf = (termName, courseCode, type, groupNumber) =>
  [termName, String(courseCode || '').trim(), String(type || '').toLowerCase(), Number(groupNumber)].join('|');

// One aggregate: every CourseSlot of the given terms, keyed as above. Also returns the set of
// ids that exist, so stale links (to deleted slots) can be spotted.
async function buildSlotIndex(termNames) {
  const rows = await CourseSlot.aggregate([
    { $lookup: { from: AcademicTerm.collection.name, localField: 'term', foreignField: '_id', as: 't' } },
    { $set: { termName: { $arrayElemAt: ['$t.name', 0] } } },
    { $match: { termName: { $in: termNames } } },
    { $lookup: { from: CourseOffering.collection.name, localField: 'offering', foreignField: '_id', as: 'o' } },
    { $lookup: { from: Course.collection.name, localField: 'o.course', foreignField: '_id', as: 'c' } },
    { $project: { termName: 1, type: 1, groupNumber: 1, courseCode: { $arrayElemAt: ['$c.courseCode', 0] } } },
  ]);
  const byKey = new Map();
  rows.forEach((r) => byKey.set(keyOf(r.termName, r.courseCode, r.type, r.groupNumber), String(r._id)));
  return { byKey, ids: new Set(rows.map((r) => String(r._id))) };
}

// Returns the slots with `slotId` filled in wherever it was missing or pointed at a deleted
// slot. Slots already linked to an existing CourseSlot are left alone.
function linkSlots(slots = [], termName, index) {
  let linked = 0;
  let unmatched = 0;
  const out = slots.map((slot) => {
    const plain = typeof slot?.toObject === 'function' ? slot.toObject() : { ...slot };
    if (plain.slotId && index.ids.has(String(plain.slotId))) return plain;
    const id = index.byKey.get(keyOf(termName, plain.courseCode, plain.componentType, plain.groupNumber));
    if (id) {
      linked += 1;
      return { ...plain, slotId: id };
    }
    unmatched += 1;
    return plain;
  });
  return { slots: out, linked, unmatched };
}

module.exports = { buildSlotIndex, linkSlots };
