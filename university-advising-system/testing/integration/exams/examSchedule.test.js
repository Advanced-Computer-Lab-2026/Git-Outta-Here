// Requirements 166-183: exam schedules (midterms and finals): build, publish, vote, decide, history, notifications
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');
const { hasExam } = require('../../../server/constants/examSlots');
const { runExamVotingJobs } = require('../../../server/services/examVotingService');

const BASE = '/api/exam-schedules';
// The seed dates the terms from today, so every date below is worked out from the term itself.
let START; // a Saturday near the end of the term
let END; // the last Thursday of the term: about 5 weeks of exam days
let FRIDAY; // a Friday inside the period
let DAY2; let DAY3; // the Sunday and the Monday after START
let FINALS_START; // a Saturday earlier in the term, so the Finals schedule has room for two finals a day
let BEFORE_TERM; let AFTER_TERM;
const ymd = (date) => date.toISOString().slice(0, 10);
const addDays = (text, days) => { const d = new Date(`${text}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return ymd(d); };
const nextDay = (text, weekday) => { let d = text; while (new Date(`${d}T00:00:00Z`).getUTCDay() !== weekday) d = addDays(d, 1); return d; };
const prevDay = (text, weekday) => { let d = text; while (new Date(`${d}T00:00:00Z`).getUTCDay() !== weekday) d = addDays(d, -1); return d; };

let coordinator; let admin; let mina; let mariam; let ahmedToken; let outsiderToken; let outsiderUser;
let humaCodes;
let term; let ahmed; let mine; let midterm; let finals; let courseCodes;
let swap; // the swap Ahmed asks for: { courseA, courseB }

const place = (id, courseCode, date, slot, token = coordinator) => api.put(`${BASE}/${id}/placements`, token, { courseCode, date, slot });
const detail = async (id, token = coordinator) => (await api.get(`${BASE}/${id}`, token)).body.data;
const notificationsOf = (userId, event) => model('Notification').find({ userId, type: 'EXAM_SCHEDULE', 'metadata.event': event }).lean();

/** Empties the working copy and fills it with the suggested schedule, which never has a clash. */
async function placeAll(id) {
  await model('ExamSchedule').updateOne({ _id: id }, { $set: { placements: [] } });
  const res = await api.post(`${BASE}/${id}/suggest`, coordinator, {});
  if (res.status !== 200 || !res.body.data.checks.ok) throw new Error(`Could not fill the schedule: ${res.body.message}`);
}

/** The first day of the period, other than its own, on which a placed course can go without a clash. */
function freeDay(view, code) {
  const others = new Set(view.conflictPairs.filter((p) => p.courses.includes(code)).flatMap((p) => p.courses));
  others.delete(code);
  const current = view.placements.find((p) => p.courseCode === code).date;
  for (let date = START; date <= END; date = addDays(date, 1)) {
    const isFriday = new Date(`${date}T00:00:00Z`).getUTCDay() === 5;
    if (!isFriday && date !== current && !view.placements.some((p) => p.date === date && others.has(p.courseCode))) return date;
  }
  throw new Error(`No free day for ${code}`);
}

beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  admin = await tokenFor(A.admin.email);
  mina = await tokenFor(A.advisorMina.email);
  mariam = await tokenFor(A.advisorMariam.email);
  ahmedToken = await tokenFor(A.ahmed.email);

  term = await model('AcademicTerm').findOne({ name: 'Winter 2026' });
  const termLast = ymd(term.termEnd);
  END = prevDay(termLast, 4); // Thursday
  START = nextDay(addDays(END, -34), 6); // Saturday, about five weeks before
  FRIDAY = nextDay(addDays(START, 1), 5);
  DAY2 = addDays(START, 1);
  DAY3 = addDays(START, 2);
  FINALS_START = nextDay(addDays(ymd(term.termStart), 3), 6);
  BEFORE_TERM = addDays(ymd(term.termStart), -20);
  AFTER_TERM = addDays(termLast, 40);
  ahmed = await model('Student').findOne({ studentId: A.ahmed.studentId });
  // A student with no processed schedule this term: still told about the exam schedule (Req. 179).
  const processed = await model('ProcessedSchedule').distinct('student', { term: 'Winter 2026', scheduleStatus: 'Processed' });
  const outsider = await model('Student').findOne({ _id: { $nin: processed }, enrollmentStatus: 'ACTIVE' });
  outsiderUser = await model('User').findById(outsider.user);
  outsiderToken = await tokenFor(outsiderUser.email);

  const registered = await model('ProcessedSchedule').findOne({ student: ahmed._id, term: 'Winter 2026', scheduleStatus: 'Processed' }).lean();
  const offered = await model('CourseOffering').find({ term: term._id, publicationStatus: 'published' }).populate('course', 'courseCode courseType').lean();
  // CHEMp 102 is offered in the Winter term but has neither exam in it.
  const examined = (o) => o.course.courseType !== 'huma' && hasExam(o.course.courseCode, 'MIDTERM', term.name);
  courseCodes = offered.filter(examined).map((o) => o.course.courseCode);
  humaCodes = offered.filter((o) => o.course.courseType === 'huma').map((o) => o.course.courseCode);
  const norm = (c) => String(c).replace(/\s+/g, '').toUpperCase();
  const own = new Set(registered.slots.map((s) => norm(s.courseCode)));
  mine = courseCodes.filter((c) => own.has(norm(c)));
});
afterAll(disconnect);

describe('Req 167: creating a schedule', () => {
  test('TC-EX-21: the slot definitions are available to every role', async () => {
    const res = await api.get(`${BASE}/slots`, ahmedToken);
    expect(res.status).toBe(200);
    expect(res.body.data.midterm).toHaveLength(4);
    expect(res.body.data.final.map((s) => s.key)).toEqual(['F1', 'F2', 'F3', 'F4']);
  });

  test('TC-EX-22: only the Coordinator creates a schedule', async () => {
    for (const token of [admin, mina, ahmedToken]) {
      // eslint-disable-next-line no-await-in-loop
      const res = await api.post(BASE, token, { type: 'MIDTERM', startDate: START, endDate: END });
      expect(res.status).toBe(403);
    }
    expect((await api.post(BASE, null, { type: 'MIDTERM', startDate: START, endDate: END })).status).toBe(401);
  });

  test('TC-EX-77: the Coordinator reads the fewest exam days of each schedule', async () => {
    expect((await api.get(`${BASE}/minimum-days`, admin)).status).toBe(403);
    const res = await api.get(`${BASE}/minimum-days`, coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data.MIDTERM).toMatchObject({ days: expect.any(Number), group: expect.stringMatching(/^Semester /) });
    expect(res.body.data.FINAL.days).toBeGreaterThan(0);
  });

  test('TC-EX-23: a Friday, a period outside the term and an unknown type are refused', async () => {
    expect((await api.post(BASE, coordinator, { type: 'MIDTERM', startDate: FRIDAY, endDate: END })).status).toBe(400);
    expect((await api.post(BASE, coordinator, { type: 'MIDTERM', startDate: nextDay(BEFORE_TERM, 6), endDate: addDays(nextDay(BEFORE_TERM, 6), 4) })).status).toBe(400);
    expect((await api.post(BASE, coordinator, { type: 'QUIZ', startDate: START, endDate: END })).status).toBe(400);
  });

  test('TC-EX-24: a Midterms and a Finals schedule are created for the term, once each', async () => {
    const m = await api.post(BASE, coordinator, { type: 'MIDTERM', startDate: START, endDate: END });
    expect(m.status).toBe(201);
    expect(m.body.data).toMatchObject({ termName: 'Winter 2026', type: 'MIDTERM', state: 'WORKING', voting: 'NOT_STARTED' });
    midterm = m.body.data._id;
    const f = await api.post(BASE, coordinator, { type: 'FINAL', startDate: FINALS_START, endDate: END });
    expect(f.status).toBe(201);
    finals = f.body.data._id;
    expect((await api.post(BASE, coordinator, { type: 'MIDTERM', startDate: START, endDate: END })).status).toBe(409);
  });

  test('TC-EX-25: the schedule lists the published offerings of the term, without HUMA courses, as its courses', async () => {
    const view = await detail(midterm);
    expect(view.courses.map((c) => c.courseCode).sort()).toEqual([...courseCodes].sort());
    expect(view.courses.every((c) => c.placed === false)).toBe(true);
    expect(view.courses.every((c) => ['core', 'elective'].includes(c.courseType))).toBe(true);
    expect(Array.isArray(view.conflictPairs)).toBe(true);
  });
});

describe('Req 167: changing the exam period', () => {
  const change = (startDate, endDate, token = coordinator) => api.put(`${BASE}/${midterm}/period`, token, { startDate, endDate });

  test('TC-EX-75: only the Coordinator changes it, inside the term, never over an exam, and it is recorded', async () => {
    expect((await change(START, DAY3, admin)).status).toBe(403);
    expect((await change(FRIDAY, END)).status).toBe(400);
    expect((await change(START, AFTER_TERM)).status).toBe(400);
    const res = await change(START, DAY3);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ startDate: START, endDate: DAY3 });
    await place(midterm, mine[0], DAY3, 'M1');
    const refused = await change(START, DAY2);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toContain(mine[0]);
    expect((await change(START, END)).status).toBe(200);
    expect(await model('ExamScheduleLog').countDocuments({ schedule: midterm, action: 'PERIOD_CHANGED' })).toBe(2);
    // Leave the schedule and its history as the next tests expect them.
    await model('ExamSchedule').updateOne({ _id: midterm }, { $set: { placements: [] } });
    await model('ExamScheduleLog').deleteMany({ schedule: midterm, courseCode: mine[0] });
  });
});

describe('Reqs 168, 169, 171: placing, moving, swapping and clearing', () => {
  test('TC-EX-64: only the Coordinator asks for a suggested schedule, which fills every course without a clash', async () => {
    expect((await api.post(`${BASE}/${midterm}/suggest`, admin, {})).status).toBe(403);
    const res = await api.post(`${BASE}/${midterm}/suggest`, coordinator, {});
    expect(res.status).toBe(200);
    expect(res.body.data.checks).toMatchObject({ ok: true, missing: [], clashes: [] });
    expect(res.body.data.placedCourses).toBe(courseCodes.length);
    // Leave the schedule and its history empty again for the tests that place by hand.
    await model('ExamSchedule').updateOne({ _id: midterm }, { $set: { placements: [] } });
    await model('ExamScheduleLog').deleteMany({ schedule: midterm, note: 'Suggested' });
  });

  test('TC-EX-59: a HUMA course has no exam, so it cannot be placed', async () => {
    expect(humaCodes.length).toBeGreaterThan(0);
    expect((await place(midterm, humaCodes[0], START, 'M1')).status).toBe(400);
  });

  test('TC-EX-26: placing needs a slot of the schedule, inside its period, never on a Friday', async () => {
    const code = mine[0];
    expect((await place(midterm, code, FRIDAY, 'M1')).status).toBe(400);
    expect((await place(midterm, code, AFTER_TERM, 'M1')).status).toBe(400);
    expect((await place(midterm, code, START, 'F2')).status).toBe(400);
    expect((await place(midterm, 'NOPE 999', START, 'M1')).status).toBe(400);
  });

  test('TC-EX-27: a midterm is placed, then moved, and each is recorded', async () => {
    const code = mine[0];
    const placed = await place(midterm, code, START, 'M1');
    expect(placed.status).toBe(200);
    expect(placed.body.data.placements).toEqual([expect.objectContaining({ courseCode: code, kind: 'MIDTERM', date: START, slot: 'M1' })]);
    const moved = await place(midterm, code, DAY2, 'M3');
    expect(moved.body.data.placements).toHaveLength(1);
    expect(moved.body.data.placements[0]).toMatchObject({ date: DAY2, slot: 'M3' });
    const log = await model('ExamScheduleLog').find({ schedule: midterm, courseCode: code }).sort({ createdAt: 1 }).lean();
    expect(log.map((e) => e.action)).toEqual(['PLACED', 'MOVED']);
    expect(log[1].before).toMatchObject({ date: START, slot: 'M1' });
    expect(log[1].after).toMatchObject({ date: DAY2, slot: 'M3' });
  });

  test('TC-EX-28: a final is placed with its second-chance midterm, and cannot go directly in a second-chance slot', async () => {
    const code = mine[0];
    expect((await place(finals, code, FINALS_START, 'F1')).status).toBe(400);
    const res = await place(finals, code, FINALS_START, 'F2');
    expect(res.status).toBe(200);
    expect(res.body.data.placements.map((p) => `${p.kind} ${p.slot}`).sort()).toEqual(['FINAL F2', 'MAKEUP F1']);
    const moved = await place(finals, code, addDays(FINALS_START, 1), 'F3');
    expect(moved.body.data.placements.map((p) => `${p.kind} ${p.slot}`).sort()).toEqual(['FINAL F3', 'MAKEUP F4']);
  });

  test('TC-EX-29: two exams are swapped, and the swap is recorded for both courses', async () => {
    const [a, b] = mine;
    await place(midterm, a, START, 'M1');
    await place(midterm, b, DAY3, 'M2');
    const res = await api.post(`${BASE}/${midterm}/swap`, coordinator, { courseA: a, courseB: b });
    expect(res.status).toBe(200);
    const at = (code) => res.body.data.placements.find((p) => p.courseCode === code);
    expect(at(a)).toMatchObject({ date: DAY3, slot: 'M2' });
    expect(at(b)).toMatchObject({ date: START, slot: 'M1' });
    expect(await model('ExamScheduleLog').countDocuments({ schedule: midterm, action: 'SWAPPED' })).toBe(2);
    expect((await api.post(`${BASE}/${midterm}/swap`, coordinator, { courseA: a, courseB: 'NOPE 999' })).status).toBe(400);
  });

  test('TC-EX-30: a placement is cleared', async () => {
    const [a] = mine;
    const res = await api.del(`${BASE}/${midterm}/placements/${encodeURIComponent(a)}`, coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data.placements.some((p) => p.courseCode === a)).toBe(false);
    expect((await api.del(`${BASE}/${midterm}/placements/${encodeURIComponent(a)}`, coordinator)).status).toBe(404);
  });

  test('TC-EX-31: the Administrator and everyone else cannot change a schedule', async () => {
    for (const token of [admin, mina, ahmedToken]) {
      // eslint-disable-next-line no-await-in-loop
      expect((await place(midterm, mine[0], START, 'M1', token)).status).toBe(403);
      // eslint-disable-next-line no-await-in-loop
      expect((await api.post(`${BASE}/${midterm}/publish-draft`, token)).status).toBe(403);
    }
  });
});

describe('Reqs 172, 173: checks and the draft version', () => {
  test('TC-EX-32: an incomplete schedule cannot be published, and nothing is visible to students or advisors', async () => {
    const res = await api.post(`${BASE}/${midterm}/publish-draft`, coordinator);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/no exam yet/);
    expect((await api.get(`${BASE}/${midterm}`, ahmedToken)).status).toBe(404);
    expect((await api.get(`${BASE}/${midterm}`, mina)).status).toBe(404);
    expect((await api.get(BASE, ahmedToken)).body.data).toEqual([]);
    expect((await api.get(BASE, mina)).body.data).toEqual([]);
  });

  test('TC-EX-33: two exams of the same student cannot go on one day, and a clash already there blocks publishing', async () => {
    await placeAll(midterm);
    const [a, b] = mine;
    const view = await detail(midterm);
    const { date } = view.placements.find((p) => p.courseCode === a);
    const refused = await place(midterm, b, date, 'M4');
    expect(refused.status).toBe(409);
    expect(refused.body.message).toMatch(/same day/);
    // A clash can still appear when students register after the exams were placed.
    await model('ExamSchedule').updateOne({ _id: midterm, 'placements.courseCode': b }, { $set: { 'placements.$.date': date } });
    expect((await detail(midterm)).checks.clashes).toEqual(expect.arrayContaining([expect.objectContaining({ date, students: expect.any(Number) })]));
    const res = await api.post(`${BASE}/${midterm}/publish-draft`, coordinator);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/clash/);
    await placeAll(midterm);
  });

  test('TC-EX-34: the draft submission date of the term blocks publishing after it', async () => {
    const past = `${addDays(ymd(term.termStart), 2)}T23:59:59.000Z`;
    expect((await api.put(`/api/terms/${term._id}`, admin, { examDates: { midtermDraft: past } })).status).toBe(200);
    const late = await api.post(`${BASE}/${midterm}/publish-draft`, coordinator);
    expect(late.status).toBe(409);
    expect(late.body.message).toMatch(/draft submission date/);
    expect((await api.put(`/api/terms/${term._id}`, admin, { examDates: { midtermDraft: null } })).status).toBe(200);
  });

  test('TC-EX-35: a complete schedule is published as the draft version, once', async () => {
    const res = await api.post(`${BASE}/${midterm}/publish-draft`, coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ state: 'DRAFT_PUBLISHED', versions: [expect.objectContaining({ label: 'DRAFT', version: 1 })] });
    expect((await api.post(`${BASE}/${midterm}/publish-draft`, coordinator)).status).toBe(409);
  });
});

describe('Reqs 175, 176, 177: who sees what', () => {
  test('TC-EX-36: a student sees only the exams of their own registered courses, labelled Draft version', async () => {
    const res = await api.get(`${BASE}/${midterm}`, ahmedToken);
    expect(res.status).toBe(200);
    expect(res.body.data.version).toMatchObject({ label: 'DRAFT', version: 1 });
    const codes = [...new Set(res.body.data.placements.map((p) => p.courseCode))].sort();
    expect(codes).toEqual([...mine].sort());
    expect(res.body.data.checks).toBeUndefined(); // the working copy and its checks are staff only
  });

  test('TC-EX-37: an advisor sees the whole published schedule, and one advisee\'s exams on request', async () => {
    const all = await api.get(`${BASE}/${midterm}`, mina);
    expect(all.status).toBe(200);
    expect(all.body.data.courses[0]).toEqual(expect.objectContaining({ courseCode: expect.any(String), courseType: expect.any(String), semesters: expect.any(Array) }));
    expect(new Set(all.body.data.placements.map((p) => p.courseCode)).size).toBe(courseCodes.length);
    const own = await api.get(`${BASE}/${midterm}?studentId=${A.ahmed.studentId}`, mina);
    expect(own.status).toBe(200);
    expect([...new Set(own.body.data.placements.map((p) => p.courseCode))].sort()).toEqual([...mine].sort());
    expect((await api.get(`${BASE}/${midterm}?studentId=${A.ahmed.studentId}`, mariam)).status).toBe(403);
  });

  test('TC-EX-38: the Administrator sees the schedule exactly as the Coordinator does, including unpublished ones', async () => {
    const coordinatorView = await detail(midterm);
    const adminView = await detail(midterm, admin);
    expect(adminView.placements).toEqual(coordinatorView.placements);
    expect(adminView.checks).toBeDefined();
    const unpublished = await api.get(`${BASE}/${finals}`, admin);
    expect(unpublished.status).toBe(200);
    expect(unpublished.body.data.state).toBe('WORKING');
  });

  test('TC-EX-39: the lists differ by role: staff see every schedule, students and advisors the published ones', async () => {
    expect((await api.get(BASE, coordinator)).body.data).toHaveLength(2);
    expect((await api.get(BASE, admin)).body.data).toHaveLength(2);
    expect((await api.get(BASE, ahmedToken)).body.data.map((s) => s.type)).toEqual(['MIDTERM']);
    expect((await api.get(BASE, mina)).body.data.map((s) => s.type)).toEqual(['MIDTERM']);
  });
});

describe('Req 173, 174, 178-181: voting', () => {
  test('TC-EX-40: voting cannot be turned on before the draft version is published', async () => {
    expect((await api.post(`${BASE}/${finals}/voting/open`, coordinator)).status).toBe(409);
  });

  test('TC-EX-41: a student cannot vote before voting is on', async () => {
    expect((await api.put(`${BASE}/${midterm}/vote`, ahmedToken, { swaps: [] })).status).toBe(409);
  });

  test('TC-EX-67: voting needs a time from 2 minutes to 48 hours that ends before the final submission date', async () => {
    const open = (body) => api.post(`${BASE}/${midterm}/voting/open`, coordinator, body);
    for (const durationMinutes of [undefined, 1, 2881, 2.5, '60']) {
      // eslint-disable-next-line no-await-in-loop
      expect((await open({ durationMinutes })).status).toBe(400);
    }
    const past = `${addDays(ymd(term.termStart), 3)}T23:59:59.000Z`;
    expect((await api.put(`/api/terms/${term._id}`, admin, { examDates: { midtermDraft: null, midtermFinal: past } })).status).toBe(200);
    const late = await open({ durationMinutes: 60 });
    expect(late.status).toBe(400);
    expect(late.body.message).toMatch(/final submission date/);
    expect((await api.put(`/api/terms/${term._id}`, admin, { examDates: { midtermFinal: null } })).status).toBe(200);
    expect((await detail(midterm)).voting).toBe('NOT_STARTED');
  });

  test('TC-EX-42: turning voting on tells every student (also one with no schedule), advisor, coordinator and administrator', async () => {
    const res = await api.post(`${BASE}/${midterm}/voting/open`, coordinator, { durationMinutes: 60 });
    expect(res.status).toBe(200);
    expect(res.body.data.voting).toBe('OPEN');
    expect(res.body.data.votingMsLeft).toBeGreaterThan(59 * 60 * 1000);
    expect(res.body.data.votingMsLeft).toBeLessThanOrEqual(60 * 60 * 1000);
    const ahmedUser = await model('User').findOne({ email: A.ahmed.email });
    const minaUser = await model('User').findOne({ email: A.advisorMina.email });
    const coordinatorUser = await model('User').findOne({ email: A.coordinator.email });
    const adminUser = await model('User').findOne({ email: A.admin.email });
    for (const user of [ahmedUser, outsiderUser, minaUser, coordinatorUser, adminUser]) {
      // eslint-disable-next-line no-await-in-loop
      const list = await notificationsOf(user._id, 'OPEN');
      expect(list).toHaveLength(1);
      expect(list[0].title).toMatch(/Midterms exam voting has started/);
    }
    const students = await model('User').countDocuments({ role: 'STUDENT', status: 'ACTIVE' });
    expect(await model('Notification').countDocuments({ type: 'EXAM_SCHEDULE', 'metadata.event': 'OPEN' })).toBeGreaterThanOrEqual(students);
  });

  test('TC-EX-43: voting is on once only, and a schedule has its own voting', async () => {
    expect((await api.post(`${BASE}/${midterm}/voting/open`, coordinator)).status).toBe(409);
    expect((await detail(finals)).voting).toBe('NOT_STARTED');
    // The exam period is fixed while voting is on.
    expect((await api.put(`${BASE}/${midterm}/period`, coordinator, { startDate: START, endDate: END })).status).toBe(409);
  });

  test('TC-EX-44: a student votes to swap two of their exams, sees the vote and withdraws it', async () => {
    const view = await detail(midterm, ahmedToken);
    expect(view.allowedSwaps.length).toBeGreaterThan(0);
    const [courseA, courseB] = view.allowedSwaps[0];
    swap = { courseA, courseB };
    // Named in either order, it is stored as one pair.
    const first = await api.put(`${BASE}/${midterm}/vote`, ahmedToken, { swaps: [{ courseA: courseB, courseB: courseA }] });
    expect(first.status).toBe(200);
    expect((await detail(midterm, ahmedToken)).mySwaps).toEqual([swap]);
    expect((await api.put(`${BASE}/${midterm}/vote`, ahmedToken, { swaps: [swap] })).status).toBe(200);
    expect(await model('ExamVote').countDocuments({ schedule: midterm, student: ahmed._id })).toBe(1);
    expect((await api.del(`${BASE}/${midterm}/vote`, ahmedToken)).status).toBe(200);
    expect(await model('ExamVote').countDocuments({ schedule: midterm, student: ahmed._id })).toBe(0);
    expect((await api.put(`${BASE}/${midterm}/vote`, ahmedToken, { swaps: [swap] })).status).toBe(200);
  });

  test('TC-EX-45: a swap with a course the student is not registered in, a repeated course, or by anyone else, is refused', async () => {
    const stranger = courseCodes.find((c) => !mine.includes(c));
    const vote = (swaps, token = ahmedToken) => api.put(`${BASE}/${midterm}/vote`, token, { swaps });
    expect((await vote([{ courseA: mine[0], courseB: stranger }])).status).toBe(400);
    expect((await vote([{ courseA: mine[0], courseB: mine[0] }])).status).toBe(400);
    expect((await vote([swap, swap])).status).toBe(400);
    expect((await api.put(`${BASE}/${midterm}/vote`, ahmedToken, {})).status).toBe(400);
    expect((await vote([swap], mina)).status).toBe(403);
    expect((await vote([swap], coordinator)).status).toBe(403);
    expect((await detail(midterm, ahmedToken)).mySwaps).toEqual([swap]);
  });

  test('TC-EX-66: a course shared between semesters cannot be swapped and its pairs are not in the results', async () => {
    const shared = await model('CourseOffering').find({ term: term._id, publicationStatus: 'published' }).populate('course', 'courseCode courseType').lean();
    const code = swap.courseA;
    const target = shared.find((o) => o.course.courseCode === code);
    await model('CourseOffering').updateOne({ _id: target._id }, { $set: { eligibleGroups: [{ major: 'DMET', semester: 5 }, { major: 'CS', semester: 7 }] } });
    expect((await detail(midterm, ahmedToken)).allowedSwaps.flat()).not.toContain(code);
    expect((await api.put(`${BASE}/${midterm}/vote`, ahmedToken, { swaps: [swap] })).status).toBe(400);
    expect((await api.get(`${BASE}/${midterm}/results`, coordinator)).body.data.rows).toEqual([]);
    await model('CourseOffering').updateOne({ _id: target._id }, { $set: { eligibleGroups: target.eligibleGroups } });
  });

  test('TC-EX-46: the results are the requested pairs with counts only, for the Coordinator and the Administrator', async () => {
    for (const token of [coordinator, admin]) {
      // eslint-disable-next-line no-await-in-loop
      const res = await api.get(`${BASE}/${midterm}/results`, token);
      expect(res.status).toBe(200);
      expect(res.body.data.voters).toBe(1);
      expect(res.body.data.rows).toHaveLength(1);
      const [row] = res.body.data.rows;
      expect(row).toMatchObject({ courseA: { courseCode: swap.courseA }, courseB: { courseCode: swap.courseB }, requests: 1, state: 'OPEN' });
      expect(row.eligible).toBeGreaterThanOrEqual(1);
      expect(row.percent).toBeGreaterThan(0);
      expect(row.semesters.every(Number.isInteger)).toBe(true);
      expect(JSON.stringify(res.body)).not.toMatch(new RegExp(String(ahmed._id)));
    }
    expect((await api.get(`${BASE}/${midterm}/results`, mina)).status).toBe(403);
    expect((await api.get(`${BASE}/${midterm}/results`, ahmedToken)).status).toBe(403);
  });

  test('TC-EX-47: a decision waits until voting closes', async () => {
    expect((await api.put(`${BASE}/${midterm}/decisions/${encodeURIComponent(swap.courseA)}`, coordinator, { decision: 'KEPT' })).status).toBe(409);
    expect((await api.post(`${BASE}/${midterm}/publish-final`, coordinator)).status).toBe(409); // voting is still on
  });

  test('TC-EX-68: a running vote has no way to be closed early', async () => {
    expect((await api.post(`${BASE}/${midterm}/voting/close`, coordinator)).status).toBe(404);
    await runExamVotingJobs();
    expect((await detail(midterm)).voting).toBe('OPEN');
  });

  test('TC-EX-48: voting closes at its deadline, tells everyone once, and cannot be turned on again', async () => {
    await model('ExamSchedule').updateOne({ _id: midterm }, { $set: { 'voting.closesAt': new Date(Date.now() - 1000) } });
    // The deadline holds even before the scheduled job runs.
    expect((await api.put(`${BASE}/${midterm}/vote`, ahmedToken, { swaps: [swap] })).status).toBe(409);
    await runExamVotingJobs();
    expect((await detail(midterm)).voting).toBe('CLOSED');
    const ahmedUser = await model('User').findOne({ email: A.ahmed.email });
    const adminUser = await model('User').findOne({ email: A.admin.email });
    expect(await notificationsOf(ahmedUser._id, 'CLOSED')).toHaveLength(1);
    expect(await notificationsOf(adminUser._id, 'CLOSED')).toHaveLength(1);
    expect((await api.post(`${BASE}/${midterm}/voting/open`, coordinator, { durationMinutes: 60 })).status).toBe(409);
    const entry = await model('ExamScheduleLog').findOne({ schedule: midterm, action: 'VOTING_CLOSED' }).lean();
    expect(entry.actor).toMatchObject({ fullName: 'System', role: 'SYSTEM' });
  });

  test('TC-EX-69: after voting closes a student sees no draft, while advisors and staff still do', async () => {
    const student = (await api.get(`${BASE}/${midterm}`, ahmedToken)).body.data;
    expect(student).toMatchObject({ awaitingFinal: true, placements: [], mySwaps: [], allowedSwaps: [] });
    expect((await api.get(`${BASE}/${midterm}`, mina)).body.data.placements.length).toBeGreaterThan(0);
    expect((await detail(midterm)).placements.length).toBeGreaterThan(0);
  });

  test('TC-EX-70: a vote opened without a deadline is given 48 hours', async () => {
    await model('ExamSchedule').updateOne({ _id: midterm }, { $set: { 'voting.status': 'OPEN', 'voting.closesAt': null } });
    const view = await detail(midterm);
    expect(view.voting).toBe('OPEN');
    expect(view.votingMsLeft).toBeGreaterThan(47 * 60 * 60 * 1000);
    await model('ExamSchedule').updateOne({ _id: midterm }, { $set: { 'voting.status': 'CLOSED' } });
  });
});

describe('Reqs 182, 183: decisions and the final version', () => {
  test('TC-EX-49: a change is recorded only after the exam is moved, a keep only while it is not', async () => {
    const code = swap.courseA;
    const path = `${BASE}/${midterm}/decisions/${encodeURIComponent(code)}`;
    expect((await api.put(path, coordinator, { decision: 'CHANGED' })).status).toBe(409); // not moved yet
    expect((await api.put(path, coordinator, { decision: 'MAYBE' })).status).toBe(400);
    const view = await detail(midterm);
    expect((await place(midterm, code, freeDay(view, code), 'M4')).status).toBe(200);
    expect((await api.put(path, coordinator, { decision: 'KEPT' })).status).toBe(409); // it was moved
    const changed = await api.put(path, coordinator, { decision: 'CHANGED', note: 'Moved to Sunday' });
    expect(changed.status).toBe(200);
    expect(changed.body.data.decisions).toEqual([expect.objectContaining({ courseCode: code, decision: 'CHANGED', note: 'Moved to Sunday' })]);
    expect(view.placements.length).toBeGreaterThan(0);
  });

  test('TC-EX-50: a course with no swap requests needs no decision', async () => {
    const other = courseCodes.find((c) => c !== swap.courseA && c !== swap.courseB);
    expect((await api.put(`${BASE}/${midterm}/decisions/${encodeURIComponent(other)}`, coordinator, { decision: 'KEPT' })).status).toBe(400);
  });

  test('TC-EX-51: the final submission date of the term blocks the final version after it', async () => {
    const past = `${addDays(ymd(term.termStart), 3)}T23:59:59.000Z`;
    expect((await api.put(`/api/terms/${term._id}`, admin, { examDates: { midtermDraft: null, midtermFinal: past } })).status).toBe(200);
    const late = await api.post(`${BASE}/${midterm}/publish-final`, coordinator);
    expect(late.status).toBe(409);
    expect(late.body.message).toMatch(/final submission date/);
    expect((await api.put(`/api/terms/${term._id}`, admin, { examDates: { midtermFinal: null } })).status).toBe(200);
  });

  test('TC-EX-52: publishing the final version shows students the new time and tells everyone', async () => {
    const res = await api.post(`${BASE}/${midterm}/publish-final`, coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ state: 'FINAL_PUBLISHED', locked: true });
    expect(res.body.data.versions.map((v) => v.label)).toEqual(['DRAFT', 'FINAL']);
    const seen = (await api.get(`${BASE}/${midterm}`, ahmedToken)).body.data;
    expect(seen.version).toMatchObject({ label: 'FINAL', version: 2 });
    expect(seen.decisions).toEqual(expect.arrayContaining([{ courseCode: swap.courseA, decision: 'CHANGED' }, { courseCode: swap.courseB, decision: 'KEPT' }]));
    expect(seen.decisions).toHaveLength(2);
    const moved = seen.placements.find((p) => p.courseCode === swap.courseA);
    const draftOne = res.body.data.draftPlacements.find((p) => p.courseCode === swap.courseA);
    expect(`${moved.date} ${moved.slot}`).not.toBe(`${draftOne.date} ${draftOne.slot}`);
    const ahmedUser = await model('User').findOne({ email: A.ahmed.email });
    expect(await notificationsOf(ahmedUser._id, 'PUBLISHED')).toHaveLength(1);
    expect(await notificationsOf(outsiderUser._id, 'PUBLISHED')).toHaveLength(1);
  });

  test('TC-EX-53: after the final version nothing about the schedule can change', async () => {
    expect((await place(midterm, mine[0], START, 'M1')).status).toBe(409);
    expect((await api.post(`${BASE}/${midterm}/swap`, coordinator, { courseA: mine[0], courseB: mine[1] })).status).toBe(409);
    expect((await api.del(`${BASE}/${midterm}/placements/${encodeURIComponent(mine[0])}`, coordinator)).status).toBe(409);
    expect((await api.post(`${BASE}/${midterm}/publish-final`, coordinator)).status).toBe(409);
    expect((await api.put(`${BASE}/${midterm}/period`, coordinator, { startDate: START, endDate: END })).status).toBe(409);
  });

  test('TC-EX-54: the final version can be published without any voting', async () => {
    await placeAll(finals);
    const draft = await api.post(`${BASE}/${finals}/publish-draft`, coordinator);
    expect(draft.status).toBe(200);
    const view = draft.body.data;
    // every course has a final and a second-chance midterm
    expect(view.placements.filter((p) => p.kind === 'FINAL')).toHaveLength(courseCodes.length);
    expect(view.placements.filter((p) => p.kind === 'MAKEUP')).toHaveLength(courseCodes.length);
    const final = await api.post(`${BASE}/${finals}/publish-final`, coordinator);
    expect(final.status).toBe(200);
    expect(final.body.data.voting).toBe('NOT_STARTED');
  });
});

describe('Req 173: publishing the draft and starting voting in one step', () => {
  test('TC-EX-72: a refused voting time publishes nothing; a valid one publishes and opens voting', async () => {
    await model('ExamSchedule').updateOne({ _id: finals }, { $set: { versions: [], decisions: [], voting: { status: 'NOT_STARTED' } } });
    const publish = (body) => api.post(`${BASE}/${finals}/publish-draft`, coordinator, body);
    expect((await publish({ durationMinutes: 1 })).status).toBe(400);
    expect(await detail(finals)).toMatchObject({ state: 'WORKING', voting: 'NOT_STARTED' });
    const res = await publish({ durationMinutes: 30 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ state: 'DRAFT_PUBLISHED', voting: 'OPEN' });
    expect(res.body.data.votingMsLeft).toBeGreaterThan(29 * 60 * 1000);
    const actions = await model('ExamScheduleLog').find({ schedule: finals, action: 'VOTING_OPENED' }).lean();
    expect(actions).toHaveLength(1);
  });
});

describe('Exam schedule history', () => {
  test('TC-EX-55: the Coordinator and the Administrator read every recorded change, others do not', async () => {
    for (const token of [coordinator, admin]) {
      // eslint-disable-next-line no-await-in-loop
      const res = await api.get(`${BASE}/history?schedule=${midterm}`, token);
      expect(res.status).toBe(200);
      const actions = new Set(res.body.data.map((e) => e.action));
      ['CREATED', 'PLACED', 'MOVED', 'SWAPPED', 'CLEARED', 'DRAFT_PUBLISHED', 'VOTING_OPENED', 'VOTING_CLOSED', 'DECISION', 'FINAL_PUBLISHED']
        .forEach((action) => expect(actions.has(action)).toBe(true));
      expect(res.body.data[0].actor).toMatchObject({ role: 'COORDINATOR', email: A.coordinator.email });
    }
    expect((await api.get(`${BASE}/history`, mina)).status).toBe(403);
    expect((await api.get(`${BASE}/history`, ahmedToken)).status).toBe(403);
  });

  test('TC-EX-56: the history is filtered by action and searched by course or staff name', async () => {
    const byAction = await api.get(`${BASE}/history?schedule=${midterm}&action=SWAPPED`, coordinator);
    expect(byAction.body.data.every((e) => e.action === 'SWAPPED')).toBe(true);
    expect(byAction.body.data).toHaveLength(2);
    const byCourse = await api.get(`${BASE}/history?schedule=${midterm}&q=${encodeURIComponent(mine[0])}`, admin);
    expect(byCourse.body.data.length).toBeGreaterThan(0);
    expect(byCourse.body.data.every((e) => e.courseCode === mine[0] || /McGonagall/i.test(e.actor.fullName))).toBe(true);
    const byStaff = await api.get(`${BASE}/history?schedule=${midterm}&q=mcgonagall`, admin);
    expect(byStaff.body.data.length).toBeGreaterThan(0);
    const future = await api.get(`${BASE}/history?from=2099-01-01`, admin);
    expect(future.body.data).toEqual([]);
  });
});

describe('Req 166: the exam dates of a term', () => {
  test('TC-EX-57: the dates are saved, kept in order and inside the term', async () => {
    const put = (examDates) => api.put(`/api/terms/${term._id}`, admin, { examDates });
    const at = (days) => `${addDays(ymd(term.termStart), days)}T23:59:59.000Z`;
    const good = await put({ midtermDraft: at(10), midtermFinal: at(20), finalsDraft: at(40), finalsFinal: at(60) });
    expect(good.status).toBe(200);
    expect(good.body.data.examDates).toMatchObject({ midtermDraft: at(10), finalsFinal: at(60) });
    expect((await put({ midtermFinal: at(5) })).status).toBe(400); // before the midterm draft date
    expect((await put({ finalsFinal: `${AFTER_TERM}T23:59:59.000Z` })).status).toBe(400); // after the term
    expect((await put({ midtermDraft: 'not a date' })).status).toBe(400);
    expect((await api.put(`/api/terms/${term._id}`, mina, { examDates: {} })).status).toBe(403);
    expect((await put({ midtermDraft: null, midtermFinal: null, finalsDraft: null, finalsFinal: null })).status).toBe(200);
  });

  test('TC-EX-58: a term is still created and updated without any exam dates', async () => {
    const res = await api.post('/api/terms', admin, {
      name: 'Spring 2031', termStart: '2031-02-05', termEnd: '2031-06-12', teachingStart: '2031-02-05', teachingEnd: '2031-05-25',
      advisingDeadline: '2031-03-15T23:59:59Z', scheduleSwapDeadline: '2031-03-10T23:59:59Z',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.examDates).toBeUndefined();
  });
});
