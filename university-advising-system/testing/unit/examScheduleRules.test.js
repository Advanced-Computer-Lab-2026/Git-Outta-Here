// Requirements 166-183: the pure rules of the exam schedules (slots, pairing, swaps, checks, results). No database.
const path = require('path');

const SERVER = path.resolve(__dirname, '..', '..', 'server');
const rules = require(path.join(SERVER, 'services', 'examScheduleRules.js'));
const slots = require(path.join(SERVER, 'constants', 'examSlots.js'));
const templates = require(path.join(SERVER, 'services', 'notificationTemplates.js'));
const { TYPE, EVENT, TYPE_AUDIENCE } = require(path.join(SERVER, 'utils', 'notificationEvents.js'));

// 2026-12-12 is a Saturday, 2026-12-18 a Friday.
const SAT = '2026-12-12';
const SUN = '2026-12-13';
const FRI = '2026-12-18';
const period = { startDate: SAT, endDate: '2026-12-24' };

describe('Reqs 168, 169: the exam slots', () => {
  test('TC-EX-01: a midterm day has four 2-hour slots with a 30-minute break', () => {
    expect(slots.MIDTERM_SLOTS.map((s) => `${s.start}-${s.end}`)).toEqual(['08:30-10:30', '11:00-13:00', '13:30-15:30', '16:00-18:00']);
    expect(slots.MIDTERM_SLOTS.every((s) => s.hours === 2 && s.kind === 'MIDTERM')).toBe(true);
  });

  test('TC-EX-02: a finals day is second-chance midterm, final, final, second-chance midterm', () => {
    expect(slots.FINAL_SLOTS.map((s) => `${s.kind} ${s.start}-${s.end}`)).toEqual([
      'MAKEUP 08:30-10:30', 'FINAL 11:00-14:00', 'FINAL 14:30-17:30', 'MAKEUP 18:00-20:00',
    ]);
    expect(slots.FINAL_SLOTS.filter((s) => s.kind === 'FINAL').every((s) => s.hours === 3)).toBe(true);
  });

  test('TC-EX-03: each final is paired with the second-chance midterm of the same course', () => {
    expect(slots.slotByKey('FINAL', 'F2').pairedWith).toBe('F1');
    expect(slots.slotByKey('FINAL', 'F3').pairedWith).toBe('F4');
  });
});

describe('Req 167: the period of a schedule', () => {
  const term = { termStart: '2026-09-20T00:00:00Z', termEnd: '2027-01-20T00:00:00Z' };

  test('TC-EX-04: a period inside the term, Saturday to Thursday, is accepted', () => {
    expect(rules.validateSchedulePeriod({ ...period, ...term })).toBeNull();
  });

  test('TC-EX-05: a Friday, a backwards period and a period outside the term are refused', () => {
    expect(rules.validateSchedulePeriod({ startDate: FRI, endDate: '2026-12-24', ...term })).toMatch(/Friday/);
    expect(rules.validateSchedulePeriod({ startDate: SUN, endDate: SAT, ...term })).toMatch(/on or after/);
    expect(rules.validateSchedulePeriod({ startDate: '2026-08-01', endDate: '2026-08-05', ...term })).toMatch(/inside the term/);
    expect(rules.validateSchedulePeriod({ startDate: 'nope', endDate: SUN, ...term })).toMatch(/Choose/);
  });
});

describe('Req 167: changing the period', () => {
  test('TC-EX-74: the courses with an exam outside a new period are named once', () => {
    let list = rules.applyPlacement([], { type: 'FINAL', courseCode: 'A 1', courseName: '', date: SAT, slot: 'F2' });
    list = rules.applyPlacement(list, { type: 'FINAL', courseCode: 'B 2', courseName: '', date: SUN, slot: 'F3' });
    expect(rules.findOutsidePeriod(list, SUN, SUN)).toEqual(['A 1']);
    expect(rules.findOutsidePeriod(list, SAT, SUN)).toEqual([]);
  });
});

