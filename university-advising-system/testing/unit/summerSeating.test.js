// Requirements: 129, 135, 136 — Summer seating, price and settings rules (no database)
const path = require('path');

const SERVICES = path.resolve(__dirname, '..', '..', 'server', 'services');
const { planSeat, slotsOverlap } = require(path.join(SERVICES, 'summerSeating'));
const rules = require(path.join(SERVICES, 'summerRules'));

const slot = (day, startTime, endTime, assignedCount = 0, maxCapacity = 10) => ({ day, startTime, endTime, assignedCount, maxCapacity });
const group = (groupNumber, ...slots) => ({ groupNumber, slots });
const held = (courseCode, groupNumber, groups, locked = false) => ({ id: courseCode, courseCode, groupNumber, groups, locked });

describe('Req. 135 — choosing a group', () => {
  const sunday = slot('Sunday', '08:15', '09:45');
  const monday = slot('Monday', '08:15', '09:45');

  test('TC-537: slots clash only on the same day with overlapping times', () => {
    expect(slotsOverlap(sunday, slot('Sunday', '09:00', '10:00'))).toBe(true);
    expect(slotsOverlap(sunday, slot('Sunday', '09:45', '11:15'))).toBe(false);
    expect(slotsOverlap(sunday, monday)).toBe(false);
  });

  test('TC-538: a held course moves to another group when that is the only way, but never once finalized', () => {
    const incoming = { courseCode: 'NEW', groups: [group(1, sunday)] };
    const other = [group(1, sunday), group(2, monday)];
    expect(planSeat(incoming, [held('OLD', 1, other)])).toEqual({ groupNumber: 1, moves: [{ id: 'OLD', from: 1, to: 2 }] });
    expect(planSeat(incoming, [held('OLD', 1, other, true)])).toEqual({ reason: 'CLASH', clashesWith: ['OLD'] });
  });

  test('TC-539: a course with no free seat in any group is full', () => {
    const full = { courseCode: 'NEW', groups: [group(1, slot('Sunday', '08:15', '09:45', 10, 10))] };
    expect(planSeat(full, [])).toEqual({ reason: 'FULL' });
    expect(planSeat(full, [], { ignoreCapacity: true })).toEqual({ groupNumber: 1, moves: [] });
  });
});

describe('Reqs. 129, 136 — price and settings', () => {
  test('TC-540: a course costs 800 per credit hour, or 1000 when previously failed', () => {
    const course = { courseCode: 'CSEN 401', creditHours: 4 };
    expect(rules.priceOf(course, { passed: new Set(), failed: new Set() }).amount).toBe(3200);
    expect(rules.priceOf(course, { passed: new Set(), failed: new Set(['CSEN 401']) }).amount).toBe(4000);
  });

  test('TC-541: moving a deadline makes its notices due again', () => {
    const current = {
      votingStart: new Date('2030-05-01'), votingEnd: new Date('2030-05-15'), registrationDeadline: new Date('2030-06-15'),
      minVotes: 2, seatHoldMinutes: 15, votingEndNotifiedAt: new Date(), registrationEndNotifiedAt: new Date(),
    };
    const { settings } = rules.buildSettings({ votingEnd: '2030-05-20' }, { termEnd: new Date('2030-09-01') }, current);
    expect(settings.votingEndNotifiedAt).toBeNull();
    expect(settings.registrationEndNotifiedAt).toEqual(current.registrationEndNotifiedAt);
  });
});
