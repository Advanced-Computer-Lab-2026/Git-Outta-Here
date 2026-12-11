// Requirements 158-165: advisor ratings, problem reports, Coordinator meetings, the ratings dashboard,
// advisor measures, automatic flags and the advisor history with the improvement check
const { model, api, connect, disconnect, tokenFor } = require('../../helpers');
const { slotFor } = require('../../helpers/meetings');
const service = require('../../../server/services/advisorFeedbackService');

const DAY = 24 * 60 * 60 * 1000;
const COORDINATOR = 'minerva.mcgonagall@guc.edu.eg';

let coordinator; let omar; let adham; let youssef; let nourhan; let ali;
let term;

const scores = (n) => ({ responsiveness: n, helpfulness: n, clarity: n, attitude: n });

beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(COORDINATOR);
  omar = await tokenFor('omar.samy@student.guc.edu.eg'); // advising, advisor Youssef El-Sherbiny
  adham = await tokenFor('adham.ehab@student.guc.edu.eg'); // advising, advisor Youssef El-Sherbiny
  youssef = await tokenFor('youssef.elsherbiny@guc.edu.eg');
  nourhan = await tokenFor('nourhan.ahmed@guc.edu.eg');
  ali = await tokenFor('ali.youssef@student.guc.edu.eg'); // normal student
  term = await model('AcademicTerm').findOne({ status: 'ACTIVE' }).sort({ termStart: -1 });
});
afterAll(disconnect);

async function advisorIdOf(email) {
  const user = await model('User').findOne({ email });
  return (await model('Advisor').findOne({ user: user._id }))._id;
}

describe('Req 158 — rate my assigned advisor once per term', () => {
  test('an advising student sees their advisor and that the rating is open', async () => {
    const res = await api.get('/api/advisor-feedback/mine', omar);
    expect(res.status).toBe(200);
    expect(res.body.data.advisor.name).toMatch(/Youssef/);
    expect(res.body.data.rating.open).toBe(true);
    expect(res.body.data.rating.submittedAt).toBeNull();
  });

  test('scores must be whole numbers from 1 to 5', async () => {
    const res = await api.post('/api/advisor-feedback/ratings', omar, { ...scores(4), clarity: 6 });
    expect(res.status).toBe(400);
  });

  test('a rating is saved once and cannot be changed', async () => {
    const first = await api.post('/api/advisor-feedback/ratings', omar, { ...scores(4), comment: 'Replies quickly' });
    expect(first.status).toBe(201);
    const again = await api.post('/api/advisor-feedback/ratings', omar, scores(1));
    expect(again.status).toBe(409);
    const mine = await api.get('/api/advisor-feedback/mine', omar);
    expect(mine.body.data.rating.submittedAt).not.toBeNull();
  });

  test('ratings close at the advising deadline', async () => {
    const original = term.advisingDeadline;
    await model('AcademicTerm').updateOne({ _id: term._id }, { advisingDeadline: new Date(Date.now() - DAY) });
    try {
      const res = await api.post('/api/advisor-feedback/ratings', adham, scores(3));
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/advising deadline/);
    } finally {
      await model('AcademicTerm').updateOne({ _id: term._id }, { advisingDeadline: original });
    }
  });

  test('a normal student cannot rate an advisor', async () => {
    const res = await api.post('/api/advisor-feedback/ratings', ali, scores(5));
    expect(res.status).toBe(403);
  });
});