describe('Req 167: the fewest days a period needs', () => {
  test('TC-EX-76: the largest set of core courses of one major and semester sets it, electives do not count', () => {
    const course = (courseType, semester, major) => ({ courseType, semesters: [semester], major });
    const courses = [course('core', 5, 'BOTH'), course('core', 5, 'DMET'), course('core', 5, 'CS'), course('core', 5, 'DMET'), course('elective', 5, 'DMET')];
    expect(rules.minimumExamDays(courses)).toEqual({ days: 3, group: 'Semester 5 DMET' });
    expect(rules.minimumExamDays([])).toEqual({ days: 0, group: '' });
  });
});

describe('Reqs 168, 169: placing an exam', () => {
  test('TC-EX-06: a midterm goes in a midterm slot of a day inside the period', () => {
    const base = { type: 'MIDTERM', ...period };
    expect(rules.validatePlacementInput({ ...base, date: SUN, slot: 'M2' })).toBeNull();
    expect(rules.validatePlacementInput({ ...base, date: FRI, slot: 'M2' })).toMatch(/Friday/);
    expect(rules.validatePlacementInput({ ...base, date: '2027-01-02', slot: 'M2' })).toMatch(/outside/);
    expect(rules.validatePlacementInput({ ...base, date: SUN, slot: 'F2' })).toMatch(/time slot/);
  });

  test('TC-EX-07: a final is placed at 11:00 or 14:30, never directly in a second-chance slot', () => {
    const base = { type: 'FINAL', ...period, date: SUN };
    expect(rules.validatePlacementInput({ ...base, slot: 'F2' })).toBeNull();
    expect(rules.validatePlacementInput({ ...base, slot: 'F3' })).toBeNull();
    expect(rules.validatePlacementInput({ ...base, slot: 'F1' })).toMatch(/follows its final/);
    expect(rules.validatePlacementInput({ ...base, slot: 'F4' })).toMatch(/follows its final/);
  });

  test('TC-EX-08: a final is placed with its second-chance midterm on the same day', () => {
    const noon = rules.placementsFor({ type: 'FINAL', courseCode: 'CSEN 301', courseName: 'Databases', date: SUN, slot: 'F2' });
    expect(noon.map((p) => `${p.kind} ${p.date} ${p.slot}`)).toEqual([`FINAL ${SUN} F2`, `MAKEUP ${SUN} F1`]);
    const afternoon = rules.placementsFor({ type: 'FINAL', courseCode: 'CSEN 301', courseName: '', date: SUN, slot: 'F3' });
    expect(afternoon.map((p) => p.slot)).toEqual(['F3', 'F4']);
    expect(rules.placementsFor({ type: 'MIDTERM', courseCode: 'CSEN 301', courseName: '', date: SUN, slot: 'M1' })).toHaveLength(1);
  });

  test('TC-EX-09: moving a final moves its second-chance midterm and never leaves a duplicate', () => {
    let list = rules.applyPlacement([], { type: 'FINAL', courseCode: 'A 1', courseName: '', date: SAT, slot: 'F2' });
    list = rules.applyPlacement(list, { type: 'FINAL', courseCode: 'A 1', courseName: '', date: SUN, slot: 'F3' });
    expect(list.map((p) => `${p.kind} ${p.date} ${p.slot}`).sort()).toEqual([`FINAL ${SUN} F3`, `MAKEUP ${SUN} F4`].sort());
  });

  test('TC-EX-10: clearing a course removes all of its exams', () => {
    let list = rules.applyPlacement([], { type: 'FINAL', courseCode: 'A 1', courseName: '', date: SAT, slot: 'F2' });
    list = rules.applyPlacement(list, { type: 'FINAL', courseCode: 'B 2', courseName: '', date: SAT, slot: 'F3' });
    expect(rules.clearPlacement(list, 'A 1').map((p) => p.courseCode)).toEqual(['B 2', 'B 2']);
  });
});

