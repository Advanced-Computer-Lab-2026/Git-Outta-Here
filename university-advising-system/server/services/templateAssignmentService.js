// Requirements: 28, 29, 30 — schedule template student assignment

const ProcessedSchedule = require('../models/ProcessedSchedule');
const Student = require('../models/Student');
const CourseSlot = require('../models/CourseSlot');
const ActivityLog = require('../models/ActivityLog');
const User = require('../models/User');

// Template <-> student links are implicit: a student is "on" a template when their ProcessedSchedule
// has the template's term + studyGroup (and they match its major/semester).

const slotIdsOf = (slots = []) => slots.map((s) => s.slotId).filter(Boolean);

// Remaining seats = the tightest slot of the template (min of maxCapacity - assignedCount).
async function seatsLeft(tpl) {
  const [left] = await seatsLeftMany([tpl]);
  return left;
}

// Take `n` seats in every slot, or none. The conditional update keeps concurrent clicks from overfilling.
async function reserveSeats(slotIds, n = 1) {
  const results = await Promise.all(
    slotIds.map((id) =>
      CourseSlot.updateOne(
        { _id: id, $expr: { $lte: [{ $add: ['$assignedCount', n] }, '$maxCapacity'] } },
        { $inc: { assignedCount: n } }
      )
    )
  );
  const ok = results.map((r) => r.modifiedCount === 1);
  if (ok.every(Boolean)) return true;
  await Promise.all(
    slotIds.filter((_, i) => ok[i]).map((id) => CourseSlot.updateOne({ _id: id }, { $inc: { assignedCount: -n } }))
  );
  return false;
}

// Free seats. Accepts a list of slot ids (one seat each) or a Map of slotId -> seats to free.
async function releaseSeats(slots) {
  const counts = slots instanceof Map ? slots : new Map([...slots].map((id) => [String(id), 0]));
  if (!(slots instanceof Map)) slots.forEach((id) => counts.set(String(id), (counts.get(String(id)) || 0) + 1));
  await Promise.all(
    [...counts].map(([id, n]) =>
      CourseSlot.updateOne({ _id: id, assignedCount: { $gte: n } }, { $inc: { assignedCount: -n } })
    )
  );
}

// The database is remote (~300ms per round trip), so everything below is shaped to need as few
// sequential queries as possible: parallel reads, one aggregate instead of find + populate,
// and batched writes instead of per-student loops.

// Students of a major/semester with their name joined in, in one query (find + populate is two).
function studentsOf(major, semester) {
  return Student.aggregate([
    { $match: { major, currentSemester: semester } },
    { $sort: { studentId: 1 } },
    { $lookup: { from: User.collection.name, localField: 'user', foreignField: '_id', as: 'user' } },
    // Lookup returns an array: take the one user, then keep only its name (never password hashes etc.).
    { $set: { user: { $arrayElemAt: ['$user', 0] } } },
    { $project: { studentId: 1, studentType: 1, 'user.fullName': 1 } },
  ]);
}

// Assigned + unassigned students of a template from two parallel queries.
// Assigned: their schedule this term is in the template's group. Unassigned: normal students
// with no schedule at all this term. Both sorted by student ID.
async function roster(tpl) {
  const [schedules, students] = await Promise.all([
    ProcessedSchedule.find({ term: tpl.term }).select('student studyGroup').lean(),
    studentsOf(tpl.major, tpl.semester),
  ]);
  const groupOf = new Map(schedules.map((s) => [String(s.student), s.studyGroup]));
  const group = String(tpl.studyGroup);
  return {
    assigned: students.filter((s) => groupOf.get(String(s._id)) === group),
    unassigned: students.filter((s) => !groupOf.has(String(s._id)) && s.studentType === 'NORMAL'),
  };
}

