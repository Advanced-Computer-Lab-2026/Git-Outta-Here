// Requirements 158-165: advisor ratings, problem reports, Coordinator meetings, the ratings dashboard,
// advisor measures, automatic flags and the advisor history with the improvement check
const { model, api, connect, disconnect, tokenFor } = require('../../helpers');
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

describe('Req 160 / 161 — Coordinator meetings', () => {
  let feedbackId; let advisorMeetingId; let studentMeetingId;
  const inTwoDays = () => new Date(Date.now() + 2 * DAY).toISOString();

  beforeAll(async () => {
    const res = await api.post('/api/advisor-feedback/reports', adham, { category: 'OTHER', description: 'Wrong course advice' });
    feedbackId = res.body.data.id;
  });

  test('a meeting needs a future time and a mode', async () => {
    const past = await api.post('/api/advisor-feedback/meetings', coordinator, { feedbackId, participantRole: 'ADVISOR', mode: 'ONLINE', scheduledAt: new Date(Date.now() - DAY).toISOString() });
    expect(past.status).toBe(400);
    const noMode = await api.post('/api/advisor-feedback/meetings', coordinator, { feedbackId, participantRole: 'ADVISOR', scheduledAt: inTwoDays() });
    expect(noMode.status).toBe(400);
  });

  test('the Coordinator meets the advisor and the student separately', async () => {
    const withAdvisor = await api.post('/api/advisor-feedback/meetings', coordinator, { feedbackId, participantRole: 'ADVISOR', mode: 'IN_PERSON', scheduledAt: inTwoDays(), notes: 'About a report' });
    expect(withAdvisor.status).toBe(201);
    advisorMeetingId = String(withAdvisor.body.data._id);
    const withStudent = await api.post('/api/advisor-feedback/meetings', coordinator, { feedbackId, participantRole: 'STUDENT', mode: 'ONLINE', scheduledAt: inTwoDays() });
    expect(withStudent.status).toBe(201);
    // Online, but the Coordinator has not connected Google: the meeting stands, without a Meet link, and says why
    expect(withStudent.body.data.meetingLink).toBeFalsy();
    expect(withStudent.body.data.linkWarning).toMatch(/without a Google Meet link/);
    studentMeetingId = String(withStudent.body.data._id);
    expect(withAdvisor.body.data.participantUser).not.toBe(withStudent.body.data.participantUser);
  });

  test('each participant is notified and sees only their own meeting', async () => {
    const advisorUser = await model('User').findOne({ email: 'youssef.elsherbiny@guc.edu.eg' });
    const note = await model('Notification').findOne({ userId: advisorUser._id, type: 'COORDINATOR_MEETING' });
    expect(note).not.toBeNull();
    const mine = await api.get('/api/advisor-feedback/meetings/mine', youssef);
    expect(mine.body.data.map((m) => m.id)).toEqual(expect.arrayContaining([advisorMeetingId]));
    expect(mine.body.data.map((m) => m.id)).not.toContain(studentMeetingId);
    // another advisor cannot answer it
    expect((await api.patch(`/api/advisor-feedback/meetings/${advisorMeetingId}/accept`, nourhan)).status).toBe(404);
  });

  test('the participant can only accept: there is no way to propose or answer another time', async () => {
    const proposedAt = new Date(Date.now() + 3 * DAY).toISOString();
    expect((await api.patch(`/api/advisor-feedback/meetings/${advisorMeetingId}/propose`, youssef, { proposedAt })).status).toBe(404);
    expect((await api.patch(`/api/advisor-feedback/meetings/${advisorMeetingId}/confirm-proposal`, coordinator)).status).toBe(404);
    expect((await api.patch(`/api/advisor-feedback/meetings/${advisorMeetingId}/reject-proposal`, coordinator)).status).toBe(404);
    const accepted = await api.patch(`/api/advisor-feedback/meetings/${advisorMeetingId}/accept`, youssef);
    expect(accepted.body.data.status).toBe('CONFIRMED');
    expect((await api.patch(`/api/advisor-feedback/meetings/${studentMeetingId}/accept`, adham)).body.data.status).toBe('CONFIRMED');
  });

  test('an outcome is recorded only after the meeting time, and the participant sees it', async () => {
    const early = await api.patch(`/api/advisor-feedback/meetings/${studentMeetingId}/outcome`, coordinator, { outcome: 'Done' });
    expect(early.status).toBe(400);
    await model('CoordinatorMeeting').updateOne({ _id: studentMeetingId }, { scheduledAt: new Date(Date.now() - DAY) });
    const done = await api.patch(`/api/advisor-feedback/meetings/${studentMeetingId}/outcome`, coordinator, { outcome: 'Advice corrected' });
    expect(done.body.data.status).toBe('COMPLETED');
    const mine = await api.get('/api/advisor-feedback/meetings/mine', adham);
    expect(mine.body.data.find((m) => m.id === studentMeetingId).outcome).toBe('Advice corrected');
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
    const base = { ratings: { enough: true, overall: 2.8, criteria: { responsiveness: 2.4, helpfulness: 3, clarity: 3, attitude: 3 } }, measures: { avgDaysToReview: 6 }, unreviewedProblems: 2 };
    const codes = service.flagsFor(base, 4).map((f) => f.code);
    expect(codes).toEqual(['LOW_OVERALL', 'LOW_RESPONSIVENESS', 'SLOW_SCHEDULES', 'UNREVIEWED_PROBLEMS']);
    const fewRatings = service.flagsFor({ ...base, ratings: { ...base.ratings, enough: false }, unreviewedProblems: 0, measures: { avgDaysToReview: 5 } }, 4);
    expect(fewRatings).toEqual([]);
  });

  test('2 unreviewed problem reports flag the advisor, and the flag clears once one is reviewed', async () => {
    const advisorId = await advisorIdOf('youssef.elsherbiny@guc.edu.eg');
    await model('AdvisorFeedback').updateMany({ advisor: advisorId }, { reviewed: true });
    const a = await api.post('/api/advisor-feedback/reports', omar, { category: 'UNRESPONSIVE', description: 'One' });
    await api.post('/api/advisor-feedback/reports', adham, { category: 'UNRESPONSIVE', description: 'Two' });
    let row = (await api.get('/api/advisor-feedback/dashboard', coordinator)).body.data.advisors.find((x) => x.advisorId === String(advisorId));
    expect(row.flags.map((f) => f.code)).toContain('UNREVIEWED_PROBLEMS');
    await api.patch(`/api/advisor-feedback/reports/${a.body.data.id}/reviewed`, coordinator, { reviewed: true });
    row = (await api.get('/api/advisor-feedback/dashboard', coordinator)).body.data.advisors.find((x) => x.advisorId === String(advisorId));
    expect(row.flags.map((f) => f.code)).not.toContain('UNREVIEWED_PROBLEMS');
  });
});

