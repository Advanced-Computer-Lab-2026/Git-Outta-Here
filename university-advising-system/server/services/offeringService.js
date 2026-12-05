// Requirements: 22–27, 130, 133 — course offering management

const mongoose = require('mongoose');
const Course = require('../models/Course');
const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const CourseSlot = require('../models/CourseSlot');
const { slotsForHours } = require('../utils/slotRequirements');
const ServiceError = require('../utils/serviceError');
const summerRules = require('./summerOfferingRules');
const DraftSchedule = require('../models/DraftSchedule');
const ProcessedSchedule = require('../models/ProcessedSchedule');


const isId = (value) => mongoose.Types.ObjectId.isValid(value);
const toMinutes = (time) => {
  const [h, m] = String(time).split(':').map(Number);
  return h * 60 + m;
};
const overlaps = (a, b) =>
  toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime);

const describe = (s) => `${s.type} group ${s.groupNumber} (${s.day} ${s.startTime}-${s.endTime}, room ${s.room})`;

const summarize = (slots) =>
  slots.reduce(
    (acc, s) => {
      acc.slotCounts[s.type] += 1;
      acc.totalCapacity += s.maxCapacity;
      acc.totalAssigned += s.assignedCount;
      acc.totalRemaining += s.remainingCapacity;
      return acc;
    },
    { slotCounts: { lecture: 0, tutorial: 0, lab: 0 }, totalCapacity: 0, totalAssigned: 0, totalRemaining: 0 }
  );

function getSlotInstructors(s) {
  const result = [];
  if (s.instructor && String(s.instructor).trim()) {
    result.push(String(s.instructor).trim());
  } else if (Array.isArray(s.offering?.instructors)) {
    s.offering.instructors.forEach((ins) => {
      if (ins && String(ins).trim()) result.push(String(ins).trim());
    });
  }
  return result;
}

/**
 * Detects schedule conflicts (room double-bookings and instructor overlaps) across slots.
 * Returns a Map: offeringIdString -> Set of conflict message strings.
 */
/** A slot of an offering cancelled at Summer finalization (Req. 135) frees its room and instructor. */
const isInUse = (slot) => slot.offering?.publicationStatus !== 'cancelled';

function detectScheduleConflicts(allSlots = []) {
  const slots = allSlots.filter(isInUse);
  const conflictsByOffering = new Map();

  for (let i = 0; i < slots.length; i++) {
    const s1 = slots[i];
    const off1 = s1.offering;
    const off1Id = String(off1?._id || off1 || '');
    const code1 = off1?.course?.courseCode || off1?.course?.code || 'Course';

    if (off1Id && !conflictsByOffering.has(off1Id)) {
      conflictsByOffering.set(off1Id, new Set());
    }

    for (let j = i + 1; j < slots.length; j++) {
      const s2 = slots[j];
      const off2 = s2.offering;
      const off2Id = String(off2?._id || off2 || '');
      const code2 = off2?.course?.courseCode || off2?.course?.code || 'Course';

      if (off2Id && !conflictsByOffering.has(off2Id)) {
        conflictsByOffering.set(off2Id, new Set());
      }

      // Check same term
      const t1 = String(s1.term?._id || s1.term || '');
      const t2 = String(s2.term?._id || s2.term || '');
      if (t1 && t2 && t1 !== t2) continue;

      // Check same day and time overlap
      if (s1.day !== s2.day || !overlaps(s1, s2)) continue;

      const time1 = `${s1.day} ${s1.startTime}–${s1.endTime}`;
      const time2 = `${s2.day} ${s2.startTime}–${s2.endTime}`;

      // 1. Room conflict
      const r1 = String(s1.room || '').trim().toUpperCase();
      const r2 = String(s2.room || '').trim().toUpperCase();
      if (r1 && r2 && r1 === r2) {
        if (off1Id && off2Id && off1Id !== off2Id) {
          conflictsByOffering.get(off1Id)?.add(`Room Conflict: Room ${r1} double-booked between ${code1} & ${code2} (${time1})`);
          conflictsByOffering.get(off2Id)?.add(`Room Conflict: Room ${r2} double-booked between ${code2} & ${code1} (${time2})`);
        } else if (off1Id && String(s1._id) !== String(s2._id)) {
          conflictsByOffering.get(off1Id)?.add(`Room Conflict: Room ${r1} double-booked in ${code1} (${time1})`);
        }
      }

      // 2. Instructor conflict
      const insts1 = getSlotInstructors(s1);
      const insts2 = getSlotInstructors(s2);
      const commonInsts = insts1.filter((i1) =>
        insts2.some((i2) => i1.toLowerCase() === i2.toLowerCase())
      );

      commonInsts.forEach((ins) => {
        if (off1Id && off2Id && off1Id !== off2Id) {
          conflictsByOffering.get(off1Id)?.add(`Instructor Conflict: ${ins} double-booked between ${code1} & ${code2} (${time1})`);
          conflictsByOffering.get(off2Id)?.add(`Instructor Conflict: ${ins} double-booked between ${code2} & ${code1} (${time2})`);
        } else if (off1Id && String(s1._id) !== String(s2._id)) {
          conflictsByOffering.get(off1Id)?.add(`Instructor Conflict: ${ins} double-booked in ${code1} (${time1})`);
        }
      });
    }
  }

  return conflictsByOffering;
}

function getContactHourSplit(creditHours) {
  const ch = Number(creditHours) || 0;
  switch (ch) {
    case 6:
      return { lectureHours: 2, tutorialHours: 2, labHours: 2 };
    case 4:
      return { lectureHours: 2, tutorialHours: 2, labHours: 0 };
    case 8:
      return { lectureHours: 4, tutorialHours: 4, labHours: 0 };
    case 5:
      return { lectureHours: 3, tutorialHours: 2, labHours: 0 };
    case 3:
      return { lectureHours: 1, tutorialHours: 2, labHours: 0 };
    case 2:
      return { lectureHours: 2, tutorialHours: 0, labHours: 0 };
    case 7:
      return { lectureHours: 3, tutorialHours: 2, labHours: 2 };
    case 1:
      return { lectureHours: 1, tutorialHours: 0, labHours: 0 };
    default: {
      const lectureHours = Math.ceil(ch / 2);
      return {
        lectureHours,
        tutorialHours: Math.max(0, ch - lectureHours),
        labHours: 0,
      };
    }
  }
}

