const ProcessedSchedule = require('../models/ProcessedSchedule');
const Student = require('../models/Student');
const CourseSlot = require('../models/CourseSlot');
const ActivityLog = require('../models/ActivityLog');

// Template <-> student links are implicit: a student is "on" a template when their ProcessedSchedule
// has the template's term + studyGroup (and they match its major/semester).

const slotIdsOf = (slots = []) => slots.map((s) => s.slotId).filter(Boolean);

// Remaining seats = the tightest slot of the template (min of maxCapacity - assignedCount).
async function seatsLeft(tpl) {
  const ids = slotIdsOf(tpl.slots);
  if (!ids.length) return Infinity;
  const slots = await CourseSlot.find({ _id: { $in: ids } }).select('maxCapacity assignedCount').lean();
  if (!slots.length) return Infinity;
  return Math.max(0, Math.min(...slots.map((s) => s.maxCapacity - (s.assignedCount || 0))));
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

async function assignedStudents(tpl) {
  const ids = await ProcessedSchedule.find({
    term: tpl.term,
    studyGroup: String(tpl.studyGroup),
  }).distinct('student');
  if (!ids.length) return [];
  return Student.find({ _id: { $in: ids }, major: tpl.major, currentSemester: tpl.semester })
    .populate('user', 'fullName')
    .sort({ studentId: 1 });
}

// Normal students of the template's major/semester who have no schedule at all this term.
async function unassignedStudents(tpl) {
  const scheduled = await ProcessedSchedule.find({ term: tpl.term }).distinct('student');
  return Student.find({
    studentType: 'NORMAL',
    major: tpl.major,
    currentSemester: tpl.semester,
    _id: { $nin: scheduled },
  })
    .populate('user', 'fullName')
    .sort({ studentId: 1 });
}

// Point these students at the template: student fields, their schedule copy, and the audit log.
async function writeSchedules(tpl, ids, staffUserId) {
  const now = new Date();
  const slots = tpl.toObject().slots;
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

// Unassign: drop the schedule, free the seats the student actually holds, back to the pool.
async function unassign(student, term) {
  const schedule = await ProcessedSchedule.findOneAndDelete({ student: student._id, term });
  if (schedule) await releaseSeats(slotIdsOf(schedule.slots));
  student.studyGroup = undefined;
  student.workflowStatus = 'Not Assigned';
  student.blockingStep = 'None';
  await student.save();
  return !!schedule;
}

// Move to another template: reserve the new seats first so a full target never strands the student.
async function move(student, fromTpl, toTpl, staffUserId) {
  if (!(await reserveSeats(slotIdsOf(toTpl.slots)))) return false;
  const old = await ProcessedSchedule.findOne({ student: student._id, term: fromTpl.term });
  if (old) await releaseSeats(slotIdsOf(old.slots));
  await writeSchedules(toTpl, [student._id], staffUserId);
  return true;
}

module.exports = {
  seatsLeft,
  assignedStudents,
  unassignedStudents,
  assignStudents,
  unassign,
  move,
};