// Seats left for several templates with one CourseSlot query.
// No linked slots → Infinity (no limit). A linked slot that no longer exists counts as 0 seats,
// because reserveSeats can never take a seat in it, so the template really is full.
async function seatsLeftMany(templates) {
  const ids = [...new Set(templates.flatMap((t) => slotIdsOf(t.slots).map(String)))];
  const slots = ids.length
    ? await CourseSlot.find({ _id: { $in: ids } }).select('maxCapacity assignedCount').lean()
    : [];
  const free = new Map(slots.map((s) => [String(s._id), s.maxCapacity - (s.assignedCount || 0)]));
  return templates.map((t) => {
    const left = slotIdsOf(t.slots).map((id) => free.get(String(id)) ?? 0);
    return left.length ? Math.max(0, Math.min(...left)) : Infinity;
  });
}

// Point these students at the template: student fields, their schedule copy, and the audit log.
async function writeSchedules(tpl, ids, staffUserId) {
  const now = new Date();
  // Works with a Mongoose document or a lean object.
  const slots = typeof tpl.toObject === 'function' ? tpl.toObject().slots : tpl.slots;
  const group = String(tpl.studyGroup);

  await Promise.all([
    Student.updateMany(
      { _id: { $in: ids } },
      { $set: { studyGroup: tpl.studyGroup, workflowStatus: 'Schedule Assigned', blockingStep: 'None', statusUpdatedAt: now } }
    ),
    ProcessedSchedule.bulkWrite(
      ids.map((id) => ({
        updateOne: {
          filter: { student: id, term: tpl.term },
          update: { $set: { studyGroup: group, slots, scheduleStatus: 'Processed' } },
          upsert: true,
        },
      }))
    ),
    staffUserId
      ? ActivityLog.insertMany(
          ids.map((id) => ({
            studentId: id,
            action: 'PROCESSED',
            scheduleVersion: 1,
            userId: staffUserId,
            actionDate: now,
            scheduleSnapshot: { term: tpl.term, studyGroup: group, slots },
          }))
        )
      : null,
  ]);
}

// Assign these students in bulk: one seat reservation, then batched writes. Returns how many were assigned.
async function assignStudents(tpl, students, staffUserId) {
  if (!students.length) return 0;
  if (!(await reserveSeats(slotIdsOf(tpl.slots), students.length))) return 0;
  await writeSchedules(tpl, students.map((s) => s._id), staffUserId);
  return students.length;
}

// Unassign students from a template in a fixed number of queries, however many there are:
// read their schedules in this group, delete them, free the seats they held, reset the students.
// Only students whose schedule is in this template's group are touched. Returns how many.
async function unassignMany(tpl, studentIds) {
  const filter = { student: { $in: studentIds }, term: tpl.term, studyGroup: String(tpl.studyGroup) };
  const schedules = await ProcessedSchedule.find(filter).select('student slots').lean();
  if (!schedules.length) return 0;

  const seats = new Map();
  schedules.forEach((sch) =>
    slotIdsOf(sch.slots).forEach((id) => seats.set(String(id), (seats.get(String(id)) || 0) + 1))
  );
  const ids = schedules.map((sch) => sch.student);
  await Promise.all([
    ProcessedSchedule.deleteMany({ _id: { $in: schedules.map((sch) => sch._id) } }),
    releaseSeats(seats),
    Student.updateMany(
      { _id: { $in: ids } },
      { $set: { workflowStatus: 'Not Assigned', blockingStep: 'None' }, $unset: { studyGroup: '' } }
    ),
  ]);
  return schedules.length;
}

// Move to another template: reserve the new seats first so a full target never strands the
// student, then free the old seats and write the new schedule together.
async function move(studentId, oldSchedule, toTpl, staffUserId) {
  if (!(await reserveSeats(slotIdsOf(toTpl.slots)))) return false;
  await Promise.all([
    releaseSeats(slotIdsOf(oldSchedule.slots)),
    writeSchedules(toTpl, [studentId], staffUserId),
  ]);
  return true;
}

module.exports = {
  seatsLeft,
  seatsLeftMany,
  roster,
  assignStudents,
  unassignMany,
  move,
};
