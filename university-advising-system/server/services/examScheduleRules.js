// Requirements: 156–176 — pure rules of the exam schedules (no database), so they can be tested on their own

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

/** Req. 156 — the first and last exam date of a schedule, inside the term, Saturday to Thursday. */
function validateSchedulePeriod({ startDate, endDate, termStart, termEnd }) {
  if (!isValidDate(startDate) || !isValidDate(endDate)) return 'Choose the first and last exam date';
  if (endDate < startDate) return 'The last exam date must be on or after the first';
  if (!isExamDay(startDate) || !isExamDay(endDate)) return 'Exam dates fall Saturday to Thursday, never on a Friday';
  const termFirst = termStart ? new Date(termStart).toISOString().slice(0, 10) : null;
  const termLast = termEnd ? new Date(termEnd).toISOString().slice(0, 10) : null;
  if ((termFirst && startDate < termFirst) || (termLast && endDate > termLast)) return 'The exam dates must fall inside the term';
  return null;
}

/** Reqs. 157, 158 — a place for one exam: a date of the period and the right slot of the schedule. */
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

/** Req. 159 — two courses exchange their dates and slots (a final takes its second-chance midterm along). */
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

/** Req. 160 — the term courses that still have no exam (a final also needs its second-chance midterm). */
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

/**
 * Req. 160 — students registered in two courses whose exams share a date and slot.
 * `registeredByCourse` is a Map (or object) of course code -> Set/array of student ids.
 */
/** Every pair of courses that has students in common: [{ courses: [a, b], students }]. */
function findSharedStudents(registeredByCourse) {
  const codes = [...registeredByCourse.keys()].filter((code) => registeredByCourse.get(code).size > 0);
  const pairs = [];
  codes.forEach((a, index) => {
    codes.slice(index + 1).forEach((b) => {
      const other = registeredByCourse.get(b);
      const students = [...registeredByCourse.get(a)].filter((id) => other.has(id)).length;
      if (students) pairs.push({ courses: [a, b], students });
    });
  });
  return pairs;
}

// The same students are expected to take two courses of a semester when their majors meet.
const sameCohort = (a, b) => (a.semesters || []).some((n) => (b.semesters || []).includes(n))
  && (a.major === b.major || a.major === 'BOTH' || b.major === 'BOTH');

/**
 * A default place for every course that has none: [{ courseCode, courseName, date, slot }].
 * Never puts two courses with a student in both in one slot. Beyond that it keeps courses of the same semester and major
 * out of the same slot and, where the period allows, on different days, then spreads the exams evenly. A course with no
 * slot free of a clash is left out.
 */