describe('Req 159 / 160 — problem reports and the Coordinator review', () => {
  let problemId;

  test('a problem report needs a category and a description', async () => {
    const noCategory = await api.post('/api/advisor-feedback/reports', adham, { description: 'No reply' });
    expect(noCategory.status).toBe(400);
    const noText = await api.post('/api/advisor-feedback/reports', adham, { category: 'UNRESPONSIVE', description: ' ' });
    expect(noText.status).toBe(400);
    const res = await api.post('/api/advisor-feedback/reports', adham, { category: 'UNRESPONSIVE', description: 'No reply for a week' });
    expect(res.status).toBe(201);
    problemId = res.body.data.id;
  });

  test('there is no positive feedback: the old feedback route is gone', async () => {
    const res = await api.post('/api/advisor-feedback/feedback', omar, { kind: 'POSITIVE', description: 'Very helpful' });
    expect(res.status).toBe(404);
    expect(await model('AdvisorFeedback').countDocuments({ kind: 'POSITIVE' })).toBe(0);
  });

  test('the student sees their own reports without the review status', async () => {
    const res = await api.get('/api/advisor-feedback/mine', adham);
    const item = res.body.data.reports.find((f) => f.id === problemId);
    expect(item.description).toBe('No reply for a week');
    expect(item).not.toHaveProperty('reviewed');
  });

  test('only the Coordinator sees who submitted it and can mark it reviewed; reports cannot be flagged', async () => {
    expect((await api.get('/api/advisor-feedback/reports', youssef)).status).toBe(403);
    const list = await api.get('/api/advisor-feedback/reports', coordinator);
    const item = list.body.data.find((f) => f.id === problemId);
    expect(item.student.name).toMatch(/Adham/);
    expect(item.reviewed).toBe(false);
    expect(item).not.toHaveProperty('flagged');

    const reviewed = await api.patch(`/api/advisor-feedback/reports/${problemId}/reviewed`, coordinator, { reviewed: true });
    expect(reviewed.body.data.reviewed).toBe(true);
    const flagged = await api.patch(`/api/advisor-feedback/reports/${problemId}/flagged`, coordinator, { flagged: true });
    expect(flagged.status).toBe(404);
  });
});