function getCourseHourSplit(course) {
  const rawLec = Number(course?.lectureHours) || 0;
  const rawTut = Number(course?.tutorialHours) || 0;
  const rawLab = Number(course?.labHours) || 0;
  const hasExplicit = rawLec > 0 || rawTut > 0 || rawLab > 0;
  return hasExplicit
    ? { lectureHours: rawLec, tutorialHours: rawTut, labHours: rawLab }
    : getContactHourSplit(Number(course?.creditHours) || 0);
}

// How many slots of each type one group gets: every 2 contact hours is one slot, rounded up (the same rule the
// advising validation and group schedules use). A course with no hours at all gets a single lecture.
function slotsPerGroup(course) {
  if (!course) return { lecture: 1, tutorial: 1, lab: 1 };
  const split = getCourseHourSplit(course);
  const counts = {
    lecture: slotsForHours(split.lectureHours),
    tutorial: slotsForHours(split.tutorialHours),
    lab: slotsForHours(split.labHours),
  };
  if (!counts.lecture && !counts.tutorial && !counts.lab) counts.lecture = 1;
  return counts;
}

function getApplicableSlotTypes(course) {
  if (!course) return ['lecture', 'tutorial', 'lab'];
  const counts = slotsPerGroup(course);
  return CourseSlot.SLOT_TYPES.filter((type) => counts[type] > 0);
}

const groupLimitMessage = (courseCode, type, groupNumber, limit) =>
  `${courseCode || 'This course'} needs ${limit} ${type} slot${limit === 1 ? '' : 's'} per group, and ${type} group ${groupNumber} already has ${limit}.`;

/**
 * Derives eligible major/semester groups from Course details (major and recommendedSemester).
 * Major 'BOTH' expands to both CS and DMET groups.
 */
function deriveEligibleGroupsFromCourse(course) {
  if (!course) return [{ major: 'CS', semester: 1 }];
  const rawMajor = String(course.major || 'BOTH').toUpperCase();
  const majors = rawMajor === 'CS' ? ['CS']
               : rawMajor === 'DMET' ? ['DMET']
               : ['CS', 'DMET']; // 'BOTH' or unspecified

  const semesters = (Array.isArray(course.recommendedSemester) && course.recommendedSemester.length > 0)
    ? course.recommendedSemester
    : [1];

  const groups = [];
  semesters.forEach((sem) => {
    const s = Number(sem);
    if (Number.isInteger(s) && s >= 1 && s <= 10) {
      majors.forEach((m) => {
        groups.push({ major: m, semester: s });
      });
    }
  });

  return groups.length > 0 ? groups : [{ major: 'CS', semester: 1 }];
}

/** Validates and normalizes the request body. Throws 400 with every problem found. */
function normalizePayload(body = {}) {
  const errors = [];

  const courseId = body.courseId || body.course;
  const termId = body.termId || body.term;

  if (!isId(courseId)) errors.push('A valid courseId is required.');
  if (!isId(termId)) errors.push('A valid termId is required.');

  const instructors = [
    ...new Set(
      (Array.isArray(body.instructors) ? body.instructors : [])
        .map((name) => String(name ?? '').trim())
        .filter(Boolean)
    ),
  ];
  if (!instructors.length) errors.push('At least one instructor is required.');

  const seenGroups = new Set();
  const eligibleGroups = [];
  if (Array.isArray(body.eligibleGroups) && body.eligibleGroups.length > 0) {
    body.eligibleGroups.forEach((g, i) => {
      const major = String(g?.major ?? '').trim().toUpperCase();
      const semester = Number(g?.semester);
      if (!major || !Number.isInteger(semester) || semester < 1 || semester > 10) {
        errors.push(`Eligible group #${i + 1}: a major and a semester between 1 and 10 are required.`);
        return;
      }
      const key = `${major}-${semester}`;
      if (!seenGroups.has(key)) {
        seenGroups.add(key);
        eligibleGroups.push({ major, semester });
      }
    });
  }

  const rawSlots = Array.isArray(body.slots) ? body.slots : [];
  const slots = rawSlots.map((s) => ({
    type: String(s?.type ?? '').toLowerCase(),
    groupNumber: Number(s?.groupNumber ?? s?.group),
    day: s?.day,
    startTime: String(s?.startTime ?? ''),
    endTime: String(s?.endTime ?? ''),
    room: String(s?.room ?? '').trim().toUpperCase(),
    instructor: String(s?.instructor ?? '').trim() || (instructors[0] || ''),
    maxCapacity: Number(s?.maxCapacity ?? s?.capacity),
  }));

  slots.forEach((s, i) => {
    const label = `Slot #${i + 1}`;
    if (!CourseSlot.SLOT_TYPES.includes(s.type)) errors.push(`${label}: type must be lecture, tutorial or lab.`);
    if (!Number.isInteger(s.groupNumber) || s.groupNumber < 1) errors.push(`${label}: group number must be a positive whole number.`);
    if (!CourseSlot.DAYS.includes(s.day)) errors.push(`${label}: day must be one of ${CourseSlot.DAYS.join(', ')}.`);
    if (!CourseSlot.TIME_REGEX.test(s.startTime) || !CourseSlot.TIME_REGEX.test(s.endTime)) {
      errors.push(`${label}: start and end times must use the HH:mm format.`);
    } else if (toMinutes(s.startTime) >= toMinutes(s.endTime)) {
      errors.push(`${label}: end time must be after start time.`);
    }
    if (!s.room) errors.push(`${label}: location is required.`);
    if (!Number.isInteger(s.maxCapacity) || s.maxCapacity < 1) errors.push(`${label}: maximum capacity must be a positive whole number.`);
  });

  if (errors.length) throw new ServiceError(400, errors.join(' '), errors);

  return { courseId, termId, instructors, eligibleGroups, slots };
}