describe('Req 171: swapping two exams', () => {
  test('TC-EX-11: two courses exchange their dates and slots', () => {
    let list = rules.applyPlacement([], { type: 'MIDTERM', courseCode: 'A 1', courseName: 'A', date: SAT, slot: 'M1' });
    list = rules.applyPlacement(list, { type: 'MIDTERM', courseCode: 'B 2', courseName: 'B', date: SUN, slot: 'M3' });
    const { placements, error } = rules.swapPlacements('MIDTERM', list, 'A 1', 'B 2');
    expect(error).toBeUndefined();
    expect(rules.placeKey('MIDTERM', placements, 'A 1')).toBe(`${SUN} M3`);
    expect(rules.placeKey('MIDTERM', placements, 'B 2')).toBe(`${SAT} M1`);
  });

  test('TC-EX-12: swapping finals takes the second-chance midterms along', () => {
    let list = rules.applyPlacement([], { type: 'FINAL', courseCode: 'A 1', courseName: '', date: SAT, slot: 'F2' });
    list = rules.applyPlacement(list, { type: 'FINAL', courseCode: 'B 2', courseName: '', date: SUN, slot: 'F3' });
    const { placements } = rules.swapPlacements('FINAL', list, 'A 1', 'B 2');
    const of = (code) => placements.filter((p) => p.courseCode === code).map((p) => `${p.kind} ${p.date} ${p.slot}`).sort();
    expect(of('A 1')).toEqual([`FINAL ${SUN} F3`, `MAKEUP ${SUN} F4`].sort());
    expect(of('B 2')).toEqual([`FINAL ${SAT} F2`, `MAKEUP ${SAT} F1`].sort());
  });

  test('TC-EX-13: both courses must be placed, and be two different courses', () => {
    const list = rules.applyPlacement([], { type: 'MIDTERM', courseCode: 'A 1', courseName: '', date: SAT, slot: 'M1' });
    expect(rules.swapPlacements('MIDTERM', list, 'A 1', 'B 2').error).toMatch(/must already be placed/);
    expect(rules.swapPlacements('MIDTERM', list, 'A 1', 'A 1').error).toMatch(/different/);
  });
});

describe('Req 172: the automatic checks', () => {
  const courses = [{ courseCode: 'A 1' }, { courseCode: 'B 2' }, { courseCode: 'C 3' }];

  test('TC-EX-14: a course with no exam is missing, an exam of a course not offered is unknown', () => {
    let list = rules.applyPlacement([], { type: 'MIDTERM', courseCode: 'A 1', courseName: '', date: SAT, slot: 'M1' });
    list = rules.applyPlacement(list, { type: 'MIDTERM', courseCode: 'Z 9', courseName: '', date: SAT, slot: 'M2' });
    const checks = rules.runChecks({ type: 'MIDTERM', courses, placements: list, registeredByCourse: new Map() });
    expect(checks.missing).toEqual(['B 2', 'C 3']);
    expect(checks.unknown).toEqual(['Z 9']);
    expect(checks.ok).toBe(false);
    expect(rules.describeChecks(checks)).toMatch(/no exam yet/);
  });

  test('TC-EX-15: a student registered in two courses with exams on the same day is a clash, whatever the slots', () => {
    let list = rules.applyPlacement([], { type: 'MIDTERM', courseCode: 'A 1', courseName: '', date: SAT, slot: 'M1' });
    list = rules.applyPlacement(list, { type: 'MIDTERM', courseCode: 'B 2', courseName: '', date: SAT, slot: 'M1' });
    list = rules.applyPlacement(list, { type: 'MIDTERM', courseCode: 'C 3', courseName: '', date: SUN, slot: 'M2' });
    list = rules.applyPlacement(list, { type: 'MIDTERM', courseCode: 'B 2', courseName: '', date: SAT, slot: 'M3' });
    const registered = new Map([['A 1', new Set(['s1', 's2'])], ['B 2', new Set(['s2', 's3'])], ['C 3', new Set(['s1', 's2'])]]);
    const clashes = rules.findClashes(list, rules.findConflictPairs(courses, registered));
    expect(clashes).toEqual([{ date: SAT, courses: ['A 1', 'B 2'], students: 1, sameSemester: false }]);
  });

  test('TC-EX-16: two courses on one day with no student in common is not a clash', () => {
    let list = rules.applyPlacement([], { type: 'MIDTERM', courseCode: 'A 1', courseName: '', date: SAT, slot: 'M1' });
    list = rules.applyPlacement(list, { type: 'MIDTERM', courseCode: 'B 2', courseName: '', date: SAT, slot: 'M1' });
    const registered = new Map([['A 1', new Set(['s1'])], ['B 2', new Set(['s2'])]]);
    expect(rules.findClashes(list, rules.findConflictPairs(courses, registered))).toEqual([]);
  });

  test('TC-EX-17: a complete schedule with no clash passes', () => {
    let list = [];
    courses.forEach((c, i) => { list = rules.applyPlacement(list, { type: 'MIDTERM', courseCode: c.courseCode, courseName: '', date: SAT, slot: `M${i + 1}` }); });
    expect(rules.runChecks({ type: 'MIDTERM', courses, placements: list, registeredByCourse: new Map() }).ok).toBe(true);
  });
});

