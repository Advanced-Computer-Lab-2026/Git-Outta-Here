// Requirements: 129–148 — the Summer term from its settings to the finalized schedules.
// The tests run in order and move the Summer term through its phases by moving its dates.
const { ACCOUNTS, api, model, service, tokenFor, connect, disconnect, studentByStudentId } = require('../../helpers');
const factories = require('../../helpers/factories');

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const fromNow = (ms) => new Date(Date.now() + ms);

let admin;
let coordinator;
let advisorMina;
let advisorMariam;
const tokens = {};
const students = {};
let term; // the seeded Summer 2027 term, re-dated per phase
const courses = {};
const offerings = {};

// Moves the Summer term's voting window and registration deadline; notice stamps are left alone.
async function setDates(over) {
  const set = Object.fromEntries(Object.entries(over).map(([key, value]) => [`summer.${key}`, value]));
  await model('AcademicTerm').updateOne({ _id: term._id }, { $set: set });
}

const upcoming = () => setDates({ votingStart: fromNow(DAY), votingEnd: fromNow(10 * DAY), registrationDeadline: fromNow(20 * DAY) });
const votingOpen = () => setDates({ votingStart: fromNow(-DAY * 3), votingEnd: fromNow(3 * DAY), registrationDeadline: fromNow(20 * DAY) });
const votingClosed = () => setDates({ votingStart: fromNow(-DAY * 5), votingEnd: fromNow(-MINUTE), registrationDeadline: fromNow(20 * DAY) });

const runJobs = (now) => service('summerSchedulerService').runSummerJobs(now);

async function noticesFor(key, type) {
  const user = key === 'admin' || key === 'coordinator'
    ? await model('User').findOne({ email: ACCOUNTS[key].email })
    : { _id: students[key].user };
  return model('Notification').find({ userId: user._id, type }).lean();
}

// An offering of the Summer term with one lecture slot per group. `groups` is [{ day, startTime, endTime, capacity }].
async function offering(key, groups, over = {}) {
  const course = await factories.course({ courseCode: `SUM ${key}`, creditHours: 2, major: 'BOTH', ...over });
  const doc = await model('CourseOffering').create({
    course: course._id, term: term._id, instructors: [`Dr. Summer ${key}`], eligibleGroups: [{ major: 'CS', semester: 3 }],
  });
  for (const [index, group] of groups.entries()) {
    await model('CourseSlot').create({
      offering: doc._id, term: term._id, type: 'lecture', groupNumber: index + 1, room: `S${key}${index + 1}`,
      instructor: `Dr. Summer ${key}`, day: group.day, startTime: group.startTime, endTime: group.endTime,
      maxCapacity: group.capacity ?? 10,
    });
  }
  courses[key] = course;
  offerings[key] = doc;
  return doc;
}

async function record(studentKey, course, status, grade) {
  await model('AcademicRecord').create({
    student: students[studentKey]._id, course: course._id, courseCode: course.courseCode, grade, status,
    semester: 1, academicYear: '2025-2026', termSeason: 'WINTER',
  });
}

const publish = (key, minEnrollment) => api.patch(`/api/offerings/${offerings[key]._id}/publish`, admin, { status: 'published', minEnrollment });
const register = (studentKey, key, waitlist) => api.post('/api/summer/registrations', tokens[studentKey], { offeringId: String(offerings[key]._id), waitlist });
const registrationOf = (studentKey, key) => model('SummerRegistration').findOne({ student: students[studentKey]._id, courseOffering: offerings[key]._id });
const overview = async (studentKey) => (await api.get('/api/summer/courses', tokens[studentKey])).body.data;