/** Full offering with populated course/term, all slots and a capacity summary (used by Req 22 and Req 23). */
async function getOfferingDetails(id) {
  if (!isId(id)) throw new ServiceError(400, 'Invalid offering id.');

  const offering = await CourseOffering.findById(id).populate('course').populate('term');
  if (!offering) throw new ServiceError(404, 'Course offering not found.');

  const defaultInstructor = Array.isArray(offering.instructors) && offering.instructors.length > 0
    ? offering.instructors[0]
    : '';

  const slots = (await CourseSlot.find({ offering: offering._id }).sort({ type: 1, groupNumber: 1 })).map((s) => {
    const slotJson = s.toJSON();
    slotJson.componentType = slotJson.type;
    if (!slotJson.instructor && defaultInstructor) {
      slotJson.instructor = defaultInstructor;
    }
    return slotJson;
  });

  const termId = offering.term?._id || offering.term;
  let conflicts = [];
  if (termId) {
    const allTermSlots = await CourseSlot.find({ term: termId })
      .populate({ path: 'offering', select: 'course instructors publicationStatus', populate: { path: 'course', select: 'courseCode courseName code name' } })
      .lean();
    const conflictsByOffering = detectScheduleConflicts(allTermSlots);
    conflicts = Array.from(conflictsByOffering.get(String(offering._id)) || []);
  }

  return { ...offering.toJSON(), slots, summary: summarize(slots), conflicts };
}

async function createOffering(body, userId) {
  const data = normalizePayload(body);

  const [course, term] = await Promise.all([Course.findById(data.courseId), AcademicTerm.findById(data.termId)]);
  if (!course) throw new ServiceError(404, 'Course not found in the catalogue.');
  if (!term) throw new ServiceError(404, 'Academic term not found.');
  summerRules.assertVotingListOpen(term);

  // Auto-derive eligible groups from course info if not explicitly provided
  if (!data.eligibleGroups || data.eligibleGroups.length === 0) {
    data.eligibleGroups = deriveEligibleGroupsFromCourse(course);
  }
  if (!data.eligibleGroups.length) {
    throw new ServiceError(400, 'At least one eligible major/semester group is required.');
  }

  if (await CourseOffering.exists({ course: course._id, term: term._id })) {
    throw new ServiceError(
      409,
      `Duplicate offering: "${course.courseCode} — ${course.courseName}" already has an offering in ${term.name}.`
    );
  }

  // Room and instructor clashes inside the submitted slots.
  const clashes = [];
  const applicableTypes = getApplicableSlotTypes(course);
  data.slots.forEach((s, i) => {
    if (!applicableTypes.includes(s.type)) {
      const prettyTypes = applicableTypes.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' or ');
      clashes.push(`Slot #${i + 1}: ${course.courseCode || 'Course'} does not include ${s.type} sections. Applicable section type(s): ${prettyTypes}.`);
    }
  });

  // Each group gets at most its required number of slots per type.
  const perGroup = slotsPerGroup(course);
  const seenPerGroup = new Map();
  data.slots.forEach((s, i) => {
    const key = `${s.type}-${s.groupNumber}`;
    const count = (seenPerGroup.get(key) || 0) + 1;
    seenPerGroup.set(key, count);
    const limit = perGroup[s.type] || 0;
    if (limit > 0 && count > limit) {
      clashes.push(`Slot #${i + 1}: ${groupLimitMessage(course.courseCode, s.type, s.groupNumber, limit)}`);
    }
  });

  data.slots.forEach((a, i) => {
    data.slots.slice(i + 1).forEach((b) => {
      if (a.day === b.day && overlaps(a, b)) {
        if (a.room === b.room) {
          clashes.push(`Location ${a.room} is double-booked: ${describe(a)} overlaps ${describe(b)}.`);
        }
        if (a.instructor && b.instructor && a.instructor.toLowerCase() === b.instructor.toLowerCase()) {
          clashes.push(`Instructor ${a.instructor} is double-booked: ${describe(a)} overlaps ${describe(b)}.`);
        }
      }
    });
  });

  // Room and instructor clashes against every existing slot in the same term.
  if (data.slots.length > 0) {
    const existing = await CourseSlot.find({
      term: term._id,
      day: { $in: [...new Set(data.slots.map((s) => s.day))] },
    })
      .populate({ path: 'offering', select: 'course instructors publicationStatus', populate: { path: 'course', select: 'courseCode code' } })
      .lean();

    data.slots.forEach((s) => {
      existing.filter(isInUse).forEach((e) => {
        if (e.day === s.day && overlaps(s, e)) {
          const otherCourseCode = e.offering?.course?.courseCode || e.offering?.course?.code || 'another course';
          if (String(e.room || '').toUpperCase() === s.room) {
            clashes.push(
              `Location ${s.room} is already used on ${s.day} ${e.startTime}-${e.endTime} by ${otherCourseCode} (${e.type} group ${e.groupNumber}).`
            );
          }
          if (s.instructor) {
            const existingInstructors = e.instructor
              ? [e.instructor]
              : (Array.isArray(e.offering?.instructors) ? e.offering.instructors : []);
            const hasInstConflict = existingInstructors.some(
              (inst) => String(inst).trim().toLowerCase() === s.instructor.toLowerCase()
            );
            if (hasInstConflict) {
              clashes.push(
                `Instructor ${s.instructor} is already assigned on ${s.day} ${e.startTime}-${e.endTime} in ${otherCourseCode} (${e.type} group ${e.groupNumber}).`
              );
            }
          }
        }
      });
    });
  }

  if (clashes.length) throw new ServiceError(409, clashes[0], clashes);

  // Standalone MongoDB has no multi-document transactions, so clean up manually if the slot insert fails.
  let offering;
  try {
    offering = await CourseOffering.create({
      course: course._id,
      term: term._id,
      instructors: data.instructors,
      eligibleGroups: data.eligibleGroups,
      publicationStatus: 'draft',
      createdBy: userId,
    });
    await CourseSlot.insertMany(data.slots.map((s) => ({ ...s, offering: offering._id, term: term._id })));
  } catch (err) {
    if (offering) {
      await CourseSlot.deleteMany({ offering: offering._id });
      await CourseOffering.deleteOne({ _id: offering._id });
    }
    if (err.code === 11000) {
      throw new ServiceError(409, 'This course already has an offering in the selected term, or a slot group is duplicated.');
    }
    throw err;
  }

  return getOfferingDetails(offering._id);
}

