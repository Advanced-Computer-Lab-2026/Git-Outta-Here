// Requirements: 166–183 — pure rules of the exam schedules (no database), so they can be tested on their own

const { slotsFor, slotByKey, primaryKind } = require('../constants/examSlots');

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written YYYY-MM-DD. */
function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** The weekly schedule runs Saturday to Thursday, so Friday is never an exam day. */
function isExamDay(value) {
  return isValidDate(value) && new Date(`${value}T00:00:00Z`).getUTCDay() !== 5;
}

/** Req. 167 — the first and last exam date of a schedule, inside the term, Saturday to Thursday. */
function validateSchedulePeriod({ startDate, endDate, termStart, termEnd }) {
  if (!isValidDate(startDate) || !isValidDate(endDate)) return 'Choose the first and last exam date';
  if (endDate < startDate) return 'The last exam date must be on or after the first';
  if (!isExamDay(startDate) || !isExamDay(endDate)) return 'Exam dates fall Saturday to Thursday, never on a Friday';
  const termFirst = termStart ? new Date(termStart).toISOString().slice(0, 10) : null;
  const termLast = termEnd ? new Date(termEnd).toISOString().slice(0, 10) : null;
  if ((termFirst && startDate < termFirst) || (termLast && endDate > termLast)) return 'The exam dates must fall inside the term';
  return null;
}

/** The courses with an exam on a day outside a new exam period, so a period is never shortened over an exam. */
function findOutsidePeriod(placements, startDate, endDate) {
  return [...new Set(placements.filter((p) => p.date < startDate || p.date > endDate).map((p) => p.courseCode))].sort();
}

/** Reqs. 168, 169 — a place for one exam: a date of the period and the right slot of the schedule. */
function validatePlacementInput({ type, startDate, endDate, date, slot }) {
  if (!isValidDate(date)) return 'Choose an exam date';
  if (!isExamDay(date)) return 'Exam dates fall Saturday to Thursday, never on a Friday';
  if (date < startDate || date > endDate) return 'The date is outside the exam period of this schedule';
  const found = slotByKey(type, slot);
  if (!found) return 'Choose a time slot of this schedule';
  // A second-chance midterm is never placed on its own: it follows its final.
  if (found.kind !== primaryKind(type)) return 'A second-chance midterm follows its final. Place the final at 11:00 or 14:30';
  return null;
}

/** The exams a place creates: one midterm, or a final with the second-chance midterm of its paired slot. */
function placementsFor({ type, courseCode, courseName, date, slot }) {
  const main = slotByKey(type, slot);
  const placements = [{ courseCode, courseName: courseName || '', kind: main.kind, date, slot: main.key }];
  if (type === 'FINAL' && main.pairedWith) {
    placements.push({ courseCode, courseName: courseName || '', kind: 'MAKEUP', date, slot: main.pairedWith });
  }
  return placements;
}

/** Places (or moves) a course: its old exams are replaced by the new ones. Returns a new list. */
function applyPlacement(placements, input) {
  return [...placements.filter((p) => p.courseCode !== input.courseCode), ...placementsFor(input)];
}

/** Removes every exam of a course. */
function clearPlacement(placements, courseCode) {
  return placements.filter((p) => p.courseCode !== courseCode);
}

/** The exam that stands for a course (its midterm, or its final). */
function mainPlacement(type, placements, courseCode) {
  return placements.find((p) => p.courseCode === courseCode && p.kind === primaryKind(type)) || null;
}

/** A course's place as one comparable text ("2026-12-20 M2"), or '' when it has none. */
function placeKey(type, placements, courseCode) {
  const main = mainPlacement(type, placements, courseCode);
  return main ? `${main.date} ${main.slot}` : '';
}

/** Req. 171 — two courses exchange their dates and slots (a final takes its second-chance midterm along). */
function swapPlacements(type, placements, a, b, names = {}) {
  const first = mainPlacement(type, placements, a);
  const second = mainPlacement(type, placements, b);
  if (!first || !second) return { error: 'Both courses must already be placed to swap them' };
  if (a === b) return { error: 'Choose two different courses' };
  let next = clearPlacement(clearPlacement(placements, a), b);
  next = [
    ...next,
    ...placementsFor({ type, courseCode: a, courseName: names[a] ?? first.courseName, date: second.date, slot: second.slot }),
    ...placementsFor({ type, courseCode: b, courseName: names[b] ?? second.courseName, date: first.date, slot: first.slot }),
  ];
  return { placements: next };
}

/** Req. 172 — the term courses that still have no exam (a final also needs its second-chance midterm). */
function findMissing(type, courses, placements) {
  return courses
    .filter((course) => !mainPlacement(type, placements, course.courseCode))
    .map((course) => course.courseCode);
}