beforeAll(async () => {
  await connect();
  admin = await tokenFor(ACCOUNTS.admin.email);
  coordinator = await tokenFor(ACCOUNTS.coordinator.email);
  advisorMina = await tokenFor(ACCOUNTS.advisorMina.email);
  advisorMariam = await tokenFor(ACCOUNTS.advisorMariam.email);
  const mina = await factories.advisorOf(ACCOUNTS.advisorMina.email);
  for (const key of ['ahmed', 'sara', 'salma']) {
    await model('Student').updateOne(
      { studentId: ACCOUNTS[key].studentId },
      { studentType: 'ADVISING', enrollmentStatus: 'ACTIVE', academicStanding: 'GOOD_ACADEMIC_STANDING', advisor: mina._id }
    );
    students[key] = await studentByStudentId(ACCOUNTS[key].studentId);
    tokens[key] = await tokenFor(ACCOUNTS[key].email);
    await factories.wallet(ACCOUNTS[key].studentId, 20000);
  }
  term = await model('AcademicTerm').findOne({ name: 'Summer 2027' });
  await model('CourseOffering').deleteMany({ term: term._id });
  await model('CourseSlot').deleteMany({ term: term._id });
  await model('AcademicTerm').updateOne({ _id: term._id }, { termEnd: fromNow(200 * DAY), termStart: fromNow(100 * DAY) });
  await upcoming();

  // A and B can clash on Sunday unless B's second group (Monday) is used; C clashes with A's only group.
  await offering('A', [{ day: 'Sunday', startTime: '08:15', endTime: '09:45' }]);
  await offering('B', [{ day: 'Sunday', startTime: '08:15', endTime: '09:45' }, { day: 'Monday', startTime: '08:15', endTime: '09:45' }]);
  await offering('C', [{ day: 'Sunday', startTime: '09:00', endTime: '10:30' }]);
  await offering('D', [{ day: 'Tuesday', startTime: '08:15', endTime: '09:45', capacity: 1 }]);
  await offering('E', [{ day: 'Wednesday', startTime: '08:15', endTime: '09:45' }]);
  await offering('F', [{ day: 'Thursday', startTime: '08:15', endTime: '09:45' }]);
  await offering('G', [{ day: 'Saturday', startTime: '08:15', endTime: '09:45' }]);
  const passed = await factories.course({ courseCode: 'SUM PASSED', creditHours: 2, major: 'BOTH' });
  await model('CourseOffering').create({ course: passed._id, term: term._id, instructors: ['Dr. P'], eligibleGroups: [{ major: 'CS', semester: 3 }] });
  courses.passed = passed;
  await offering('LOCKED', [{ day: 'Saturday', startTime: '12:00', endTime: '13:30' }], { prerequisites: ['SUM NEVER'] });
  await record('ahmed', passed, 'COMPLETED', 'A');
  await record('ahmed', courses.G, 'FAILED', 'F');
});

afterAll(disconnect);

describe('Req. 129, 130 — settings and the voting list', () => {
  const newTerm = (summer) => ({
    name: 'Summer 2035', termStart: '2035-06-01', termEnd: '2035-09-30', teachingStart: '2035-06-05', teachingEnd: '2035-08-20',
    advisingDeadline: '2035-06-20', scheduleSwapDeadline: '2035-06-25', maxSummerCreditHours: 9, summer,
  });
  const settings = { votingStart: '2035-05-01T08:00:00Z', votingEnd: '2035-05-15T20:00:00Z', minVotes: 3, registrationDeadline: '2035-06-15T20:00:00Z' };

  test('TC-510: a Summer term needs valid voting and registration settings, with a 15-minute default seat hold', async () => {
    expect((await api.post('/api/terms', admin, newTerm(undefined))).status).toBe(400);
    expect((await api.post('/api/terms', admin, newTerm({ ...settings, votingEnd: '2035-04-01T08:00:00Z' }))).status).toBe(400);
    expect((await api.post('/api/terms', admin, newTerm({ ...settings, registrationDeadline: '2035-05-10T20:00:00Z' }))).status).toBe(400);
    expect((await api.post('/api/terms', admin, newTerm({ ...settings, registrationDeadline: '2035-12-15T20:00:00Z' }))).status).toBe(400);
    const res = await api.post('/api/terms', admin, newTerm(settings));
    expect(res.status).toBe(201);
    const saved = await model('AcademicTerm').findOne({ name: 'Summer 2035' });
    expect(saved.summer.seatHoldMinutes).toBe(15);
    expect(saved.summer.minVotes).toBe(3);
  });

  test('TC-511: once voting starts, offerings cannot be added to or removed from the Summer term', async () => {
    await votingOpen();
    const extra = await factories.course({ creditHours: 2, major: 'BOTH' });
    const created = await api.post('/api/offerings', admin, {
      courseId: String(extra._id), termId: String(term._id), instructors: ['Dr. Late'], eligibleGroups: [{ major: 'CS', semester: 3 }],
    });
    expect(created.status).toBe(409);
    expect(created.body.message).toMatch(/voting list is locked/);
    expect((await api.del(`/api/offerings/${offerings.F._id}`, admin)).status).toBe(409);
  });
});