/** Offerings of one academic term, each with a capacity summary and slots. Optional publication-status filter. */
async function listOfferings({ termId, termName, major, semester, status, skipConflicts = false } = {}) {
  let resolvedTermId = termId;

  if (termName && !resolvedTermId) {
    if (['current', 'active'].includes(termName.toLowerCase())) {
      let activeTerm = await AcademicTerm.findOne({ status: 'ACTIVE' });
      if (!activeTerm) {
        const today = new Date();
        activeTerm = await AcademicTerm.findOne({
          termStart: { $lte: today },
          termEnd: { $gte: today },
        });
      }
      if (!activeTerm) {
        activeTerm = await AcademicTerm.findOne().sort({ termStart: -1 });
      }
      if (activeTerm) resolvedTermId = activeTerm._id;
    } else {
      const termDoc = await AcademicTerm.findOne({ name: new RegExp(`^${termName.trim()}$`, 'i') });
      if (termDoc) {
        resolvedTermId = termDoc._id;
      }
    }
  }

  if (resolvedTermId && !isId(resolvedTermId)) throw new ServiceError(400, 'A valid termId query parameter is required.');
  if (status && !CourseOffering.PUBLICATION_STATUSES.includes(status)) {
    throw new ServiceError(400, `status must be one of: ${CourseOffering.PUBLICATION_STATUSES.join(', ')}.`);
  }
  if (resolvedTermId && !(await AcademicTerm.exists({ _id: resolvedTermId }))) {
    throw new ServiceError(404, 'Academic term not found.');
  }

  const filter = {
    ...(resolvedTermId && { term: resolvedTermId }),
    ...(status && { publicationStatus: status }),
  };

  if (major || semester !== undefined) {
    const groupMatch = {};
    if (major) {
      groupMatch.major = { $in: [String(major).trim().toUpperCase(), 'BOTH'] };
    }
    if (semester !== undefined && semester !== null && semester !== '') {
      const parsedSem = Number(semester);
      if (!Number.isNaN(parsedSem)) {
        groupMatch.semester = parsedSem;
      }
    }
    filter.eligibleGroups = { $elemMatch: groupMatch };
  }
  const offerings = await CourseOffering.find(filter)
    .populate('course', 'courseCode courseName creditHours lectureHours tutorialHours labHours courseType major recommendedSemester')
    .populate('term', 'name');

  const slots = await CourseSlot.find({ offering: { $in: offerings.map((o) => o._id) } });
  const slotsByOffering = new Map();
  slots.forEach((s) => {
    const key = String(s.offering);
    if (!slotsByOffering.has(key)) slotsByOffering.set(key, []);
    const slotJson = s.toJSON();
    slotJson.componentType = slotJson.type;
    slotsByOffering.get(key).push(slotJson);
  });

  const termIds = [...new Set(offerings.map((o) => String(o.term?._id || o.term)).filter(Boolean))];
  const allTermSlots = !skipConflicts && termIds.length > 0
    ? await CourseSlot.find({ term: { $in: termIds } })
        .populate({ path: 'offering', select: 'course instructors publicationStatus', populate: { path: 'course', select: 'courseCode courseName code name' } })
        .lean()
    : [];

  const conflictsByOffering = detectScheduleConflicts(allTermSlots);

  return offerings
    .map((o) => {
      const defaultInst = Array.isArray(o.instructors) && o.instructors.length > 0 ? o.instructors[0] : '';
      const offeringSlots = (slotsByOffering.get(String(o._id)) ?? []).map((slotJson) => ({
        ...slotJson,
        instructor: slotJson.instructor || defaultInst,
      }));
      const conflicts = Array.from(conflictsByOffering.get(String(o._id)) || []);
      return {
        ...o.toJSON(),
        slots: offeringSlots,
        summary: summarize(offeringSlots),
        conflicts,
      };
    })
    .sort((a, b) => (a.course?.courseCode ?? '').localeCompare(b.course?.courseCode ?? ''));
}

/** Deletes an offering and all of its slots. Blocked while any slot has assigned students. */
async function deleteOffering(id) {
  if (!isId(id)) throw new ServiceError(400, 'Invalid offering id.');

  const offering = await CourseOffering.findById(id);
  if (!offering) throw new ServiceError(404, 'Course offering not found.');
  const summerTerm = await summerRules.summerTermOf(offering);
  if (summerTerm) {
    await summerRules.assertNoRegistrations(offering._id, 'delete offering');
    summerRules.assertVotingListOpen(summerTerm);
  }

  const assignedSlots = await CourseSlot.find({ offering: offering._id, assignedCount: { $gt: 0 } });
  if (assignedSlots.length) {
    throw new ServiceError(
      409,
      'Cannot delete offering: Students are assigned to its slots. Unassign students first.',
      assignedSlots.map((s) => `${describe(s)} has ${s.assignedCount} assigned student(s).`)
    );
  }

  // Only delete slots that are still empty, so a seat assigned at this exact moment is never removed.
  const { deletedCount } = await CourseSlot.deleteMany({ offering: offering._id, assignedCount: 0 });
  if (await CourseSlot.exists({ offering: offering._id })) {
    throw new ServiceError(409, 'A student was assigned to this offering while it was being deleted. Nothing further was removed.');
  }

  await offering.deleteOne();
  return { id: offering._id, deletedSlots: deletedCount };
}

