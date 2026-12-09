// Advisor feedback meetings: an online meeting gets a Google Meet link from the Coordinator's connected Google Calendar,
// the same way as office hour meetings (Reqs. 150, 151). Google is faked.
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
const { model, api, connect, disconnect, tokenFor } = require('../../helpers');
const { connectCalendar, fakeGoogle } = require('../../helpers/meetings');

const DAY = 24 * 60 * 60 * 1000;
const COORDINATOR = 'minerva.mcgonagall@guc.edu.eg';
let coordinator; let hadwa; let google; let advisorId; let unlinkedId;

beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(COORDINATOR);
  hadwa = await tokenFor('hadwa.hassan@guc.edu.eg');
  const user = await model('User').findOne({ email: 'hadwa.hassan@guc.edu.eg' });
  advisorId = String((await model('Advisor').findOne({ user: user._id }))._id);
  google = fakeGoogle();
});
afterAll(async () => {
  google.restore();
  await model('CalendarIntegration').deleteMany({});
  await disconnect();
});

const schedule = () => api.post('/api/advisor-feedback/meetings', coordinator, {
  advisorId, participantRole: 'ADVISOR', mode: 'ONLINE', scheduledAt: new Date(Date.now() + 2 * DAY).toISOString(),
});

test('without a connected calendar the meeting is kept and says why there is no link', async () => {
  const res = await schedule();
  expect(res.status).toBe(201);
  expect(res.body.data.meetingLink).toBeFalsy();
  expect(res.body.data.linkWarning).toMatch(/Calendar page/);
  unlinkedId = String(res.body.data._id);
});

test('with the Coordinator calendar connected, the link comes from Google and the participant sees it', async () => {
  await connectCalendar(COORDINATOR);
  const res = await schedule();
  expect(res.status).toBe(201);
  expect(res.body.data.meetingLink).toMatch(/^https:\/\/meet\.google\.com\//);
  const insert = google.calls.find((c) => c.method === 'POST' && c.url.includes('/events'));
  expect(insert.url).toContain('conferenceDataVersion=1');
  expect(insert.body.conferenceData.createRequest.conferenceSolutionKey.type).toBe('hangoutsMeet');
  expect(insert.body.attendees.map((a) => a.email)).toContain('hadwa.hassan@guc.edu.eg');

  const id = String(res.body.data._id);
  const mine = await api.get('/api/advisor-feedback/meetings/mine', hadwa);
  expect(mine.body.data.find((m) => m.id === id).meetingLink).toBe(res.body.data.meetingLink);

  // A confirmed new time moves the same event
  await api.patch(`/api/advisor-feedback/meetings/${id}/propose`, hadwa, { proposedAt: new Date(Date.now() + 3 * DAY).toISOString() });
  await api.patch(`/api/advisor-feedback/meetings/${id}/confirm-proposal`, coordinator);
  expect(google.calls.some((c) => c.method === 'PATCH' && c.url.includes('/events/evt-'))).toBe(true);
});

test('an upcoming online meeting scheduled before connecting gets its link when the Coordinator opens the meetings', async () => {
  const list = await api.get('/api/advisor-feedback/meetings', coordinator);
  const row = list.body.data.find((m) => m.id === unlinkedId);
  expect(row.meetingLink).toContain("https://meet.google.com/");
  const note = await model('Notification').findOne({ 'relatedEntity.id': unlinkedId, 'metadata.event': 'LINK_ADDED' });
  expect(note.message).toContain(row.meetingLink);

  // Past and completed meetings are left alone
  const old = await model('CoordinatorMeeting').find({ mode: 'ONLINE', scheduledAt: { $lt: new Date() } });
  expect(old.every((m) => !m.googleEventId)).toBe(true);
});