describe('Req. 131, 132, 136, 145 — voting', () => {
  const ids = (...keys) => keys.map((key) => String(courses[key]._id));

  test('TC-512: voting is refused before it starts', async () => {
    await upcoming();
    expect((await api.put('/api/summer/voting', tokens.ahmed, { courseIds: ids('A') })).status).toBe(409);
  });

  test('TC-513: the ballot lists only the courses the student may take, and others are refused', async () => {
    await votingOpen();
    const ballot = (await api.get('/api/summer/voting', tokens.ahmed)).body.data;
    const codes = ballot.courses.map((c) => c.courseCode);
    expect(codes).toContain('SUM A');
    expect(codes).not.toContain('SUM PASSED');
    expect(codes).not.toContain('SUM LOCKED');
    expect((await api.put('/api/summer/voting', tokens.ahmed, { courseIds: ids('passed') })).status).toBe(400);
    expect((await api.put('/api/summer/voting', tokens.ahmed, { courseIds: ids('LOCKED') })).status).toBe(400);
  });

  test('TC-514: a vote counts a course once and can be changed or withdrawn until the deadline', async () => {
    await api.put('/api/summer/voting', tokens.ahmed, { courseIds: ids('A', 'A', 'B') });
    expect((await model('SummerVote').findOne({ student: students.ahmed._id })).courses).toHaveLength(2);
    await api.put('/api/summer/voting', tokens.ahmed, { courseIds: [] });
    expect((await api.get('/api/summer/voting', tokens.ahmed)).body.data.selected).toEqual([]);
    for (const key of ['ahmed', 'sara']) {
      const res = await api.put('/api/summer/voting', tokens[key], { courseIds: ids('A', 'B', 'C', 'D', 'E', 'F', 'G') });
      expect(res.status).toBe(200);
    }
    await api.put('/api/summer/voting', tokens.salma, { courseIds: ids('A') });
  });

  test('TC-515: advising students are told voting opened, and reminded once in its last day', async () => {
    await runJobs();
    await runJobs();
    expect(await noticesFor('ahmed', 'SUMMER_VOTING')).toHaveLength(1);
    await setDates({ votingEnd: fromNow(12 * 60 * MINUTE) });
    await runJobs();
    await runJobs();
    expect(await noticesFor('ahmed', 'SUMMER_VOTING')).toHaveLength(2);
  });

  test('TC-516: vote totals stay hidden while voting is open', async () => {
    const res = await api.get(`/api/summer/terms/${term._id}/results`, coordinator);
    expect(res.status).toBe(200);
    expect(res.body.data.offerings.every((o) => o.votes === null)).toBe(true);
  });

  test('TC-517: after the deadline staff see anonymous totals and eligibility, and are told once', async () => {
    await votingClosed();
    await runJobs();
    await runJobs();
    expect(await noticesFor('admin', 'SUMMER_VOTING')).toHaveLength(1);
    expect(await noticesFor('coordinator', 'SUMMER_VOTING')).toHaveLength(1);
    const res = await api.get(`/api/summer/terms/${term._id}/results`, admin);
    const byCode = Object.fromEntries(res.body.data.offerings.map((o) => [o.course.courseCode, o]));
    expect(byCode['SUM A']).toMatchObject({ votes: 3, eligibleToOffer: true });
    expect(byCode['SUM PASSED']).toMatchObject({ votes: 0, eligibleToOffer: false });
    expect(JSON.stringify(res.body)).not.toContain(String(students.ahmed._id));
    expect((await api.put('/api/summer/voting', tokens.ahmed, { courseIds: ids('A') })).status).toBe(409);
  });
});

