// Slots a course needs per component: every 2 contact hours is one slot, rounded up (a 4-hour lecture needs 2 lecture
// slots, a 3-hour lecture also needs 2, a 1- or 2-hour component needs 1). A course with no hours at all is a single
// lecture. Used by the advising schedule validation and by the group schedules (templates), so both follow one rule.

const slotsForHours = (hours) => Math.ceil((Number(hours) || 0) / 2);

const requiredSlotCounts = (course) => {
  const lecture = Number(course?.lectureHours) || 0;
  const tutorial = Number(course?.tutorialHours) || 0;
  const lab = Number(course?.labHours) || 0;
  if (lecture === 0 && tutorial === 0 && lab === 0) return { lecture: 1, tutorial: 0, lab: 0 };
  return { lecture: slotsForHours(lecture), tutorial: slotsForHours(tutorial), lab: slotsForHours(lab) };
};

module.exports = { slotsForHours, requiredSlotCounts };
