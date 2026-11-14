const mongoose = require('mongoose');
const Course = require('../models/Course');
const AcademicTerm = require('../models/AcademicTerm');
const CourseOffering = require('../models/CourseOffering');
const CourseSlot = require('../models/CourseSlot');

class ServiceError extends Error {
  constructor(statusCode, message, details = []) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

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
    maxCapacity: Number(s?.maxCapacity ?? s?.capacity),
  }));

  const seenSlotKeys = new Set();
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
    if (!s.room) errors.push(`${label}: room is required.`);
    if (!Number.isInteger(s.maxCapacity) || s.maxCapacity < 1) errors.push(`${label}: maximum capacity must be a positive whole number.`);

    const key = `${s.type}-${s.groupNumber}`;
    if (seenSlotKeys.has(key)) errors.push(`${label}: duplicate ${s.type} group ${s.groupNumber}.`);
    seenSlotKeys.add(key);
  });

  if (errors.length) throw new ServiceError(400, 'Validation failed.', errors);

  return { courseId, termId, instructors, eligibleGroups, slots };
}

/** Full offering with populated course/term, all slots and a capacity summary (used by Req 22 and Req 23). */
async function getOfferingDetails(id) {
  if (!isId(id)) throw new ServiceError(400, 'Invalid offering id.');

  const offering = await CourseOffering.findById(id).populate('course').populate('term');
  if (!offering) throw new ServiceError(404, 'Course offering not found.');

  const slots = (await CourseSlot.find({ offering: offering._id }).sort({ type: 1, groupNumber: 1 })).map((s) => {
    const slotJson = s.toJSON();
    slotJson.componentType = slotJson.type;
    return slotJson;
  });

  return { ...offering.toJSON(), slots, summary: summarize(slots) };
}