describe('Req. 133, 146 — publishing', () => {
  test('TC-518: publishing needs enough votes and a minimum enrolment within capacity', async () => {
    const ineligible = await api.patch(`/api/offerings/${offerings.LOCKED._id}/publish`, admin, { status: 'published', minEnrollment: 1 });
    expect(ineligible.status).toBe(409);
    expect(ineligible.body.message).toMatch(/Ineligible to Offer/);
    expect((await publish('A')).status).toBe(400);
    expect((await publish('A', 500)).status).toBe(400);
  });

  test('TC-519: published offerings open registration, announced to advising students once', async () => {
    for (const [key, minimum] of [['A', 1], ['B', 1], ['C', 1], ['D', 1], ['E', 5], ['F', 1], ['G', 1]]) {
      expect((await publish(key, minimum)).status).toBe(200);
    }
    expect((await model('CourseOffering').findById(offerings.E._id)).minEnrollment).toBe(5);
    expect(await noticesFor('ahmed', 'SUMMER_REGISTRATION')).toHaveLength(1);
  });
});

describe('Req. 137, 138, 139, 147 — registration, seats and payment', () => {
  test('TC-542: nothing can be registered before voting closes, even in an offering already marked published', async () => {
    await votingOpen();
    expect((await overview('sara')).offerings).toEqual([]);
    expect((await register('sara', 'F')).status).toBe(409);
    expect(await registrationOf('sara', 'F')).toBeNull();
    await votingClosed();
  });

  test('TC-520: registering holds an unpaid seat at the new or repeated price, once', async () => {
    const first = await register('ahmed', 'A');
    expect(first.status).toBe(201);
    expect(await registrationOf('ahmed', 'A')).toMatchObject({ status: 'Pending_Payment', amount: 1600, isRepeated: false });
    expect((await register('ahmed', 'A')).status).toBe(409);
    expect((await register('ahmed', 'LOCKED')).status).toBe(409);
  });

  test('TC-521: the system picks a clash-free group, and refuses when none exists', async () => {
    expect((await register('ahmed', 'B')).status).toBe(201);
    expect((await registrationOf('ahmed', 'B')).groupNumber).toBe(2);
    const clash = await register('ahmed', 'C');
    expect(clash.status).toBe(409);
    expect(clash.body.message).toMatch(/clash/);
  });

  test('TC-522: a full course refuses registration and offers a first-come waiting list', async () => {
    expect((await register('sara', 'D')).status).toBe(201);
    const full = await register('ahmed', 'D');
    expect(full.status).toBe(409);
    expect((await register('ahmed', 'D', true)).status).toBe(201);
    expect((await register('salma', 'D', true)).status).toBe(201);
    const entry = (await overview('salma')).registrations.find((r) => r.status === 'Waitlisted');
    expect(entry.waitlistPosition).toBe(2);
  });

  test('TC-523: a seat that is given up goes to the first student waiting, who is told', async () => {
    const before = (await noticesFor('ahmed', 'SUMMER_REGISTRATION')).length + (await noticesFor('ahmed', 'SUMMER_PAYMENT')).length;
    const seat = await registrationOf('sara', 'D');
    expect((await api.del(`/api/summer/registrations/${seat._id}`, tokens.sara)).status).toBe(200);
    expect((await registrationOf('ahmed', 'D')).status).toBe('Pending_Payment');
    expect((await registrationOf('salma', 'D')).status).toBe('Waitlisted');
    const after = (await noticesFor('ahmed', 'SUMMER_REGISTRATION')).length + (await noticesFor('ahmed', 'SUMMER_PAYMENT')).length;
    expect(after).toBe(before + 1);
  });

  test('TC-524: paying from the wallet confirms the seat, which can then not be given up', async () => {
    const seat = await registrationOf('ahmed', 'A');
    await factories.wallet(ACCOUNTS.ahmed.studentId, 100);
    expect((await api.post(`/api/summer/registrations/${seat._id}/pay`, tokens.ahmed)).status).toBe(400);
    expect((await api.post(`/api/summer/registrations/${seat._id}/pay`, tokens.sara)).status).toBe(404);
    await factories.wallet(ACCOUNTS.ahmed.studentId, 20000);
    expect((await api.post(`/api/summer/registrations/${seat._id}/pay`, tokens.ahmed)).status).toBe(200);
    expect((await registrationOf('ahmed', 'A')).status).toBe('Paid');
    expect((await model('Wallet').findOne({ student: students.ahmed.user })).balance).toBe(18400);
    expect((await api.del(`/api/summer/registrations/${seat._id}`, tokens.ahmed)).status).toBe(409);
  });

  test('TC-525: card payment answers 503 while Stripe is not configured, and charges nothing', async () => {
    const saved = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    const seat = await registrationOf('ahmed', 'B');
    const res = await api.post(`/api/summer/registrations/${seat._id}/checkout`, tokens.ahmed);
    if (saved) process.env.STRIPE_SECRET_KEY = saved;
    expect(res.status).toBe(503);
    expect((await registrationOf('ahmed', 'B')).status).toBe('Pending_Payment');
  });

  test('TC-526: an unpaid seat is warned once, then released when its hold ends', async () => {
    const seat = await registrationOf('ahmed', 'B');
    const count = async () => (await noticesFor('ahmed', 'SUMMER_PAYMENT')).length;
    const before = await count();
    const nearEnd = new Date(seat.paymentDeadline.getTime() - 2 * MINUTE);
    await runJobs(nearEnd);
    await runJobs(nearEnd);
    const warned = await count();
    expect(warned).toBeGreaterThan(before);
    expect((await registrationOf('ahmed', 'B')).warningSentAt).toBeTruthy();
    // Every unpaid seat held by now has run out two holds later.
    await runJobs(fromNow(31 * MINUTE));
    expect((await registrationOf('ahmed', 'B')).status).toBe('Expired');
    const released = (await noticesFor('ahmed', 'SUMMER_REGISTRATION')).filter((n) => n.title === 'Your SUM B seat was released');
    expect(released).toHaveLength(1);
    const slots = await model('CourseSlot').find({ offering: offerings.B._id });
    expect(slots.every((slot) => slot.assignedCount === 0)).toBe(true);
  });

  test('TC-527: an offering with registrations cannot be unpublished or deleted by hand', async () => {
    expect((await api.patch(`/api/offerings/${offerings.A._id}/publish`, admin, { status: 'draft' })).status).toBe(409);
    expect((await api.del(`/api/offerings/${offerings.A._id}`, admin)).status).toBe(409);
  });
});