describe('Req 165 — advisor history and the improvement check', () => {
  test('results compare in the right direction', () => {
    expect(service.compare('LOW_OVERALL', 2.4, 3.1)).toBe('IMPROVED');
    expect(service.compare('SLOW_SCHEDULES', 9, 4)).toBe('IMPROVED');
    expect(service.compare('SLOW_SCHEDULES', 4, 9)).toBe('WORSE');
    expect(service.compare('LOW_CLARITY', 2.3, 2.3)).toBe('NO_CHANGE');
  });

  test('the history lists reports and meetings newest first, and the improvement result is notified once', async () => {
    const advisorId = await advisorIdOf('youssef.elsherbiny@guc.edu.eg');
    const coordinatorUser = await model('User').findOne({ email: COORDINATOR });
    // A completed meeting from a term that has ended, with a slow-schedules flag of 9 days at the time
    const ended = await model('AcademicTerm').findOne({ termEnd: { $lt: new Date() } }).sort({ termEnd: -1 });
    const meeting = await model('CoordinatorMeeting').create({
      participantRole: 'ADVISOR', participantUser: (await model('Advisor').findById(advisorId)).user, advisor: advisorId,
      term: ended.name, scheduledAt: new Date(ended.termEnd.getTime() - 10 * DAY), mode: 'ONLINE', status: 'COMPLETED',
      outcome: 'Agreed to reply faster', completedAt: new Date(ended.termEnd.getTime() - 9 * DAY), createdBy: coordinatorUser._id,
      flagsAtMeeting: [{ code: 'UNREVIEWED_PROBLEMS', value: 5 }],
    });

    const res = await api.get(`/api/advisor-feedback/advisors/${advisorId}/history`, coordinator);
    expect(res.status).toBe(200);
    const dates = res.body.data.events.map((e) => new Date(e.date).getTime());
    expect([...dates].sort((x, y) => y - x)).toEqual(dates);
    const entry = res.body.data.events.find((e) => e.type === 'MEETING' && e.id === String(meeting._id));
    expect(entry.improvement[0].result).toBe('IMPROVED');

    const stored = await model('CoordinatorMeeting').findById(meeting._id);
    expect(stored.improvementNotifiedAt).not.toBeNull();
    const before = await model('Notification').countDocuments({ userId: coordinatorUser._id, 'metadata.event': 'IMPROVEMENT_RESULT', 'relatedEntity.id': meeting._id });
    await service.evaluateImprovements();
    const after = await model('Notification').countDocuments({ userId: coordinatorUser._id, 'metadata.event': 'IMPROVEMENT_RESULT', 'relatedEntity.id': meeting._id });
    expect(before).toBe(1);
    expect(after).toBe(1);
  });
});