describe('Req 160 / 161 — Coordinator meetings: the person picks one of the Coordinator\'s office hour times', () => {
  let feedbackId; let advisorMeetingId; let studentMeetingId; let advisorSlot; let studentSlot;

  beforeAll(async () => {
    const res = await api.post('/api/advisor-feedback/reports', adham, { category: 'OTHER', description: 'Wrong course advice' });
    feedbackId = res.body.data.id;
    advisorSlot = await slotFor(COORDINATOR, { startsIn: 37 * DAY + 3 * 3600000 });
    studentSlot = await slotFor(COORDINATOR, { startsIn: 38 * DAY + 5 * 3600000, modes: ['in_person', 'online'] });
  });

  test('the Coordinator asks for a meeting without a time; each person gets their own', async () => {
    // the Coordinator must write the reason
    expect((await api.post('/api/advisor-feedback/meetings', coordinator, { feedbackId, participantRole: 'ADVISOR', notes: '  ' })).status).toBe(400);
    const withAdvisor = await api.post('/api/advisor-feedback/meetings', coordinator, { feedbackId, participantRole: 'ADVISOR', notes: 'About a report' });
    expect(withAdvisor.status).toBe(201);
    expect(withAdvisor.body.data.status).toBe('AWAITING_TIME');
    expect(withAdvisor.body.data.scheduledAt).toBeNull();
    expect(withAdvisor.body.data.openTimes).toBeGreaterThan(0);
    advisorMeetingId = String(withAdvisor.body.data._id);
    const withStudent = await api.post('/api/advisor-feedback/meetings', coordinator, { feedbackId, participantRole: 'STUDENT', notes: 'About your report' });
    expect(withStudent.status).toBe(201);
    studentMeetingId = String(withStudent.body.data._id);
    expect(withAdvisor.body.data.participantUser).not.toBe(withStudent.body.data.participantUser);
    // a second open request with the same person about the same report is refused
    expect((await api.post('/api/advisor-feedback/meetings', coordinator, { feedbackId, participantRole: 'ADVISOR', notes: 'Again' })).status).toBe(409);
  });

  test('each person is notified and sees only their own meeting', async () => {
    const advisorUser = await model('User').findOne({ email: 'youssef.elsherbiny@guc.edu.eg' });
    const note = await model('Notification').findOne({ userId: advisorUser._id, type: 'COORDINATOR_MEETING' });
    expect(note).not.toBeNull();
    const mine = await api.get('/api/advisor-feedback/meetings/mine', youssef);
    expect(mine.body.data.map((m) => m.id)).toEqual(expect.arrayContaining([advisorMeetingId]));
    expect(mine.body.data.map((m) => m.id)).not.toContain(studentMeetingId);
    // another advisor cannot see its times or book it
    expect((await api.get(`/api/advisor-feedback/meetings/${advisorMeetingId}/times`, nourhan)).status).toBe(404);
    expect((await api.post(`/api/advisor-feedback/meetings/${advisorMeetingId}/time`, nourhan, { slotId: String(advisorSlot._id), mode: 'in_person' })).status).toBe(404);
  });

  test('the person sees the Coordinator\'s open times and books one', async () => {
    const times = await api.get(`/api/advisor-feedback/meetings/${advisorMeetingId}/times`, youssef);
    expect(times.status).toBe(200);
    expect(times.body.data.slots.map((s) => s.id)).toContain(String(advisorSlot._id));
    const booked = await api.post(`/api/advisor-feedback/meetings/${advisorMeetingId}/time`, youssef, { slotId: String(advisorSlot._id), mode: 'in_person' });
    expect(booked.status).toBe(200);
    expect(booked.body.data.status).toBe('SCHEDULED');
    expect(new Date(booked.body.data.scheduledAt).getTime()).toBe(advisorSlot.startsAt.getTime());
    expect(booked.body.data.mode).toBe('IN_PERSON');
    // it is a real office hour meeting with the Coordinator, and the time is taken
    const office = await model('Meeting').findById(booked.body.data.officeMeetingId);
    expect(office.hostRole).toBe('COORDINATOR');
    // the reason the Coordinator wrote is the office hour meeting's reason
    expect(office.reason).toBe('About a report');
    expect(office.guestRole).toBe('ADVISOR');
    expect((await model('OfficeHourSlot').findById(advisorSlot._id)).status).toBe('Booked');
    // a time cannot be picked twice
    expect((await api.post(`/api/advisor-feedback/meetings/${advisorMeetingId}/time`, youssef, { slotId: String(studentSlot._id), mode: 'in_person' })).status).toBe(409);
  });

  test('a student can book the Coordinator only through the request, not from Office Hours', async () => {
    const available = await api.get('/api/meetings/slots/available', adham);
    expect((available.body.data?.slots || []).map((s) => s.id)).not.toContain(String(studentSlot._id));
    const direct = await api.post('/api/meetings', adham, { slotId: String(studentSlot._id), mode: 'in_person', reason: 'Hello' });
    expect(direct.status).toBe(404);
    const booked = await api.post(`/api/advisor-feedback/meetings/${studentMeetingId}/time`, adham, { slotId: String(studentSlot._id), mode: 'in_person' });
    expect(booked.status).toBe(200);
    expect(booked.body.data.status).toBe('SCHEDULED');
    const office = await model('Meeting').findById(booked.body.data.officeMeetingId);
    expect(office.guestRole).toBe('STUDENT');
    // the Coordinator is the host of that student meeting in Office Hours
    const asHost = await api.get(`/api/meetings/${office._id}`, coordinator);
    expect(asHost.body.data.permissions.isHost).toBe(true);
  });

  test('cancelling the office hour meeting sends the request back to waiting for a time', async () => {
    const mine = await api.get('/api/advisor-feedback/meetings/mine', youssef);
    const officeId = mine.body.data.find((m) => m.id === advisorMeetingId).officeMeetingId;
    const cancelled = await api.post(`/api/meetings/${officeId}/cancel`, youssef, { reason: 'Clash' });
    expect(cancelled.status).toBeLessThan(300);
    const after = await api.get('/api/advisor-feedback/meetings/mine', youssef);
    const row = after.body.data.find((m) => m.id === advisorMeetingId);
    expect(row.status).toBe('AWAITING_TIME');
    expect(row.scheduledAt).toBeNull();
    // The person is told to choose a new time
    const notice = await model('Notification').findOne({ type: 'COORDINATOR_MEETING', 'metadata.event': 'TIME_NEEDED', 'relatedEntity.id': row.id });
    expect(notice).not.toBeNull();
  });

  test('an outcome is recorded only after the meeting time, and the person sees it', async () => {
    const early = await api.patch(`/api/advisor-feedback/meetings/${studentMeetingId}/outcome`, coordinator, { outcome: 'Done' });
    expect(early.status).toBe(400);
    const row = await model('CoordinatorMeeting').findById(studentMeetingId);
    await model('Meeting').updateOne({ _id: row.officeMeeting }, { startsAt: new Date(Date.now() - DAY), endsAt: new Date(Date.now() - DAY + 1800000) });
    const done = await api.patch(`/api/advisor-feedback/meetings/${studentMeetingId}/outcome`, coordinator, { outcome: 'Advice corrected' });
    expect(done.body.data.status).toBe('COMPLETED');
    const mine = await api.get('/api/advisor-feedback/meetings/mine', adham);
    expect(mine.body.data.find((m) => m.id === studentMeetingId).outcome).toBe('Advice corrected');

    // The Coordinator can edit a saved outcome later (from the meeting's details); it stays completed
    const edited = await api.patch(`/api/advisor-feedback/meetings/${studentMeetingId}/outcome`, coordinator, { outcome: 'Advice corrected and confirmed' });
    expect(edited.status).toBe(200);
    expect(edited.body.data.status).toBe('COMPLETED');
    expect(edited.body.data.outcome).toBe('Advice corrected and confirmed');
  });
});