/** Deletes one slot of an offering. Blocked while it has assigned students. */
async function deleteSlot(offeringId, slotId) {
  if (!isId(offeringId) || !isId(slotId)) throw new ServiceError(400, 'Invalid offering or slot id.');

  // Atomic: only matches while the slot is still empty.
  const deleted = await CourseSlot.findOneAndDelete({ _id: slotId, offering: offeringId, assignedCount: 0 });
  if (deleted) return { id: deleted._id };

  const slot = await CourseSlot.findOne({ _id: slotId, offering: offeringId });
  if (!slot) throw new ServiceError(404, 'Slot not found in this offering.');

  throw new ServiceError(
    409,
    'Cannot delete slot: Students are assigned to this slot. Unassign students first.',
    [`${describe(slot)} has ${slot.assignedCount} assigned student(s).`]
  );
}

/**
 * Req. 27: an offering cannot be unpublished while that would invalidate a student's schedule.
 * Blocks when students are assigned to its slots, or when any draft (Draft, Ready for Student Review,
 * Ready to Process, Reopened) or processed schedule still lists one of its slots.
 */
async function assertCanUnpublish(offering) {
  const slots = await CourseSlot.find({ offering: offering._id });
  const problems = slots.filter((s) => s.assignedCount > 0).map((s) => `${describe(s)} has ${s.assignedCount} assigned student(s).`);

  const slotIds = slots.map((s) => s._id);
  const slotIdStrings = slotIds.map(String);
  if (slotIds.length) {
    const [drafts, processed] = await Promise.all([
      DraftSchedule.countDocuments({ 'slots.slotId': { $in: slotIds } }),
      ProcessedSchedule.countDocuments({ 'slots.slotId': { $in: slotIdStrings } }),
    ]);
    if (drafts) problems.push(`${drafts} draft schedule(s) include this offering's slots.`);
    if (processed) problems.push(`${processed} processed schedule(s) include this offering's slots.`);
  }

  if (problems.length) {
    throw new ServiceError(
      409,
      'Cannot unpublish: this offering is used by active or processed schedules. Remove it from those schedules first.',
      problems
    );
  }
}

/**
 * An offering can only be published when it has slots and every group that has a slot holds all the
 * slots of every component the course has (one slot per 2 contact hours, see slotsPerGroup).
 * Example: tutorial groups 1-3 but lecture groups 1-2 blocks publishing (group 3 has no lecture).
 */
async function assertCanPublish(offering) {
  const course = offering.course && offering.course.courseCode !== undefined
    ? offering.course
    : await Course.findById(offering.course).lean();
  const courseCode = course?.courseCode || 'This offering';
  const slots = await CourseSlot.find({ offering: offering._id }).select('type groupNumber').lean();

  if (!slots.length) {
    throw new ServiceError(
      400,
      `Cannot publish ${courseCode}: it has no slots. Add the lecture, tutorial and lab slots of every group first.`,
      ['No slots.']
    );
  }

  const needed = slotsPerGroup(course);
  const types = CourseSlot.SLOT_TYPES.filter((type) => needed[type] > 0);
  const counts = new Map();
  slots.forEach((s) => {
    if (!counts.has(s.groupNumber)) counts.set(s.groupNumber, { lecture: 0, tutorial: 0, lab: 0 });
    counts.get(s.groupNumber)[s.type] += 1;
  });

  const problems = [];
  [...counts.keys()].sort((a, b) => a - b).forEach((group) => {
    const have = counts.get(group);
    const missing = types
      .filter((type) => have[type] < needed[type])
      .map((type) => `${type} ${have[type]} of ${needed[type]}`);
    if (missing.length) problems.push(`Group ${group}: ${missing.join(', ')}`);
  });

  if (problems.length) {
    throw new ServiceError(
      400,
      `Cannot publish ${courseCode}: every group needs all its slots. ${problems.join('; ')}.`,
      problems
    );
  }
}

/**
 * Applies a publication change after its rules. A Summer offering has its own (Req. 133): it is published after
 * voting with a minimum enrolment, never withdrawn while students are registered, and cancelled only by
 * finalization once published. Returns the Summer term when this change published a Summer offering.
 */
async function applyPublication(offering, status, minEnrollment) {
  if (!CourseOffering.PUBLICATION_STATUSES.includes(status)) {
    throw new ServiceError(400, `Status must be one of: ${CourseOffering.PUBLICATION_STATUSES.join(', ')}.`);
  }
  const term = await summerRules.summerTermOf(offering);
  const publishing = status === 'published' && offering.publicationStatus !== 'published';
  if (term) {
    if (offering.publicationStatus === 'cancelled' && status !== 'cancelled') {
      throw new ServiceError(409, 'This offering was cancelled at finalization and cannot be reopened.');
    }
    if (status !== 'published' && offering.publicationStatus === 'published') {
      await summerRules.assertNoRegistrations(offering._id, status === 'draft' ? 'unpublish' : 'cancel offering');
    }
    if (publishing) offering.minEnrollment = await summerRules.assertCanPublishSummer(offering, term, minEnrollment);
  }
  if (status === 'draft' && offering.publicationStatus === 'published') await assertCanUnpublish(offering);
  if (publishing) await assertCanPublish(offering);
  offering.publicationStatus = status;
  return term && publishing ? term : null;
}

async function updatePublicationStatus(id, status, { minEnrollment } = {}) {
  if (!isId(id)) throw new ServiceError(400, 'Invalid offering id.');
  if (!CourseOffering.PUBLICATION_STATUSES.includes(status)) {
    throw new ServiceError(400, `Status must be one of: ${CourseOffering.PUBLICATION_STATUSES.join(', ')}.`);
  }

  const offering = await CourseOffering.findById(id);
  if (!offering) throw new ServiceError(404, 'Course offering not found.');

  const openedSummerTerm = await applyPublication(offering, status, minEnrollment);
  await offering.save();
  if (openedSummerTerm) await summerRules.announceRegistrationOpen(openedSummerTerm);
  return { id: offering._id, publicationStatus: offering.publicationStatus };
}