async function createOffering(body, userId) {
  const data = normalizePayload(body);

  const [course, term] = await Promise.all([Course.findById(data.courseId), AcademicTerm.findById(data.termId)]);
  if (!course) throw new ServiceError(404, 'Course not found in the catalogue.');
  if (!term) throw new ServiceError(404, 'Academic term not found.');

  // Auto-derive eligible groups from course info if not explicitly provided
  if (!data.eligibleGroups || data.eligibleGroups.length === 0) {
    data.eligibleGroups = deriveEligibleGroupsFromCourse(course);
  }
  if (!data.eligibleGroups.length) {
    throw new ServiceError(400, 'At least one eligible major/semester group is required.');
  }

  if (await CourseOffering.exists({ course: course._id, term: term._id })) {
    throw new ServiceError(409, 'This course already has an offering in the selected term.');
  }

  // Room clashes inside the submitted slots.
  const clashes = [];
  data.slots.forEach((a, i) => {
    data.slots.slice(i + 1).forEach((b) => {
      if (a.day === b.day && a.room === b.room && overlaps(a, b)) {
        clashes.push(`Room ${a.room} is double-booked: ${describe(a)} overlaps ${describe(b)}.`);
      }
    });
  });

  // Room clashes against every existing slot in the same term.
  const existing = await CourseSlot.find({
    term: term._id,
    day: { $in: [...new Set(data.slots.map((s) => s.day))] },
    room: { $in: [...new Set(data.slots.map((s) => s.room))] },
  })
    .populate({ path: 'offering', select: 'course', populate: { path: 'course', select: 'code' } })
    .lean();

  data.slots.forEach((s) => {
    existing.forEach((e) => {
      if (e.day === s.day && e.room === s.room && overlaps(s, e)) {
        clashes.push(
          `Room ${s.room} is already used on ${s.day} ${e.startTime}-${e.endTime} by ${e.offering?.course?.code ?? 'another course'} (${e.type} group ${e.groupNumber}).`
        );
      }
    });
  });

  if (clashes.length) throw new ServiceError(409, 'Room conflict detected.', clashes);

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
async function listOfferings({ termId, termName, major, semester, status } = {}) {
  let resolvedTermId = termId;

  if (termName && !resolvedTermId) {
    if (termName.toLowerCase() === 'current') {
      const activeTerm = await AcademicTerm.findOne({ status: 'ACTIVE' });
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

  return offerings
    .map((o) => {
      const offeringSlots = slotsByOffering.get(String(o._id)) ?? [];
      return {
        ...o.toJSON(),
        slots: offeringSlots,
        summary: summarize(offeringSlots),
      };
    })
    .sort((a, b) => (a.course?.courseCode ?? '').localeCompare(b.course?.courseCode ?? ''));
}

/** Deletes an offering and all of its slots. Blocked while any slot has assigned students. */
async function deleteOffering(id) {
  if (!isId(id)) throw new ServiceError(400, 'Invalid offering id.');

  const offering = await CourseOffering.findById(id);
  if (!offering) throw new ServiceError(404, 'Course offering not found.');

  const assignedSlots = await CourseSlot.find({ offering: offering._id, assignedCount: { $gt: 0 } });
  if (assignedSlots.length) {
    throw new ServiceError(
      409,
      'This offering has assigned students. Move or remove those assignments before deleting it.',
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
    'This slot has assigned students. Move or remove those assignments before deleting it.',
    [`${describe(slot)} has ${slot.assignedCount} assigned student(s).`]
  );
}

async function updatePublicationStatus(id, status) {
  if (!isId(id)) throw new ServiceError(400, 'Invalid offering id.');
  if (!CourseOffering.PUBLICATION_STATUSES.includes(status)) {
    throw new ServiceError(400, `Status must be one of: ${CourseOffering.PUBLICATION_STATUSES.join(', ')}.`);
  }

  const offering = await CourseOffering.findById(id);
  if (!offering) throw new ServiceError(404, 'Course offering not found.');

  if (status === 'draft') {
    const assignedSlots = await CourseSlot.find({ offering: offering._id, assignedCount: { $gt: 0 } });
    if (assignedSlots.length) {
      throw new ServiceError(
        409,
        'This offering cannot be unpublished because it has assigned students in active schedules.',
        assignedSlots.map((s) => `${describe(s)} has ${s.assignedCount} assigned student(s).`)
      );
    }
  }

  offering.publicationStatus = status;
  await offering.save();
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

  if (publicationStatus) {
    if (!CourseOffering.PUBLICATION_STATUSES.includes(publicationStatus)) {
      throw new ServiceError(400, `Status must be one of: ${CourseOffering.PUBLICATION_STATUSES.join(', ')}.`);
    }
    offering.publicationStatus = publicationStatus;
  }

  await offering.save();
  return { id: offering._id, ...offering.toJSON() };
}

async function createSlot(offeringId, slotData = {}) {
  if (!isId(offeringId)) throw new ServiceError(400, 'Invalid offering id.');
  const offering = await CourseOffering.findById(offeringId);
  if (!offering) throw new ServiceError(404, 'Course offering not found.');

  const type = String(slotData.type ?? '').toLowerCase();
  const groupNumber = Number(slotData.groupNumber !== undefined ? slotData.groupNumber : slotData.group);
  const day = slotData.day;
  const startTime = String(slotData.startTime ?? '');
  const endTime = String(slotData.endTime ?? '');
  const room = String(slotData.room ?? '').trim().toUpperCase();
  const maxCapacity = Number(slotData.maxCapacity !== undefined ? slotData.maxCapacity : slotData.capacity);

  const errors = [];
  if (!CourseSlot.SLOT_TYPES.includes(type)) errors.push('Type must be lecture, tutorial or lab.');
  if (!Number.isInteger(groupNumber) || groupNumber < 1) errors.push('Group number must be a positive whole number.');
  if (!CourseSlot.DAYS.includes(day)) errors.push(`Day must be one of: ${CourseSlot.DAYS.join(', ')}.`);
  if (!CourseSlot.TIME_REGEX.test(startTime) || !CourseSlot.TIME_REGEX.test(endTime)) {
    errors.push('Start and end times must use the HH:mm format.');
  } else if (toMinutes(startTime) >= toMinutes(endTime)) {
    errors.push('End time must be after start time.');
  }
  if (!room) errors.push('Room is required.');
  if (!Number.isInteger(maxCapacity) || maxCapacity < 1) errors.push('Maximum capacity must be a positive whole number.');

  if (errors.length) throw new ServiceError(400, 'Validation failed.', errors);

  // Group number uniqueness check within offering
  const duplicate = await CourseSlot.findOne({
    offering: offeringId,
    type,
    groupNumber
  });
  if (duplicate) throw new ServiceError(409, `Offering already has a ${type} group ${groupNumber}.`);

  // Room conflict check in the term
  const conflict = await CourseSlot.findOne({
    term: offering.term,
    day,
    room,
    $or: [
      { startTime: { $lt: endTime }, endTime: { $gt: startTime } }
    ]
  }).populate({ path: 'offering', select: 'course', populate: { path: 'course', select: 'courseCode code' } });

  if (conflict) {
    const courseCode = conflict.offering?.course?.courseCode || conflict.offering?.course?.code || 'another course';
    throw new ServiceError(
      409,
      `Room conflict detected: ${room} on ${day} ${startTime}-${endTime} overlaps with ${courseCode} (${conflict.type} group ${conflict.groupNumber}) ${conflict.startTime}-${conflict.endTime}.`
    );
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
    maxCapacity,
    assignedCount: 0
  });

  return { id: slot._id, ...slot.toJSON() };
}

async function updateSlot(offeringId, slotId, updateData = {}) {
  if (!isId(offeringId) || !isId(slotId)) throw new ServiceError(400, 'Invalid offering or slot id.');
  const slot = await CourseSlot.findOne({ _id: slotId, offering: offeringId });
  if (!slot) throw new ServiceError(404, 'Slot not found in this offering.');

  const type = updateData.type;
  const groupNumber = updateData.groupNumber !== undefined ? Number(updateData.groupNumber) : (updateData.group !== undefined ? Number(updateData.group) : undefined);
  const day = updateData.day;
  const startTime = updateData.startTime;
  const endTime = updateData.endTime;
  const room = updateData.room !== undefined ? String(updateData.room).trim().toUpperCase() : undefined;
  const maxCapacity = updateData.maxCapacity !== undefined ? Number(updateData.maxCapacity) : (updateData.capacity !== undefined ? Number(updateData.capacity) : undefined);

  // Capacity Check
  if (maxCapacity !== undefined) {
    if (!Number.isInteger(maxCapacity) || maxCapacity < 1) throw new ServiceError(400, 'Maximum capacity must be a positive whole number.');
    if (maxCapacity < slot.assignedCount) {
      throw new ServiceError(409, `Cannot reduce capacity to ${maxCapacity} because ${slot.assignedCount} students are already assigned.`);
    }
  }

  // Timetable Conflict Check
  const updatedDay = day || slot.day;
  const updatedStart = startTime || slot.startTime;
  const updatedEnd = endTime || slot.endTime;
  const updatedRoom = room || slot.room;

  if (day || startTime || endTime || room) {
    if (!CourseSlot.DAYS.includes(updatedDay)) throw new ServiceError(400, 'Invalid day.');
    if (!CourseSlot.TIME_REGEX.test(updatedStart) || !CourseSlot.TIME_REGEX.test(updatedEnd)) {
      throw new ServiceError(400, 'Start and end times must use the HH:mm format.');
    }
    if (toMinutes(updatedStart) >= toMinutes(updatedEnd)) {
      throw new ServiceError(400, 'End time must be after start time.');
    }

    const conflict = await CourseSlot.findOne({
      _id: { $ne: slotId },
      term: slot.term,
      day: updatedDay,
      room: updatedRoom,
      $or: [
        { startTime: { $lt: updatedEnd }, endTime: { $gt: updatedStart } }
      ]
    }).populate({ path: 'offering', select: 'course', populate: { path: 'course', select: 'code' } });

    if (conflict) {
      throw new ServiceError(
        409,
        `Room conflict detected: ${updatedRoom} on ${updatedDay} ${updatedStart}-${updatedEnd} overlaps with ${conflict.offering?.course?.code ?? 'another course'} (${conflict.type} group ${conflict.groupNumber}) ${conflict.startTime}-${conflict.endTime}.`
      );
    }
  }

  // Group Number Unique Check
  if (type || groupNumber) {
    const updatedType = type || slot.type;
    const updatedGroup = groupNumber || slot.groupNumber;
    if (!Number.isInteger(updatedGroup) || updatedGroup < 1) throw new ServiceError(400, 'Group number must be a positive whole number.');

    const duplicate = await CourseSlot.findOne({
      _id: { $ne: slotId },
      offering: offeringId,
      type: updatedType,
      groupNumber: updatedGroup
    });
    if (duplicate) throw new ServiceError(409, `Offering already has a ${updatedType} group ${updatedGroup}.`);
  }

  // Apply updates
  if (type) slot.type = type;
  if (groupNumber) slot.groupNumber = groupNumber;
  if (day) slot.day = day;
  if (startTime) slot.startTime = startTime;
  if (endTime) slot.endTime = endTime;
  if (room) slot.room = room;
  if (maxCapacity) slot.maxCapacity = maxCapacity;

  await slot.save();
  return { id: slot._id, ...slot.toJSON() };
}

async function duplicateOfferings({ sourceYear, sourceSeason, targetTermId }, userId) {
  if (!isId(targetTermId)) throw new ServiceError(400, 'A valid targetTermId is required.');

  const normalizedSeason = sourceSeason.charAt(0).toUpperCase() + sourceSeason.slice(1).toLowerCase();
  const sourceTermName = `${normalizedSeason} ${sourceYear}`;
  const sourceTerm = await AcademicTerm.findOne({ name: new RegExp(`^${sourceTermName}$`, 'i') });
  if (!sourceTerm) throw new ServiceError(404, `Source academic term '${sourceTermName}' not found.`);

  const targetTerm = await AcademicTerm.findById(targetTermId);
  if (!targetTerm) throw new ServiceError(404, 'Target academic term not found.');

  const sourceOfferings = await CourseOffering.find({ term: sourceTerm._id }).populate('course');
  if (!sourceOfferings.length) {
    return { created: [], skipped: [], conflicts: [], message: 'No offerings found in the source term.' };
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
  const conflictSet = new Set();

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
        maxCapacity: s.maxCapacity,
        assignedCount: 0,
      }));

      if (newSlotsData.length > 0) {
        await CourseSlot.insertMany(newSlotsData);
      }

      const targetSlots = await CourseSlot.find({
        term: targetTerm._id,
        day: { $in: newSlotsData.map((s) => s.day) },
        room: { $in: newSlotsData.map((s) => s.room) },
      }).populate({ path: 'offering', select: 'course', populate: { path: 'course', select: 'courseCode' } });

      newSlotsData.forEach((ns) => {
        targetSlots.forEach((ts) => {
          const tsOfferingId = ts.offering?._id?.toString() || ts.offering?.toString();
          if (tsOfferingId && tsOfferingId !== newOff._id.toString() && ts.day === ns.day && ts.room === ns.room && overlaps(ns, ts)) {
            const otherCode = ts.offering?.course?.courseCode || 'Another course';
            conflictSet.add(`${courseCode} & ${otherCode} · Room ${ns.room} (${ns.day} ${ns.startTime}–${ns.endTime})`);
          }
        });
      });

      const instructors = srcOff.instructors || [];
      const newLectureSlots = newSlotsData.filter((s) => s.type === 'lecture');
      if (instructors.length > 0 && newLectureSlots.length > 0) {
        const instructorOfferings = await CourseOffering.find({
          term: targetTerm._id,
          instructors: { $in: instructors },
          _id: { $ne: newOff._id },
        }).populate('course');

        const instructorSlots = await CourseSlot.find({
          offering: { $in: instructorOfferings.map((o) => o._id) },
          type: 'lecture',
        }).populate('offering');

        newLectureSlots.forEach((ns) => {
          instructorSlots.forEach((is) => {
            if (is.day === ns.day && overlaps(ns, is)) {
              const offOfferingId = is.offering?._id?.toString() || is.offering?.toString();
              const off = instructorOfferings.find((o) => o._id.toString() === offOfferingId);
              const otherCode = off?.course?.courseCode || 'Another course';
              const doubleBooked = instructors.filter((ins) => off?.instructors?.includes(ins));
              doubleBooked.forEach((ins) => {
                conflictSet.add(`${courseCode} & ${otherCode} · ${ins} (${ns.day} ${ns.startTime}–${ns.endTime})`);
              });
            }
          });
        });
      }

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

  return { created, skipped, conflicts: [...conflictSet] };
}

module.exports = { ServiceError, createOffering, getOfferingDetails, listOfferings, deleteOffering, deleteSlot, updatePublicationStatus, updateOffering, createSlot, updateSlot, duplicateOfferings };