describe('Req 162 — ratings averages and the all-advisor average', () => {
  test('averages follow the requirement formulas and need 3 ratings', () => {
    const avg = service.ratingAverages([
      { responsiveness: 2, helpfulness: 3, clarity: 3, attitude: 2 },
      { responsiveness: 1, helpfulness: 2, clarity: 3, attitude: 2 },
      { responsiveness: 3, helpfulness: 3, clarity: 2, attitude: 3 },
    ]);
    expect(avg.criteria).toEqual({ responsiveness: 2, helpfulness: 2.7, clarity: 2.7, attitude: 2.3 });
    expect(avg.overall).toBe(2.4);
    expect(avg.enough).toBe(true);
    expect(service.ratingAverages([scores(5), scores(5)]).enough).toBe(false);
  });

  test('the dashboard shows the Coordinator each advisor, the all-advisor average and anonymous comments', async () => {
    expect((await api.get('/api/advisor-feedback/dashboard', youssef)).status).toBe(403);
    const res = await api.get('/api/advisor-feedback/dashboard', coordinator);
    expect(res.status).toBe(200);
    // Youssef has 2 seeded Winter 2026 ratings, so Omar's from the test above makes 3: just enough for averages.
    const row = res.body.data.advisors.find((a) => /Youssef/.test(a.name));
    expect(row.ratings.count).toBe(3);
    expect(row.ratings.enough).toBe(true);
    expect(res.body.data.allAdvisor).toHaveProperty('overall');
    const comment = res.body.data.comments.find((c) => c.comment === 'Replies quickly');
    expect(comment).toBeDefined();
    expect(JSON.stringify(comment)).not.toMatch(/student|Omar/i);
  });
});