function suggestPlacements({ type, startDate, endDate, courses, placements, sharedStudents }) {
  const days = [];
  for (let day = new Date(`${startDate}T00:00:00Z`); day <= new Date(`${endDate}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    if (isExamDay(date)) days.push(date);
  }
  const slots = slotsFor(type).filter((slot) => slot.kind === primaryKind(type));
  const byCode = new Map(courses.map((course) => [course.courseCode, course]));
  const shared = new Set((sharedStudents || []).map((pair) => [...pair.courses].sort().join('|')));
  const share = (a, b) => shared.has([a, b].sort().join('|'));
  const taken = placements.filter((p) => p.kind === primaryKind(type)).map((p) => ({ courseCode: p.courseCode, date: p.date, slot: p.slot }));
  const placed = new Set(taken.map((p) => p.courseCode));

  // The hardest courses first: core before elective, then those with the most courses of the same students.
  const neighbours = (course) => courses.filter((other) => other !== course && (sameCohort(course, other) || share(course.courseCode, other.courseCode))).length;
  const waiting = courses
    .filter((course) => !placed.has(course.courseCode))
    .map((course) => ({ course, weight: neighbours(course) }))
    .sort((a, b) => Number(a.course.courseType === 'elective') - Number(b.course.courseType === 'elective')
      || b.weight - a.weight || a.course.courseCode.localeCompare(b.course.courseCode, undefined, { numeric: true }));

  const suggested = [];
  waiting.forEach(({ course }) => {
    let best = null;
    days.forEach((date) => {
      slots.forEach((slot) => {
        const sameDay = taken.filter((p) => p.date === date);
        const sameSlot = sameDay.filter((p) => p.slot === slot.key);
        if (sameSlot.some((p) => share(course.courseCode, p.courseCode))) return;
        const cohort = (list) => list.filter((p) => byCode.has(p.courseCode) && sameCohort(course, byCode.get(p.courseCode))).length;
        const cost = 1000 * cohort(sameSlot)
          + 100 * cohort(sameDay)
          + 50 * sameDay.filter((p) => share(course.courseCode, p.courseCode)).length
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

/** The semesters a course is open to, from its offering's eligible groups: [5], or [5, 7] when it is shared. */
const groupSemesters = (groups) => [...new Set((groups || []).map((g) => g.semester))].sort((a, b) => a - b);

function findClashes(placements, registeredByCourse) {
  const lookup = (code) => {
    const value = registeredByCourse instanceof Map ? registeredByCourse.get(code) : registeredByCourse?.[code];
    return new Set(value ? [...value].map(String) : []);
  };
  const bySlot = new Map();
  placements.forEach((p) => {
    const key = `${p.date} ${p.slot}`;
    if (!bySlot.has(key)) bySlot.set(key, new Map());
    bySlot.get(key).set(p.courseCode, p);
  });
  const clashes = [];
  bySlot.forEach((courses, key) => {
    const codes = [...courses.keys()].sort();
    for (let i = 0; i < codes.length; i += 1) {
      for (let j = i + 1; j < codes.length; j += 1) {
        const first = lookup(codes[i]);
        const shared = [...lookup(codes[j])].filter((id) => first.has(id));
        if (shared.length) {
          const [date, slot] = key.split(' ');
          clashes.push({ date, slot, courses: [codes[i], codes[j]], students: shared.length });
        }
      }
    }
  });
  return clashes.sort((x, y) => `${x.date} ${x.slot}`.localeCompare(`${y.date} ${y.slot}`));
}

/** Req. 160 — every check, as one result the schedule page shows and publishing relies on. */
function runChecks({ type, courses, placements, registeredByCourse }) {
  const missing = findMissing(type, courses, placements);
  const unknown = findUnknown(courses, placements);
  const clashes = findClashes(placements, registeredByCourse || new Map());
  return { ok: !missing.length && !unknown.length && !clashes.length, missing, unknown, clashes };
}

/** One-line reason a failed check list gives, for the error message of a blocked publish. */
function describeChecks(checks) {
  const parts = [];
  if (checks.missing.length) parts.push(`${checks.missing.length} course${checks.missing.length === 1 ? ' has' : 's have'} no exam yet (${checks.missing.slice(0, 4).join(', ')}${checks.missing.length > 4 ? ', …' : ''})`);
  if (checks.unknown.length) parts.push(`${checks.unknown.join(', ')} ${checks.unknown.length === 1 ? 'is' : 'are'} not offered in the term`);
  if (checks.clashes.length) parts.push(`${checks.clashes.length} clash${checks.clashes.length === 1 ? '' : 'es'} between exams of the same students`);
  return parts.join('; ');
}

/** Req. 173 — the voting result of each course: students, requests and the percentage of registered students. */
function buildResults({ type, placements, requestsByCourse, registeredByCourse, decisions = [], draftPlacements = [] }) {
  const decisionOf = new Map(decisions.map((d) => [d.courseCode, d]));
  const courses = [...new Set(placements.filter((p) => p.kind === primaryKind(type)).map((p) => p.courseCode))].sort();
  return courses.map((courseCode) => {
    const requests = requestsByCourse.get(courseCode) || 0;
    const registered = registeredByCourse.get(courseCode) || 0;
    const decision = decisionOf.get(courseCode);
    const current = mainPlacement(type, placements, courseCode);
    return {
      courseCode,
      courseName: current?.courseName || '',
      date: current?.date || null,
      slot: current?.slot || null,
      registered,
      requests,
      percent: registered ? Math.round((requests / registered) * 1000) / 10 : 0,
      decision: decision ? decision.decision : 'PENDING',
      note: decision?.note || '',
      moved: placeKey(type, placements, courseCode) !== placeKey(type, draftPlacements, courseCode),
    };
  });
}

// Req. 167 — how long voting may stay open.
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

/** Reqs. 167, 168, 170 — what voting allows in each state. */
const VOTING_STATES = Object.freeze({ NOT_STARTED: 'NOT_STARTED', OPEN: 'OPEN', CLOSED: 'CLOSED' });

module.exports = {
  isValidDate,
  isExamDay,
  validateSchedulePeriod,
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
  findSharedStudents,
  suggestPlacements,
  groupSemesters,
  runChecks,
  describeChecks,
  buildResults,
  VOTING_STATES,
  VOTING_MIN_MINUTES,
  VOTING_MAX_MINUTES,
  validateVotingDuration,
  slotsFor,
};