async function updateOffering(id, updateData) {
  if (!isId(id)) throw new ServiceError(400, 'Invalid offering id.');
  const offering = await CourseOffering.findById(id);
  if (!offering) throw new ServiceError(404, 'Course offering not found.');

  const { instructors, eligibleGroups, publicationStatus } = updateData;

  if (instructors) {
    const normalized = [...new Set(instructors.map(n => String(n ?? '').trim()).filter(Boolean))];
    if (normalized.length === 0) throw new ServiceError(400, 'At least one instructor is required.');
    offering.instructors = normalized;
  }

  if (eligibleGroups) {
    const seen = new Set();
    const normalizedGroups = [];
    eligibleGroups.forEach((g, i) => {
      const major = String(g?.major ?? '').trim().toUpperCase();
      const semester = Number(g?.semester);
      if (!major || !Number.isInteger(semester) || semester < 1 || semester > 10) {
        throw new ServiceError(400, `Eligible group #${i + 1}: a major and a semester between 1 and 10 are required.`);
      }
      const key = `${major}-${semester}`;
      if (!seen.has(key)) {
        seen.add(key);
        normalizedGroups.push({ major, semester });
      }
    });
    if (normalizedGroups.length === 0) throw new ServiceError(400, 'At least one eligible major/semester group is required.');
    offering.eligibleGroups = normalizedGroups;
  }

  const openedSummerTerm = publicationStatus
    ? await applyPublication(offering, publicationStatus, updateData.minEnrollment)
    : null;

  await offering.save();
  if (openedSummerTerm) await summerRules.announceRegistrationOpen(openedSummerTerm);
  return { id: offering._id, ...offering.toJSON() };
}

async function createSlot(offeringId, slotData = {}) {
  if (!isId(offeringId)) throw new ServiceError(400, 'Invalid offering id.');
  const offering = await CourseOffering.findById(offeringId).populate('course');
  if (!offering) throw new ServiceError(404, 'Course offering not found.');

  const type = String(slotData.type ?? '').toLowerCase();
  const groupNumber = Number(slotData.groupNumber !== undefined ? slotData.groupNumber : slotData.group);
  const day = slotData.day;
  const startTime = String(slotData.startTime ?? '');
  const endTime = String(slotData.endTime ?? '');
  const room = String(slotData.room ?? '').trim().toUpperCase();
  const maxCapacity = Number(slotData.maxCapacity !== undefined ? slotData.maxCapacity : slotData.capacity);
  const offeringInstructors = Array.isArray(offering.instructors)
    ? offering.instructors.map((i) => String(i).trim()).filter(Boolean)
    : [];
  const rawInstructor = slotData.instructor !== undefined ? String(slotData.instructor ?? '').trim() : '';
  const instructor = rawInstructor || (offeringInstructors[0] || '');

  const errors = [];
  if (!CourseSlot.SLOT_TYPES.includes(type)) errors.push('Type must be lecture, tutorial or lab.');

  const applicableTypes = getApplicableSlotTypes(offering.course);
  if (!applicableTypes.includes(type)) {
    const courseCode = offering.course?.courseCode || 'This course';
    const prettyTypes = applicableTypes.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' or ');
    errors.push(`${courseCode} does not include ${type} sections. Applicable section type(s): ${prettyTypes}.`);
  }

  if (!Number.isInteger(groupNumber) || groupNumber < 1) errors.push('Group number must be a positive whole number.');
  if (!CourseSlot.DAYS.includes(day)) errors.push(`Day must be one of: ${CourseSlot.DAYS.join(', ')}.`);
  if (!CourseSlot.TIME_REGEX.test(startTime) || !CourseSlot.TIME_REGEX.test(endTime)) {
    errors.push('Start and end times must use the HH:mm format.');
  } else if (toMinutes(startTime) >= toMinutes(endTime)) {
    errors.push('End time must be after start time.');
  }
  if (!room) errors.push('Location is required.');
  if (offeringInstructors.length > 0 && !instructor) {
    errors.push('An instructor must be allocated to this slot.');
  }
  if (!Number.isInteger(maxCapacity) || maxCapacity < 1) errors.push('Maximum capacity must be a positive whole number.');

  if (errors.length) throw new ServiceError(400, errors.join(' '), errors);

  // A group gets its required number of slots per type (one per 2 contact hours), no more.
  const limit = slotsPerGroup(offering.course)[type] || 0;
  const inGroup = await CourseSlot.countDocuments({ offering: offeringId, type, groupNumber });
  if (inGroup >= limit) {
    throw new ServiceError(409, groupLimitMessage(offering.course?.courseCode, type, groupNumber, limit));
  }

  // Check overlapping slots in the same term and day for both Location (room) and Instructor conflicts
  const overlappingSlots = await CourseSlot.find({
    term: offering.term,
    day,
    startTime: { $lt: endTime },
    endTime: { $gt: startTime }
  }).populate({ path: 'offering', select: 'course instructors publicationStatus', populate: { path: 'course', select: 'courseCode code' } });

  for (const existingSlot of overlappingSlots.filter(isInUse)) {
    const courseCode = existingSlot.offering?.course?.courseCode || existingSlot.offering?.course?.code || 'another course';

    if (String(existingSlot.room || '').trim().toUpperCase() === room) {
      throw new ServiceError(
        409,
        `Location conflict detected: ${room} on ${day} ${startTime}-${endTime} is already occupied by ${courseCode} (${existingSlot.type} group ${existingSlot.groupNumber}) ${existingSlot.startTime}-${existingSlot.endTime}.`
      );
    }

    if (instructor) {
      const existingInstructors = existingSlot.instructor
        ? [existingSlot.instructor]
        : (Array.isArray(existingSlot.offering?.instructors) ? existingSlot.offering.instructors : []);
      const hasInstConflict = existingInstructors.some(
        (inst) => String(inst).trim().toLowerCase() === instructor.toLowerCase()
      );
      if (hasInstConflict) {
        throw new ServiceError(
          409,
          `Instructor conflict detected: ${instructor} is already assigned to ${courseCode} (${existingSlot.type} group ${existingSlot.groupNumber}) on ${day} ${existingSlot.startTime}-${existingSlot.endTime}.`
        );
      }
    }
  }

  const slot = await CourseSlot.create({
    offering: offering._id,
    term: offering.term,
    type,
    groupNumber,
    day,
    startTime,
    endTime,
    room,
    instructor,
    maxCapacity,
    assignedCount: 0
  });

  return { id: slot._id, ...slot.toJSON() };
}