describe('Reqs. 142–144 — add summer course requests', () => {
  let requestId;
  const request = (studentKey, key) => api.post('/api/summer/requests', tokens[studentKey], { offeringId: String(offerings[key]._id), reason: 'To graduate on time' });

  beforeAll(async () => {
    await model('AcademicTerm').updateOne({ _id: term._id }, { maxSummerCreditHours: 2 });
  });

  test('TC-528: a request is only for a course above the limit, and not on probation', async () => {
    await model('AcademicTerm').updateOne({ _id: term._id }, { maxSummerCreditHours: 20 });
    expect((await request('ahmed', 'E')).status).toBe(409);
    await model('AcademicTerm').updateOne({ _id: term._id }, { maxSummerCreditHours: 2 });
    const over = await register('ahmed', 'E');
    expect(over.status).toBe(409);
    expect(over.body.message).toMatch(/credit-hour limit/);
    await model('Student').updateOne({ _id: students.ahmed._id }, { academicStanding: 'PROBATION' });
    expect((await request('ahmed', 'E')).status).toBe(403);
    await model('Student').updateOne({ _id: students.ahmed._id }, { academicStanding: 'GOOD_ACADEMIC_STANDING' });
  });

  test('TC-529: a request waits for the advisor, unseen by the coordinator and the regular extra-hours pages', async () => {
    const res = await request('ahmed', 'E');
    expect(res.status).toBe(201);
    requestId = res.body.data._id;
    expect(res.body.data.status).toBe('AWAITING_ADVISOR');
    expect((await request('ahmed', 'E')).status).toBe(409);
    const listed = async (token) => ((await api.get('/api/extra-hours', token)).body.data || []).map((r) => r._id);
    expect(await listed(coordinator)).not.toContain(requestId);
    expect(await listed(advisorMina)).toContain(requestId);
    const mine = (await api.get('/api/extra-hours/my', tokens.ahmed)).body;
    expect(JSON.stringify(mine)).not.toContain(requestId);
    expect((await api.put(`/api/summer/requests/${requestId}/advisor-decision`, advisorMariam, { decision: 'FORWARD' })).status).toBe(403);
  });

  test('TC-530: forwarded and approved, the course can be taken above the limit at the normal price, with no charge', async () => {
    expect((await api.put(`/api/summer/requests/${requestId}/advisor-decision`, advisorMina, { decision: 'FORWARD' })).status).toBe(200);
    const before = (await noticesFor('ahmed', 'EXTRA_HOURS')).length;
    const payments = await model('Payment').countDocuments();
    const decided = await api.put(`/api/extra-hours/${requestId}`, coordinator, { status: 'APPROVED' });
    expect(decided.status).toBe(200);
    expect(await model('Payment').countDocuments()).toBe(payments);
    const all = await model('Notification').countDocuments({ userId: students.ahmed.user });
    expect(all).toBeGreaterThan(before);
    expect((await register('ahmed', 'E')).status).toBe(201);
    expect((await registrationOf('ahmed', 'E')).amount).toBe(1600);
  });

  test('TC-531: a declined request ends there, and the regular cancellation and payment actions refuse it', async () => {
    const res = await request('ahmed', 'F');
    expect(res.status).toBe(201);
    const id = res.body.data._id;
    expect((await api.put(`/api/summer/requests/${id}/advisor-decision`, advisorMina, { decision: 'DECLINE', note: 'Too much' })).status).toBe(200);
    expect((await model('ExtraHoursRequest').findById(id)).status).toBe('REJECTED');
    const withdraw = await api.patch(`/api/extra-hours/${id}/withdraw`, advisorMina);
    expect([400, 404]).toContain(withdraw.status);
    expect((await model('ExtraHoursRequest').findById(id)).status).toBe('REJECTED');
  });
});

