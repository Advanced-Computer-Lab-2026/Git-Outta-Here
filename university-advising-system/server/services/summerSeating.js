// Requirements: 135 — choosing a clash-free group for a Summer course. Pure functions, no database access.

const toMinutes = (time) => {
  const [h, m] = String(time).split(':').map(Number);
  return h * 60 + m;
};

const slotsOverlap = (a, b) =>
  a.day === b.day
  && toMinutes(a.startTime) < toMinutes(b.endTime)
  && toMinutes(b.startTime) < toMinutes(a.endTime);

const groupsClash = (a, b) => a.slots.some((x) => b.slots.some((y) => slotsOverlap(x, y)));

/** The offering's groups, each with all its slots, in group order. */
function groupsOf(slots) {
  const byNumber = new Map();
  slots.forEach((slot) => {
    if (!byNumber.has(slot.groupNumber)) byNumber.set(slot.groupNumber, []);
    byNumber.get(slot.groupNumber).push(slot);
  });
  return [...byNumber.entries()]
    .sort(([a], [b]) => a - b)
    .map(([groupNumber, groupSlots]) => ({ groupNumber, slots: groupSlots }));
}

const hasFreeSeat = (group) => group.slots.every((s) => s.assignedCount < s.maxCapacity);

/**
 * Seats a student in a new course.
 *
 * @param incoming  `{ courseCode, groups }` of the course being added
 * @param held      the student's other Summer seats: `{ id, courseCode, groups, groupNumber, locked }`. A locked
 *                  seat (its schedule is finalized) never moves.
 * @returns `{ groupNumber, moves: [{ id, from, to }] }` using as few moves as possible, or
 *          `{ reason: 'FULL' }` when no group has a free seat, or
 *          `{ reason: 'CLASH', clashesWith: [courseCode] }` when no combination of groups avoids a clash.
 * @param options.ignoreCapacity  asks only whether the times could ever fit (used for the waiting list)
 */
function planSeat(incoming, held, { ignoreCapacity = false } = {}) {
  const open = incoming.groups.filter((g) => ignoreCapacity || hasFreeSeat(g));
  if (!open.length) return { reason: 'FULL' };

  // A seat may stay where it is, or move to a group that has room.
  const options = held.map((seat) => {
    const current = seat.groups.find((g) => g.groupNumber === seat.groupNumber);
    const others = seat.locked ? [] : seat.groups.filter((g) => g.groupNumber !== seat.groupNumber && (ignoreCapacity || hasFreeSeat(g)));
    return [current, ...others].filter(Boolean);
  });

  // Index 0 is the incoming course; the held seats follow. Moving a held seat off its group costs one.
  const candidates = [open, ...options];
  const keeps = [null, ...held.map((seat) => seat.groupNumber)];
  let best = null;
  const search = (chosen, moves) => {
    if (best && moves >= best.moves) return;
    const index = chosen.length;
    if (index === candidates.length) {
      best = { chosen: [...chosen], moves };
      return;
    }
    candidates[index].forEach((group) => {
      if (chosen.some((other) => groupsClash(other, group))) return;
      chosen.push(group);
      search(chosen, moves + (keeps[index] !== null && group.groupNumber !== keeps[index] ? 1 : 0));
      chosen.pop();
    });
  };
  search([], 0);

  if (!best) {
    const clashesWith = held
      .filter((seat) => {
        const current = seat.groups.find((g) => g.groupNumber === seat.groupNumber);
        return current && open.some((group) => groupsClash(group, current));
      })
      .map((seat) => seat.courseCode);
    return { reason: 'CLASH', clashesWith };
  }

  const [target, ...kept] = best.chosen;
  const moves = held
    .map((seat, i) => ({ id: seat.id, from: seat.groupNumber, to: kept[i].groupNumber }))
    .filter((move) => move.from !== move.to);
  return { groupNumber: target.groupNumber, moves };
}

module.exports = { slotsOverlap, groupsOf, hasFreeSeat, planSeat };