describe('Reqs 178, 181: swap voting', () => {
  const at = (list, courseCode, date, slot) => rules.applyPlacement(list, { type: 'MIDTERM', courseCode, courseName: courseCode, date, slot });
  // A on Saturday, B on Sunday, C on Saturday in another slot.
  const draft = at(at(at([], 'A 1', SAT, 'M1'), 'B 2', SUN, 'M2'), 'C 3', SAT, 'M3');

  test('TC-EX-78: a swap is offered only when it keeps one exam a day for everyone', () => {
    const codes = ['C 3', 'A 1', 'B 2'];
    expect(rules.allowedSwaps({ type: 'MIDTERM', placements: draft, codes, conflictPairs: [] }))
      .toEqual([['A 1', 'B 2'], ['A 1', 'C 3'], ['B 2', 'C 3']]);
    // B and C share students: B cannot take A's Saturday, where C is.
    const conflictPairs = [{ courses: ['B 2', 'C 3'], students: 1 }];
    expect(rules.allowedSwaps({ type: 'MIDTERM', placements: draft, codes, conflictPairs }))
      .toEqual([['A 1', 'C 3'], ['B 2', 'C 3']]);
  });

  test('TC-EX-79: the chosen swaps are stored in code order, each course once, allowed pairs only', () => {
    const allowed = [['A 1', 'B 2'], ['A 1', 'C 3']];
    expect(rules.readSwaps([{ courseA: 'B 2', courseB: 'A 1' }], allowed)).toEqual({ swaps: [{ courseA: 'A 1', courseB: 'B 2' }] });
    expect(rules.readSwaps([{ courseA: 'A 1', courseB: 'A 1' }], allowed).error).toMatch(/two different courses/);
    expect(rules.readSwaps([{ courseA: 'B 2', courseB: 'C 3' }], allowed).error).toMatch(/cannot be swapped/);
    expect(rules.readSwaps([{ courseA: 'A 1', courseB: 'B 2' }, { courseA: 'A 1', courseB: 'C 3' }], allowed).error).toMatch(/already in another/);
  });

  test('TC-EX-18: one row per requested pair, most requested first, counted against the students in both courses', () => {
    const registeredByCourse = new Map([['A 1', new Set(['s1', 's2', 's3'])], ['B 2', new Set(['s1', 's2'])], ['C 3', new Set(['s3'])]]);
    const swaps = [{ courseA: 'A 1', courseB: 'C 3' }, { courseA: 'A 1', courseB: 'B 2' }, { courseA: 'B 2', courseB: 'A 1' }];
    const rows = rules.buildSwapResults({ type: 'MIDTERM', placements: draft, draftPlacements: draft, swaps, registeredByCourse });
    expect(rows.map((r) => [r.courseA.courseCode, r.courseB.courseCode, r.requests, r.eligible, r.percent, r.state])).toEqual([
      ['A 1', 'B 2', 2, 2, 100, 'OPEN'],
      ['A 1', 'C 3', 1, 1, 100, 'OPEN'],
    ]);
  });

  test('TC-EX-80: an applied swap reads SWAPPED and blocks the other pairs of its courses', () => {
    const working = rules.swapPlacements('MIDTERM', draft, 'A 1', 'B 2').placements;
    const state = (courseA, courseB) => rules.swapState({ type: 'MIDTERM', placements: working, draftPlacements: draft, courseA, courseB, conflictPairs: [] });
    expect(state('A 1', 'B 2')).toEqual({ state: 'SWAPPED', reason: '' });
    expect(state('A 1', 'C 3')).toMatchObject({ state: 'UNAVAILABLE', reason: expect.stringContaining('A 1') });
  });
});

