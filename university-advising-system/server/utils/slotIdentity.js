// Which slot of a student's schedule a slot-change request is about. A course component can have several slots, so the
// request keeps the slot itself: its id when the schedule entry has one (draft entries do not), otherwise its day and start
// time. A request without any of these (older ones) is about the first slot of its group.

const sameSlot = (entry, ref = {}) => {
  if (ref.slotId && entry.slotId) return String(entry.slotId) === String(ref.slotId);
  if (ref.slotDay && ref.slotStartTime) return entry.day === ref.slotDay && entry.startTime === ref.slotStartTime;
  return true;
};

const hasSlotIdentity = (ref = {}) => Boolean(ref.slotId || (ref.slotDay && ref.slotStartTime));

module.exports = { sameSlot, hasSlotIdentity };