/** Placements of courses that are no longer offered in the term. */
function findUnknown(courses, placements) {
  const codes = new Set(courses.map((course) => course.courseCode));
  return [...new Set(placements.filter((p) => !codes.has(p.courseCode)).map((p) => p.courseCode))];
}

// The same students are expected to take two courses of a semester when their majors meet.
const sameCohort = (a, b) => (a.semesters || []).some((n) => (b.semesters || []).includes(n))
  && (a.major === b.major || a.major === 'BOTH' || b.major === 'BOTH');

/**
 * Req. 172 — the pairs of courses that can never have their exams on the same day:
 * [{ courses: [a, b], students, sameSemester }]. A pair is listed when a student is registered in both (`students`), or
 * when both are core courses of the same semester and major (`sameSemester`). Electives are only kept apart by
 * registrations, since a student takes just some of them.
 * `registeredByCourse` is a Map of course code -> Set of student ids.
 */
function findConflictPairs(courses, registeredByCourse = new Map()) {
  const pairs = [];
  courses.forEach((a, index) => {
    const first = registeredByCourse.get(a.courseCode) || new Set();
    courses.slice(index + 1).forEach((b) => {
      const students = [...(registeredByCourse.get(b.courseCode) || [])].filter((id) => first.has(id)).length;
      const sameSemester = a.courseType === 'core' && b.courseType === 'core' && sameCohort(a, b);
      if (students || sameSemester) pairs.push({ courses: [a.courseCode, b.courseCode], students, sameSemester });
    });
  });
  return pairs;
}

/**
 * A default place for every course that has none: [{ courseCode, courseName, date, slot }].
 * Never puts two courses of a conflict pair on one day. Beyond that it keeps courses of the same semester and major
 * (electives too) on different days where the period allows, then spreads the exams evenly. A course with no day free
 * of a clash is left out.
 */