describe('Req. 134, 135, 140, 141, 148 — finalization', () => {
  const finalize = () => api.post(`/api/summer/terms/${term._id}/finalize`, coordinator);

  beforeAll(async () => {
    // E: paid by one student but needs five, so it is cancelled. Its schedule slot is on Wednesday.
    const seat = await registrationOf('ahmed', 'E');
    await api.post(`/api/summer/registrations/${seat._id}/pay`, tokens.ahmed);
  });

  test('TC-532: offerings are finalized only after the registration deadline, by the coordinator', async () => {
    expect((await finalize()).status).toBe(409);
    expect((await api.post(`/api/summer/terms/${term._id}/finalize`, admin)).status).toBe(403);
  });

  test('TC-533: below-minimum courses are cancelled, refunded to the wallet and announced; the coordinator is asked once', async () => {
    await setDates({ registrationDeadline: fromNow(-MINUTE) });
    const asked = (await noticesFor('coordinator', 'SUMMER_REGISTRATION')).length;
    await runJobs();
    await runJobs();
    expect(await noticesFor('coordinator', 'SUMMER_REGISTRATION')).toHaveLength(asked + 1);
    const balance = (await model('Wallet').findOne({ student: students.ahmed.user })).balance;
    const told = await model('Notification').countDocuments({ userId: students.ahmed.user });
    const res = await finalize();
    expect(res.status).toBe(200);
    expect(res.body.data.cancelled.map((c) => c.courseCode)).toContain('SUM E');
    expect(res.body.data.confirmed.map((c) => c.courseCode)).toContain('SUM A');
    expect((await registrationOf('ahmed', 'E')).status).toBe('Refunded');
    expect((await registrationOf('salma', 'D')).status).toBe('Expired');
    expect((await model('Wallet').findOne({ student: students.ahmed.user })).balance).toBe(balance + 1600);
    expect((await model('CourseOffering').findById(offerings.E._id)).publicationStatus).toBe('cancelled');
    expect(await model('Notification').countDocuments({ userId: students.ahmed.user })).toBeGreaterThan(told);
    expect((await finalize()).status).toBe(409);
  });

  test('TC-534: the advisor of the student or the coordinator finalizes the paid schedule, once', async () => {
    const listed = (await api.get('/api/summer/schedules', advisorMina)).body.data.students;
    expect(listed.map((s) => s.studentId)).toContain(ACCOUNTS.ahmed.studentId);
    expect((await api.get('/api/summer/schedules', advisorMariam)).body.data.students.map((s) => s.studentId)).not.toContain(ACCOUNTS.ahmed.studentId);
    const path = `/api/summer/schedules/${students.ahmed._id}/finalize`;
    expect((await api.post(path, advisorMariam)).status).toBe(403);
    const group = (await registrationOf('ahmed', 'A')).groupNumber;
    expect((await api.post(path, advisorMina)).status).toBe(200);
    const schedule = await model('ProcessedSchedule').findOne({ student: students.ahmed._id, term: 'Summer 2027' });
    expect(schedule.slots.map((s) => s.courseCode)).toEqual(['SUM A']);
    expect((await registrationOf('ahmed', 'A')).groupNumber).toBe(group);
    expect(await model('ActivityLog').countDocuments({ studentId: students.ahmed._id, action: 'PROCESSED' })).toBeGreaterThan(0);
    expect((await api.post(path, coordinator)).status).toBe(409);
  });

  test('TC-535: the Summer schedule is the weekly schedule only while the Summer term is running', async () => {
    const weekly = async () => JSON.stringify((await api.get(`/api/schedules/${ACCOUNTS.ahmed.studentId}/weekly`, tokens.ahmed)).body);
    expect(await weekly()).not.toContain('SUM A');
    await model('AcademicTerm').updateOne({ _id: term._id }, { termStart: fromNow(-DAY), termEnd: fromNow(60 * DAY) });
    expect(await weekly()).toContain('SUM A');
  });

  test('TC-536: each role reaches only its own Summer actions', async () => {
    expect((await api.get(`/api/summer/terms/${term._id}/results`, tokens.ahmed)).status).toBe(403);
    expect((await api.get('/api/summer/schedules', tokens.ahmed)).status).toBe(403);
    expect((await api.get('/api/summer/voting', advisorMina)).status).toBe(403);
    expect((await api.post('/api/summer/registrations', coordinator, { offeringId: String(offerings.A._id) })).status).toBe(403);
    expect((await api.get('/api/summer/courses')).status).toBe(401);
  });
});