async function updateSlot(offeringId, slotId, updateData = {}) {
  if (!isId(offeringId) || !isId(slotId)) throw new ServiceError(400, 'Invalid offering or slot id.');
  const [slot, offering] = await Promise.all([
    CourseSlot.findOne({ _id: slotId, offering: offeringId }),
    CourseOffering.findById(offeringId).populate('course')
  ]);
  if (!slot) throw new ServiceError(404, 'Slot not found in this offering.');

  const type = updateData.type ? String(updateData.type).toLowerCase() : undefined;
  if (type) {
    if (!CourseSlot.SLOT_TYPES.includes(type)) throw new ServiceError(400, 'Type must be lecture, tutorial or lab.');
    const applicableTypes = getApplicableSlotTypes(offering?.course);
    if (!applicableTypes.includes(type)) {
      const courseCode = offering?.course?.courseCode || 'This course';
      const prettyTypes = applicableTypes.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' or ');
      throw new ServiceError(400, `${courseCode} does not include ${type} sections. Applicable section type(s): ${prettyTypes}.`);
    }
  }
  const groupNumber = updateData.groupNumber !== undefined ? Number(updateData.groupNumber) : (updateData.group !== undefined ? Number(updateData.group) : undefined);
  const day = updateData.day;
  const startTime = updateData.startTime;
  const endTime = updateData.endTime;
  const room = updateData.room !== undefined ? String(updateData.room).trim().toUpperCase() : undefined;
  const instructor = updateData.instructor !== undefined ? String(updateData.instructor ?? '').trim() : undefined;
  const maxCapacity = updateData.maxCapacity !== undefined ? Number(updateData.maxCapacity) : (updateData.capacity !== undefined ? Number(updateData.capacity) : undefined);

  // Req. 133 — registered Summer students keep the times they registered for.
  const retimed = (day && day !== slot.day) || (startTime && startTime !== slot.startTime)
    || (endTime && endTime !== slot.endTime) || (type && type !== slot.type)
    || (groupNumber && groupNumber !== slot.groupNumber);
  if (retimed && offering && await summerRules.summerTermOf(offering)) {
    await summerRules.assertNoRegistrations(offering._id, 'change the slot times');
  }

  // Capacity Check
  if (maxCapacity !== undefined) {
    if (!Number.isInteger(maxCapacity) || maxCapacity < 1) throw new ServiceError(400, 'Maximum capacity must be a positive whole number.');
    if (maxCapacity < slot.assignedCount) {
      throw new ServiceError(409, `Cannot reduce capacity to ${maxCapacity} because ${slot.assignedCount} students are already assigned.`);
    }
  }

  // Timetable Conflict Check (Location and Instructor)
  const updatedDay = day || slot.day;
  const updatedStart = startTime || slot.startTime;
  const updatedEnd = endTime || slot.endTime;
  const updatedRoom = room || slot.room;
  const fallbackInstructor = Array.isArray(offering?.instructors) && offering.instructors.length > 0
    ? offering.instructors[0]
    : '';
  const updatedInstructor = instructor !== undefined ? instructor : (slot.instructor || fallbackInstructor);

  if (day || startTime || endTime || room || instructor !== undefined) {
    if (!CourseSlot.DAYS.includes(updatedDay)) throw new ServiceError(400, 'Invalid day.');
    if (!CourseSlot.TIME_REGEX.test(updatedStart) || !CourseSlot.TIME_REGEX.test(updatedEnd)) {
      throw new ServiceError(400, 'Start and end times must use the HH:mm format.');
    }
    if (toMinutes(updatedStart) >= toMinutes(updatedEnd)) {
      throw new ServiceError(400, 'End time must be after start time.');
    }

    const overlappingSlots = await CourseSlot.find({
      _id: { $ne: slotId },
      term: slot.term,
      day: updatedDay,
      startTime: { $lt: updatedEnd },
      endTime: { $gt: updatedStart }
    }).populate({ path: 'offering', select: 'course instructors publicationStatus', populate: { path: 'course', select: 'courseCode code' } });

    for (const existingSlot of overlappingSlots.filter(isInUse)) {
      const courseCode = existingSlot.offering?.course?.courseCode || existingSlot.offering?.course?.code || 'another course';

      if (String(existingSlot.room || '').trim().toUpperCase() === updatedRoom) {
        throw new ServiceError(
          409,
          `Location conflict detected: ${updatedRoom} on ${updatedDay} ${updatedStart}-${updatedEnd} is already occupied by ${courseCode} (${existingSlot.type} group ${existingSlot.groupNumber}) ${existingSlot.startTime}-${existingSlot.endTime}.`
        );
      }

      if (updatedInstructor) {
        const existingInstructors = existingSlot.instructor
          ? [existingSlot.instructor]
          : (Array.isArray(existingSlot.offering?.instructors) ? existingSlot.offering.instructors : []);
        const hasInstConflict = existingInstructors.some(
          (inst) => String(inst).trim().toLowerCase() === updatedInstructor.toLowerCase()
        );
        if (hasInstConflict) {
          throw new ServiceError(
            409,
            `Instructor conflict detected: ${updatedInstructor} is already assigned to ${courseCode} (${existingSlot.type} group ${existingSlot.groupNumber}) on ${updatedDay} ${existingSlot.startTime}-${existingSlot.endTime}.`
          );
        }
      }
    }
  }

  // Moving the slot to another type or group must keep that group within its required number of slots.
  if (type || groupNumber) {
    const updatedType = type || slot.type;
    const updatedGroup = groupNumber || slot.groupNumber;
    if (!Number.isInteger(updatedGroup) || updatedGroup < 1) throw new ServiceError(400, 'Group number must be a positive whole number.');

    const limit = slotsPerGroup(offering?.course)[updatedType] || 0;
    const others = await CourseSlot.countDocuments({
      _id: { $ne: slotId },
      offering: offeringId,
      type: updatedType,
      groupNumber: updatedGroup
    });
    if (others >= limit) {
      throw new ServiceError(409, groupLimitMessage(offering?.course?.courseCode, updatedType, updatedGroup, limit));
    }
  }

  // Apply updates
  if (type) slot.type = type;
  if (groupNumber) slot.groupNumber = groupNumber;
  if (day) slot.day = day;
  if (startTime) slot.startTime = startTime;
  if (endTime) slot.endTime = endTime;
  if (room) slot.room = room;
  if (instructor !== undefined) slot.instructor = instructor;
  if (maxCapacity) slot.maxCapacity = maxCapacity;

  await slot.save();
  return { id: slot._id, ...slot.toJSON() };
}