describe('Req 163 / 164 — measures and automatic flags', () => {
  test('days to send a schedule are counted from the later of the assignment and the term start', async () => {
    const advisorId = await advisorIdOf('youssef.elsherbiny@guc.edu.eg');
    const student = await model('Student').findOne({ advisor: advisorId, studentType: 'ADVISING' });
    // Clear the seeded sent dates of this advisor's students, so only the one set below is counted.
    const theirs = (await model('Student').find({ advisor: advisorId }).select('_id').lean()).map((s) => s._id);
    await model('DraftSchedule').updateMany({ student: { $in: theirs }, term: term.name }, { $set: { sentForReviewAt: null } });
    const assigned = new Date(new Date(term.termStart).getTime() + 2 * DAY);
    await model('Student').updateOne({ _id: student._id }, { currentAdvisorAssignedAt: assigned });
    await model('DraftSchedule').updateOne(
      { student: student._id, term: term.name },
      { $set: { sentForReviewAt: new Date(assigned.getTime() + 6 * DAY) }, $setOnInsert: { courses: [], slots: [] } },
      { upsert: true }
    );
    const overview = await service.termOverview(term.toObject());
    const row = overview.advisors.find((a) => a.advisorId === String(advisorId));
    expect(row.measures.avgDaysToReview).toBe(6);
    expect(row.measures.assignedStudents).toBeGreaterThan(0);
  });

  test('flags follow the rules and rating rules need 3 ratings', () => {
    const base = { ratings: { enough: true, overall: 2.8, criteria: { responsiveness: 2.4, helpfulness: 3, clarity: 3, attitude: 3 } }, measures: { avgDaysToReview: 6 }, problemReports: 2 };
    const all = { avgDaysToReview: 4, slotChangesPerStudent: 0.4, reopenedPerStudent: 0.2 };
    const codes = service.flagsFor(base, all).map((f) => f.code);
    expect(codes).toEqual(['LOW_OVERALL', 'LOW_RESPONSIVENESS', 'SLOW_SCHEDULES', 'MANY_REPORTS']);
    const fewRatings = service.flagsFor({ ...base, ratings: { ...base.ratings, enough: false }, problemReports: 0, measures: { avgDaysToReview: 5 } }, all);
    expect(fewRatings).toEqual([]);
  });

  test('slot changes and reopened schedules per student flag at 1.5 times the all-advisor average', () => {
    const row = { ratings: { enough: false }, problemReports: 0, measures: { avgDaysToReview: 4, slotChangesPerStudent: 0.6, reopenedPerStudent: 0.3 } };
    const all = { avgDaysToReview: 4, slotChangesPerStudent: 0.4, reopenedPerStudent: 0.2 };
    expect(service.flagsFor(row, all).map((f) => f.code)).toEqual(['MANY_SLOT_CHANGES', 'MANY_REOPENED']);
    // Just under 1.5 times, or no average to compare with: no flag
    const under = { ...row, measures: { avgDaysToReview: 4, slotChangesPerStudent: 0.59, reopenedPerStudent: 0.29 } };
    expect(service.flagsFor(under, all)).toEqual([]);
    expect(service.flagsFor(row, { avgDaysToReview: 4, slotChangesPerStudent: 0, reopenedPerStudent: null })).toEqual([]);
    expect(service.compare('MANY_REOPENED', 0.5, 0.1)).toBe('IMPROVED');
    expect(service.compare('MANY_SLOT_CHANGES', 0.2, 0.6)).toBe('WORSE');
  });

  test('2 problem reports in a term flag the advisor, reviewed or not', async () => {
    const advisorId = await advisorIdOf('youssef.elsherbiny@guc.edu.eg');
    await model('AdvisorFeedback').deleteMany({ advisor: advisorId, kind: 'PROBLEM', term: term.name });
    const a = await api.post('/api/advisor-feedback/reports', omar, { category: 'UNRESPONSIVE', description: 'One' });
    let row = (await api.get('/api/advisor-feedback/dashboard', coordinator)).body.data.advisors.find((x) => x.advisorId === String(advisorId));
    expect(row.flags.map((f) => f.code)).not.toContain('MANY_REPORTS');
    await api.post('/api/advisor-feedback/reports', adham, { category: 'UNRESPONSIVE', description: 'Two' });
    // Marking a report reviewed is the Coordinator's work, so it does not clear the flag
    await api.patch(`/api/advisor-feedback/reports/${a.body.data.id}/reviewed`, coordinator, { reviewed: true });
    row = (await api.get('/api/advisor-feedback/dashboard', coordinator)).body.data.advisors.find((x) => x.advisorId === String(advisorId));
    expect(row.flags.find((f) => f.code === 'MANY_REPORTS')).toMatchObject({ value: 2 });
  });
});

