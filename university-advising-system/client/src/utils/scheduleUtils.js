export function checkScheduleConflict(slotA, slotB) {
  if (slotA.day !== slotB.day) return false;
  return slotA.startTime < slotB.endTime && slotB.startTime < slotA.endTime;
}