async function duplicateOfferings({ sourceYear, sourceSeason, sourceTermId, targetTermId }, userId) {
  if (!isId(targetTermId)) throw new ServiceError(400, 'A valid targetTermId is required.');

  let sourceTerm = null;
  if (sourceTermId) {
    if (!isId(sourceTermId)) throw new ServiceError(400, 'A valid sourceTermId is required.');
    sourceTerm = await AcademicTerm.findById(sourceTermId);
  } else if (sourceYear && sourceSeason) {
    const normalizedSeason = sourceSeason.charAt(0).toUpperCase() + sourceSeason.slice(1).toLowerCase();
    const sourceTermName = `${normalizedSeason} ${sourceYear}`;
    sourceTerm = await AcademicTerm.findOne({ name: new RegExp(`^${sourceTermName}$`, 'i') });
  }

  if (!sourceTerm) {
    const termLabel = sourceTermId || `${sourceSeason} ${sourceYear}`;
    throw new ServiceError(404, `Source academic term '${termLabel}' not found.`);
  }

  const targetTerm = await AcademicTerm.findById(targetTermId);
  if (!targetTerm) throw new ServiceError(404, 'Target academic term not found.');
  summerRules.assertVotingListOpen(targetTerm);

  if (sourceTerm._id.toString() === targetTerm._id.toString()) {
    throw new ServiceError(400, 'Target term cannot be the same as the source term.');
  }

  const sourceOfferings = await CourseOffering.find({ term: sourceTerm._id }).populate('course');
  if (!sourceOfferings.length) {
    return { created: [], skipped: [], conflicts: [], message: `No offerings found in source term '${sourceTerm.name}'.` };
  }

  // Pre-load existing offerings in target term to prevent N separate queries
  const existingTargetOfferings = await CourseOffering.find({ term: targetTerm._id }).select('course');
  const existingTargetCourseIds = new Set(
    existingTargetOfferings.map((o) => o.course?.toString()).filter(Boolean)
  );

  // Pre-load all source slots to prevent N separate queries
  const sourceOfferingIds = sourceOfferings.map((o) => o._id);
  const allSourceSlots = await CourseSlot.find({ offering: { $in: sourceOfferingIds } });
  const slotsBySourceOffering = new Map();
  for (const s of allSourceSlots) {
    const offId = s.offering?.toString();
    if (!slotsBySourceOffering.has(offId)) slotsBySourceOffering.set(offId, []);
    slotsBySourceOffering.get(offId).push(s);
  }

  const created = [];
  const skipped = [];
  const newOfferingIds = [];

  for (const srcOff of sourceOfferings) {
    if (!srcOff.course) continue;
    const courseId = srcOff.course._id;
    const courseCode = srcOff.course.courseCode || 'Unknown';

    if (existingTargetCourseIds.has(courseId.toString())) {
      skipped.push(courseCode);
      continue;
    }

    let newOff;
    try {
      newOff = await CourseOffering.create({
        course: courseId,
        term: targetTerm._id,
        instructors: srcOff.instructors,
        eligibleGroups: srcOff.eligibleGroups,
        publicationStatus: 'draft',
        createdBy: userId,
      });
      existingTargetCourseIds.add(courseId.toString());

      const srcSlots = slotsBySourceOffering.get(srcOff._id.toString()) || [];
      const newSlotsData = srcSlots.map((s) => ({
        offering: newOff._id,
        term: targetTerm._id,
        type: s.type,
        groupNumber: s.groupNumber,
        day: s.day,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room,
        instructor: s.instructor || (srcOff.instructors?.[0] || ''),
        maxCapacity: s.maxCapacity,
        assignedCount: 0,
      }));

      if (newSlotsData.length > 0) {
        await CourseSlot.insertMany(newSlotsData);
      }

      newOfferingIds.push(newOff._id);
      created.push(courseCode);
    } catch (err) {
      if (newOff) {
        await CourseSlot.deleteMany({ offering: newOff._id });
        await CourseOffering.deleteOne({ _id: newOff._id });
        existingTargetCourseIds.delete(courseId.toString());
      }
      throw err;
    }
  }

  // Detect schedule conflicts for all newly created offerings against target term slots
  const allTargetSlots = await CourseSlot.find({ term: targetTerm._id })
    .populate({ path: 'offering', select: 'course instructors publicationStatus', populate: { path: 'course', select: 'courseCode courseName code name' } })
    .lean();

  const conflictsByOffering = detectScheduleConflicts(allTargetSlots);

  const conflictSet = new Set();
  newOfferingIds.forEach((offId) => {
    const list = conflictsByOffering.get(String(offId));
    if (list) {
      list.forEach((c) => conflictSet.add(c));
    }
  });

  return { created, skipped, conflicts: [...conflictSet] };
}

module.exports = { ServiceError, createOffering, getOfferingDetails, listOfferings, deleteOffering, deleteSlot, updatePublicationStatus, updateOffering, createSlot, updateSlot, duplicateOfferings };