describe('Req 165 — advisor history and the improvement check', () => {
  test('results compare in the right direction', () => {
    expect(service.compare('LOW_OVERALL', 2.4, 3.1)).toBe('IMPROVED');
    expect(service.compare('SLOW_SCHEDULES', 9, 4)).toBe('IMPROVED');
    expect(service.compare('SLOW_SCHEDULES', 4, 9)).toBe('WORSE');
    expect(service.compare('LOW_CLARITY', 2.3, 2.3)).toBe('NO_CHANGE');
  });

  test('the history lists reports and meetings newest first, and the stored improvement result is notified once', async () => {
    const advisorId = await advisorIdOf('youssef.elsherbiny@guc.edu.eg');
    const coordinatorUser = await model('User').findOne({ email: COORDINATOR });
    // A completed meeting from the term before the active one, with a slow-schedules flag of 99 days. Schedule measures
    // are compared with the next term once its advising deadline has passed, so that deadline is moved into the past.
    const ended = await model('AcademicTerm').findOne({ termStart: { $lt: term.termStart } }).sort({ termStart: -1 });
    const originalDeadline = term.advisingDeadline;
    await model('AcademicTerm').updateOne({ _id: term._id }, { advisingDeadline: new Date(Date.now() - DAY) });
    const meeting = await model('CoordinatorMeeting').create({
      participantRole: 'ADVISOR', participantUser: (await model('Advisor').findById(advisorId)).user, advisor: advisorId,
      term: ended.name, scheduledAt: new Date(ended.termEnd.getTime() - 10 * DAY), mode: 'ONLINE', status: 'COMPLETED',
      outcome: 'Agreed to reply faster', completedAt: new Date(ended.termEnd.getTime() - 9 * DAY), createdBy: coordinatorUser._id,
      flagsAtMeeting: [{ code: 'SLOW_SCHEDULES', value: 99 }],
    });

    const res = await api.get(`/api/advisor-feedback/advisors/${advisorId}/history`, coordinator);
    expect(res.status).toBe(200);
    const dates = res.body.data.events.map((e) => new Date(e.date).getTime());
    expect([...dates].sort((x, y) => y - x)).toEqual(dates);
    const entry = res.body.data.events.find((e) => e.type === 'MEETING' && e.id === String(meeting._id));
    expect(entry.improvement[0].result).toBe('IMPROVED');
    // Opening the history works the result out live but does not store it: that is the background job's work
    expect((await model('CoordinatorMeeting').findById(meeting._id)).improvementNotifiedAt).toBeNull();

    await service.evaluateImprovements();
    const stored = await model('CoordinatorMeeting').findById(meeting._id);
    expect(stored.improvementNotifiedAt).not.toBeNull();
    const before = await model('Notification').countDocuments({ userId: coordinatorUser._id, 'metadata.event': 'IMPROVEMENT_RESULT', 'relatedEntity.id': meeting._id });
    await service.evaluateImprovements();
    const after = await model('Notification').countDocuments({ userId: coordinatorUser._id, 'metadata.event': 'IMPROVEMENT_RESULT', 'relatedEntity.id': meeting._id });
    expect(before).toBe(1);
    expect(after).toBe(1);
    await model('AcademicTerm').updateOne({ _id: term._id }, { advisingDeadline: originalDeadline });
  });

  test('schedule measures are compared with the next term once its advising deadline passes', async () => {
    const DAY_MS = 86400000;
    const now = new Date();
    const terms = [
      { name: 'T1', termStart: new Date(now.getTime() - 200 * DAY_MS), termEnd: new Date(now.getTime() - 100 * DAY_MS), advisingDeadline: new Date(now.getTime() - 170 * DAY_MS) },
      { name: 'T2', termStart: new Date(now.getTime() - 90 * DAY_MS), termEnd: new Date(now.getTime() + 30 * DAY_MS), advisingDeadline: new Date(now.getTime() + 5 * DAY_MS) },
    ];
    const meeting = { advisor: 'a1', term: 'T1', flagsAtMeeting: [{ code: 'MANY_SLOT_CHANGES', value: 0.9 }] };
    const overviews = new Map([
      ['T1', Promise.resolve({ advisors: [{ advisorId: 'a1', measures: { slotChangesPerStudent: 0.9 } }] })],
      ['T2', Promise.resolve({ advisors: [{ advisorId: 'a1', measures: { slotChangesPerStudent: 0.2 } }] })],
    ]);
    // T1 has ended but its numbers are the ones that flagged the advisor: wait for T2's advising deadline
    const waiting = await service.improvementFor(meeting, terms, now, overviews);
    expect(waiting[0].pending).toBe(true);
    const later = new Date(now.getTime() + 6 * DAY_MS);
    const done = await service.improvementFor(meeting, terms, later, overviews);
    expect(done[0]).toMatchObject({ result: 'IMPROVED', before: 0.9, after: 0.2 });
  });
});