describe('Req 172: courses that cannot share a day', () => {
  const course = (courseCode, courseType, semester, major = 'BOTH') => ({ courseCode, courseType, semesters: [semester], major });

  test('TC-EX-60: every pair with a student in both courses is listed with the count, electives too', () => {
    const courses = [course('A 1', 'elective', 7), course('B 1', 'elective', 7), course('C 1', 'elective', 7)];
    const registered = new Map([['A 1', new Set(['s1', 's2'])], ['B 1', new Set(['s2'])], ['C 1', new Set(['s3'])]]);
    expect(rules.findConflictPairs(courses, registered)).toEqual([{ courses: ['A 1', 'B 1'], students: 1, sameSemester: false }]);
  });

  test('TC-EX-73: core courses of the same semester and major cannot share a day even with no registrations', () => {
    const courses = [
      course('A 1', 'core', 5, 'CS'), course('B 1', 'core', 5), course('C 1', 'core', 5, 'DMET'),
      course('D 1', 'core', 3, 'CS'), course('E 1', 'elective', 5, 'CS'),
    ];
    // A (CS) and C (DMET) are different majors, D is another semester, E is an elective.
    expect(rules.findConflictPairs(courses).map((pair) => pair.courses.join('+'))).toEqual(['A 1+B 1', 'B 1+C 1']);
  });
});

describe('Req 170, 172: courses without an exam, and the suggested schedule', () => {
  test('TC-EX-61: some courses have no exam of a type', () => {
    expect(slots.hasExam('DMET 706', 'MIDTERM', 'Winter 2026')).toBe(false);
    expect(slots.hasExam('CSEN 706', 'FINAL', 'Spring 2027')).toBe(false);
    for (const code of ['CSEN 704', 'CSEN 903', 'CSEN 1002', 'DMET 904', 'DMET 1002']) {
      expect(slots.hasExam(code, 'MIDTERM', 'Winter 2026')).toBe(false);
      expect(slots.hasExam(code, 'FINAL', 'Spring 2027')).toBe(false);
    }
    expect(slots.hasExam('DMET 602', 'FINAL', 'Spring 2027')).toBe(false);
    expect(slots.hasExam('CHEMp 102', 'MIDTERM', 'Spring 2027')).toBe(false);
    expect(slots.hasExam('CHEMp 102', 'FINAL', 'Winter 2026')).toBe(false);
    expect(slots.hasExam('CHEMp 102', 'FINAL', 'Spring 2027')).toBe(true);
    expect(slots.hasExam('CHEMt 102', 'MIDTERM', 'Winter 2026')).toBe(true);
  });

  const course = (courseCode, semester) => ({ courseCode, courseName: courseCode, semesters: [semester], major: 'BOTH', courseType: 'core' });

  test('TC-EX-62: every unplaced course gets a place, same-semester courses on different days, placed ones stay', () => {
    const courses = [course('A 1', 1), course('B 1', 1), course('C 3', 3)];
    const placements = [{ courseCode: 'A 1', kind: 'MIDTERM', date: SAT, slot: 'M1' }];
    const out = rules.suggestPlacements({ type: 'MIDTERM', startDate: SAT, endDate: SUN, courses, placements, conflictPairs: rules.findConflictPairs(courses) });
    expect(out.map((p) => p.courseCode).sort()).toEqual(['B 1', 'C 3']);
    expect(out.find((p) => p.courseCode === 'B 1').date).toBe(SUN);
  });

  test('TC-EX-63: courses with a student in both never share a day, and one with no free day is left out', () => {
    const courses = ['A', 'B', 'C'].map((code, i) => course(code, i + 1));
    const conflictPairs = [{ courses: ['A', 'B'], students: 1 }, { courses: ['A', 'C'], students: 1 }, { courses: ['B', 'C'], students: 1 }];
    const out = rules.suggestPlacements({ type: 'FINAL', startDate: SAT, endDate: SUN, courses, placements: [], conflictPairs });
    expect(out).toHaveLength(2);
    expect(new Set(out.map((p) => p.date))).toEqual(new Set([SAT, SUN]));
  });
});