function suggestPlacements({ type, startDate, endDate, courses, placements, conflictPairs }) {
  const days = [];
  for (let day = new Date(`${startDate}T00:00:00Z`); day <= new Date(`${endDate}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    if (isExamDay(date)) days.push(date);
  }
  const slots = slotsFor(type).filter((slot) => slot.kind === primaryKind(type));
  const byCode = new Map(courses.map((course) => [course.courseCode, course]));
  const conflicting = new Set((conflictPairs || []).map((pair) => [...pair.courses].sort().join('|')));
  const conflicts = (a, b) => conflicting.has([a, b].sort().join('|'));
  const taken = placements.filter((p) => p.kind === primaryKind(type)).map((p) => ({ courseCode: p.courseCode, date: p.date, slot: p.slot }));
  const placed = new Set(taken.map((p) => p.courseCode));

  // The hardest courses first: core before elective, then those with the most courses of the same students.
  const neighbours = (course) => courses.filter((other) => other !== course && (sameCohort(course, other) || conflicts(course.courseCode, other.courseCode))).length;
  const waiting = courses
    .filter((course) => !placed.has(course.courseCode))
    .map((course) => ({ course, weight: neighbours(course) }))
    .sort((a, b) => Number(a.course.courseType === 'elective') - Number(b.course.courseType === 'elective')
      || b.weight - a.weight || a.course.courseCode.localeCompare(b.course.courseCode, undefined, { numeric: true }));

  const suggested = [];
  waiting.forEach(({ course }) => {
    let best = null;
    days.forEach((date) => {
      const sameDay = taken.filter((p) => p.date === date);
      if (sameDay.some((p) => conflicts(course.courseCode, p.courseCode))) return;
      slots.forEach((slot) => {
        const sameSlot = sameDay.filter((p) => p.slot === slot.key);
        const cohort = (list) => list.filter((p) => byCode.has(p.courseCode) && sameCohort(course, byCode.get(p.courseCode))).length;
        const cost = 1000 * cohort(sameSlot)
          + 100 * cohort(sameDay)
          + 3 * sameDay.length
          + sameSlot.length;
        if (!best || cost < best.cost) best = { date, slot: slot.key, cost };
      });
    });
    if (!best) return;
    taken.push({ courseCode: course.courseCode, date: best.date, slot: best.slot });
    suggested.push({ courseCode: course.courseCode, courseName: course.courseName, date: best.date, slot: best.slot });
  });
  return suggested;
}

/**
 * The fewest exam days a period can have: the size of the largest set of core courses of one major and semester, which
 * need a day each. `{ days, group }`, e.g. { days: 6, group: 'Semester 5 DMET' }.
 */
function minimumExamDays(courses) {
  const cohorts = new Map();
  courses.filter((course) => course.courseType === 'core').forEach((course) => {
    (course.semesters || []).forEach((semester) => {
      ['CS', 'DMET'].filter((major) => course.major === major || course.major === 'BOTH').forEach((major) => {
        const group = `Semester ${semester} ${major}`;
        cohorts.set(group, (cohorts.get(group) || 0) + 1);
      });
    });
  });
  const [group, days] = [...cohorts].sort((a, b) => b[1] - a[1])[0] || ['', 0];
  return { days, group };
}

/** The semesters a course is open to, from its offering's eligible groups: [5], or [5, 7] when it is shared. */
const groupSemesters = (groups) => [...new Set((groups || []).map((g) => g.semester))].sort((a, b) => a - b);

/** Req. 172 — the conflict pairs whose exams are on the same day: [{ date, courses, students, sameSemester }]. */
function findClashes(placements, conflictPairs) {
  const byDate = new Map();
  placements.forEach((p) => {
    if (!byDate.has(p.date)) byDate.set(p.date, new Set());
    byDate.get(p.date).add(p.courseCode);
  });
  const clashes = [];
  [...byDate.keys()].sort().forEach((date) => {
    const codes = byDate.get(date);
    conflictPairs.forEach((pair) => {
      if (pair.courses.every((code) => codes.has(code))) clashes.push({ date, ...pair });
    });
  });
  return clashes;
}

/** Why a course cannot have its exam on the day of a clash, for the refusal of a place, move or swap. */
function describeClash(clash, courseCode) {
  const other = clash.courses.find((code) => code !== courseCode);
  const reason = clash.students
    ? `${clash.students} student${clash.students === 1 ? ' takes' : 's take'} both`
    : 'both are core courses of the same semester and major';
  return `${courseCode} cannot be on the same day as ${other}: ${reason}`;
}

/** Req. 172 — every check, as one result the schedule page shows and publishing relies on. */
function runChecks({ type, courses, placements, registeredByCourse }) {
  const missing = findMissing(type, courses, placements);
  const unknown = findUnknown(courses, placements);
  const clashes = findClashes(placements, findConflictPairs(courses, registeredByCourse));
  return { ok: !missing.length && !unknown.length && !clashes.length, missing, unknown, clashes };
}

/** One-line reason a failed check list gives, for the error message of a blocked publish. */
function describeChecks(checks) {
  const parts = [];
  if (checks.missing.length) parts.push(`${checks.missing.length} course${checks.missing.length === 1 ? ' has' : 's have'} no exam yet (${checks.missing.slice(0, 4).join(', ')}${checks.missing.length > 4 ? ', …' : ''})`);
  if (checks.unknown.length) parts.push(`${checks.unknown.join(', ')} ${checks.unknown.length === 1 ? 'is' : 'are'} not offered in the term`);
  if (checks.clashes.length) parts.push(`${checks.clashes.length} clash${checks.clashes.length === 1 ? '' : 'es'} between exams on the same day`);
  return parts.join('; ');
}

// A swap is one pair whichever course is named first.
const sortPair = (a, b) => [a, b].sort((x, y) => String(x).localeCompare(String(y), undefined, { numeric: true }));
const pairKey = (a, b) => sortPair(a, b).join('|');

/** The first clash these two courses would be in once their exams are exchanged, or null. */
function swapClash(type, placements, a, b, conflictPairs) {
  const result = swapPlacements(type, placements, a, b);
  if (result.error) return null;
  return findClashes(result.placements, conflictPairs).find((clash) => clash.courses.includes(a) || clash.courses.includes(b)) || null;
}

/**
 * Req. 178 — the swaps a student can ask for: every two of `codes` (their own courses open to a vote) whose exams are
 * placed in different slots and can be exchanged without breaking the one-exam-a-day rule for anyone.
 */
function allowedSwaps({ type, placements, codes, conflictPairs }) {
  const allowed = [];
  const sorted = [...codes].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  sorted.forEach((a, index) => {
    sorted.slice(index + 1).forEach((b) => {
      const first = placeKey(type, placements, a);
      const second = placeKey(type, placements, b);
      if (first && second && first !== second && !swapClash(type, placements, a, b, conflictPairs)) allowed.push([a, b]);
    });
  });
  return allowed;
}

/**
 * Req. 178 — a student's chosen swaps as they are stored, or why they are refused. Each course is in at most one swap,
 * and every swap is one of `allowed`. `input` is [{ courseA, courseB }].
 */
function readSwaps(input, allowed) {
  const keys = new Set(allowed.map(([a, b]) => pairKey(a, b)));
  const used = new Set();
  const swaps = [];
  for (const item of Array.isArray(input) ? input : []) {
    const { courseA, courseB } = item || {};
    if (typeof courseA !== 'string' || typeof courseB !== 'string' || courseA === courseB) {
      return { error: 'A swap needs two different courses' };
    }
    const [a, b] = sortPair(courseA, courseB);
    const repeated = [a, b].find((code) => used.has(code));
    if (repeated) return { error: `${repeated} is already in another of your swaps` };
    if (!keys.has(pairKey(a, b))) return { error: `${a} and ${b} cannot be swapped: some students would have two exams on one day` };
    used.add(a).add(b);
    swaps.push({ courseA: a, courseB: b });
  }
  return { swaps };
}

/**
 * Req. 181 — what the working copy has done with a requested swap: SWAPPED (the two have exchanged their draft places),
 * OPEN (both are still where the draft has them and can be exchanged) or UNAVAILABLE with the reason.
 */
function swapState({ type, placements, draftPlacements, courseA, courseB, conflictPairs }) {
  const now = (code) => placeKey(type, placements, code);
  const before = (code) => placeKey(type, draftPlacements, code);
  if (now(courseA) && now(courseB) && now(courseA) === before(courseB) && now(courseB) === before(courseA)) {
    return { state: 'SWAPPED', reason: '' };
  }
  const moved = [courseA, courseB].filter((code) => !now(code) || now(code) !== before(code));
  if (moved.length) {
    return { state: 'UNAVAILABLE', reason: `${moved.join(' and ')} ${moved.length === 1 ? 'was' : 'were'} moved after the vote's draft` };
  }
  const clash = swapClash(type, placements, courseA, courseB, conflictPairs);
  if (clash) return { state: 'UNAVAILABLE', reason: describeClash(clash, clash.courses.includes(courseA) ? courseA : courseB) };
  return { state: 'OPEN', reason: '' };
}

/**
 * Req. 181 — one row for every pair at least one student asked to swap, the most requested first. `eligible` counts the
 * students registered in both courses, the only ones who could ask. `registeredByCourse` is a Map of code -> Set of ids.
 */
function buildSwapResults({ type, placements, draftPlacements = [], swaps, registeredByCourse, conflictPairs = [] }) {
  const counts = new Map();
  swaps.forEach(({ courseA, courseB }) => {
    const key = pairKey(courseA, courseB);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  const exam = (courseCode) => {
    const current = mainPlacement(type, placements, courseCode);
    const draft = mainPlacement(type, draftPlacements, courseCode);
    return { courseCode, courseName: (current || draft)?.courseName || '', date: current?.date || null, slot: current?.slot || null };
  };
  return [...counts].map(([key, requests]) => {
    const [courseA, courseB] = key.split('|');
    const second = registeredByCourse.get(courseB) || new Set();
    const eligible = [...(registeredByCourse.get(courseA) || [])].filter((id) => second.has(id)).length;
    return {
      courseA: exam(courseA),
      courseB: exam(courseB),
      requests,
      eligible,
      percent: eligible ? Math.min(100, Math.round((requests / eligible) * 100)) : 0,
      ...swapState({ type, placements, draftPlacements, courseA, courseB, conflictPairs }),
    };
  }).sort((a, b) => b.requests - a.requests || b.percent - a.percent
    || a.courseA.courseCode.localeCompare(b.courseA.courseCode, undefined, { numeric: true }));
}

// Req. 173 — how long voting may stay open.
const VOTING_MIN_MINUTES = 2;
const VOTING_MAX_MINUTES = 48 * 60;

/**
 * Why voting cannot be opened for this many minutes, or null when it can. It must also end before the final submission
 * date (when the term sets one), or the final version could no longer be published.
 */
function validateVotingDuration({ durationMinutes, now = new Date(), finalDeadline = null }) {
  if (!Number.isInteger(durationMinutes) || durationMinutes < VOTING_MIN_MINUTES || durationMinutes > VOTING_MAX_MINUTES) {
    return 'Set a voting time between 2 minutes and 48 hours';
  }
  if (finalDeadline && now.getTime() + durationMinutes * 60 * 1000 >= new Date(finalDeadline).getTime()) {
    return 'Voting must close before the final submission date of this exam schedule';
  }
  return null;
}

/** Reqs. 173, 174, 178 — what voting allows in each state. */
const VOTING_STATES = Object.freeze({ NOT_STARTED: 'NOT_STARTED', OPEN: 'OPEN', CLOSED: 'CLOSED' });

module.exports = {
  isValidDate,
  isExamDay,
  validateSchedulePeriod,
  findOutsidePeriod,
  minimumExamDays,
  validatePlacementInput,
  placementsFor,
  applyPlacement,
  clearPlacement,
  mainPlacement,
  placeKey,
  swapPlacements,
  findMissing,
  findUnknown,
  findClashes,
  findConflictPairs,
  describeClash,
  suggestPlacements,
  groupSemesters,
  runChecks,
  describeChecks,
  allowedSwaps,
  readSwaps,
  swapState,
  buildSwapResults,
  VOTING_STATES,
  VOTING_MIN_MINUTES,
  VOTING_MAX_MINUTES,
  validateVotingDuration,
  slotsFor,
};
