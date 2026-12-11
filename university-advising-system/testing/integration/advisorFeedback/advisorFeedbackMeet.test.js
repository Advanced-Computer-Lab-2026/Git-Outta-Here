// Coordinator meetings about advisors: the advisor picks one of the Coordinator's open office hour times. An online
// time gets its Google Meet link the same way as any office hour meeting (Reqs. 150, 151, 161). Google is faked.
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
const { model, api, connect, disconnect, tokenFor } = require('../../helpers');
const { connectCalendar, fakeGoogle, slotFor, DAY } = require('../../helpers/meetings');

const COORDINATOR = 'minerva.mcgonagall@guc.edu.eg';
let coordinator; let youssef; let google; let advisorId;

beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(COORDINATOR);
  youssef = await tokenFor('youssef.elsherbiny@guc.edu.eg');
  const user = await model('User').findOne({ email: 'youssef.elsherbiny@guc.edu.eg' });
  advisorId = String((await model('Advisor').findOne({ user: user._id }))._id);
  google = fakeGoogle();
});
afterAll(async () => {
  google.restore();
  await model('CalendarIntegration').deleteMany({});
  await disconnect();
});

test('online is offered only when the Coordinator has connected Google Calendar', async () => {
  const slot = await slotFor(COORDINATOR, { startsIn: 41 * DAY, modes: ['in_person', 'online'] });
  const res = await api.post('/api/advisor-feedback/meetings', coordinator, { advisorId, participantRole: 'ADVISOR', notes: 'Online check-in' });
  const id = String(res.body.data._id);
  const times = await api.get(`/api/advisor-feedback/meetings/${id}/times`, youssef);
  expect(times.body.data.slots.find((s) => s.id === String(slot._id)).modes).toEqual(['in_person']);
  const online = await api.post(`/api/advisor-feedback/meetings/${id}/time`, youssef, { slotId: String(slot._id), mode: 'online' });
  expect(online.status).toBe(409);
});

test('with the calendar connected, an online time gets a Meet link that the advisor sees', async () => {
  await connectCalendar(COORDINATOR);
  const slot = await slotFor(COORDINATOR, { startsIn: 42 * DAY, modes: ['online'] });
  const mine = await api.get('/api/advisor-feedback/meetings/mine', youssef);
  const waiting = mine.body.data.find((m) => m.status === 'AWAITING_TIME');
  const booked = await api.post(`/api/advisor-feedback/meetings/${waiting.id}/time`, youssef, { slotId: String(slot._id), mode: 'online' });
  expect(booked.status).toBe(200);
  expect(booked.body.data.mode).toBe('ONLINE');
  const insert = google.calls.find((c) => c.method === 'POST' && c.url.includes('/events'));
  expect(insert).toBeTruthy();
  const after = await api.get('/api/advisor-feedback/meetings/mine', youssef);
  expect(after.body.data.find((m) => m.id === waiting.id).meetingLink).toMatch(/^https:\/\/meet\.google\.com\//);
});