describe('Req 178: courses shared between semesters', () => {
  test('TC-EX-65: the semesters of a course come from its eligible groups', () => {
    expect(rules.groupSemesters([{ major: 'CS', semester: 5 }, { major: 'DMET', semester: 5 }])).toEqual([5]);
    expect(rules.groupSemesters([{ major: 'DMET', semester: 5 }, { major: 'CS', semester: 7 }])).toEqual([5, 7]);
  });
});

describe('Req 173: how long voting stays open', () => {
  test('TC-EX-71: from 2 minutes to 48 hours, ending before the final submission date', () => {
    const now = new Date('2026-12-01T10:00:00Z');
    const check = (durationMinutes, finalDeadline) => rules.validateVotingDuration({ durationMinutes, now, finalDeadline });
    expect(check(2)).toBeNull();
    expect(check(2880)).toBeNull();
    expect(check(1)).toMatch(/2 minutes and 48 hours/);
    expect(check(2881)).toMatch(/2 minutes and 48 hours/);
    expect(check(60, new Date('2026-12-01T10:30:00Z'))).toMatch(/final submission date/);
    expect(check(60, new Date('2026-12-01T12:00:00Z'))).toBeNull();
  });
});

describe('Reqs 179, 180, 183: the notification copy', () => {
  test('TC-EX-19: voting start, voting end and the final schedule have their own wording', () => {
    const opened = templates.examVotingOpened({ examType: 'MIDTERM', term: 'Winter 2026', closesAt: new Date('2026-12-09T12:30:00Z') });
    expect(opened.message).toContain('until 9 Dec 2026, 14:30 (Cairo time)');
    const closed = templates.examVotingClosed({ examType: 'FINAL', term: 'Winter 2026' });
    const published = templates.examFinalPublished({ examType: 'FINAL', term: 'Winter 2026' });
    expect(opened).toMatchObject({ type: TYPE.EXAM_SCHEDULE, event: EVENT.OPEN });
    expect(opened.title).toMatch(/Midterms exam voting has started/);
    expect(closed).toMatchObject({ type: TYPE.EXAM_SCHEDULE, event: EVENT.CLOSED });
    expect(closed.title).toMatch(/Finals exam voting has ended/);
    expect(published).toMatchObject({ type: TYPE.EXAM_SCHEDULE, event: EVENT.PUBLISHED });
  });

  test('TC-EX-20: both kinds of student may receive an exam schedule notification', () => {
    expect(TYPE_AUDIENCE[TYPE.EXAM_SCHEDULE]).toEqual(['NORMAL', 'ADVISING']);
  });
});
