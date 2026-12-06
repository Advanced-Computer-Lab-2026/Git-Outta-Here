// Requirement 151: cancelling, rescheduling and switching the mode of a meeting
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.CALENDAR_TOKEN_SECRET = 'test-calendar-secret';

const { ACCOUNTS: A, model, service, api, connect, disconnect, tokenFor } = require('../../helpers');
const m = require('../../helpers/meetings');

const t = {};
let google;
beforeAll(async () => {
  await connect();
  for (const [key, account] of Object.entries({
    mina: A.advisorMina, mariam: A.advisorMariam, coordinator: A.coordinator, ahmed: A.ahmed, sara: A.sara,
  })) t[key] = await tokenFor(account.email);
});
beforeEach(async () => {
  await m.clearMeetings();
  await model('Notification').deleteMany({});
  google = m.fakeGoogle();
});
afterEach(() => google.restore());
afterAll(disconnect);

const jobs = (now) => service('meetingReminderService').runMeetingJobs(now);
const slotStatus = async (slot) => (await model('OfficeHourSlot').findById(slot._id)).status;
const noticesTo = async (email, event) => model('Notification').countDocuments({
  userId: (await m.userOf(email))._id, type: 'MEETING', ...(event && { 'metadata.event': event }),
});
const ask = (token, id, body) => api.post(`/api/meetings/${id}/change-requests`, token, body);
const answer = (token, id, decision, extra = {}) => api.post(`/api/meetings/${id}/change-requests/decision`, token, { decision, ...extra });

describe('Req. 151 — cancelling', () => {
  test('TC-565: a student cancellation reopens the time and tells the advisor', async () => {
    const { id, slot } = await m.bookedMeeting(t);
    const res = await api.post(`/api/meetings/${id}/cancel`, t.ahmed, {});
    expect(res.body.data.displayStatus).toBe('Cancelled');
    expect(await slotStatus(slot)).toBe('Open');
    expect(await noticesTo(A.advisorMina.email, 'CANCELLED')).toBe(1);
    expect((await api.post(`/api/meetings/${id}/cancel`, t.ahmed, {})).status).toBe(409);
  });

  test('TC-566: a host cancellation needs a reason, withdraws the time and tells the student', async () => {
    const { id, slot } = await m.bookedMeeting(t);
    expect((await api.post(`/api/meetings/${id}/cancel`, t.mina, {})).status).toBe(400);
    expect((await api.post(`/api/meetings/${id}/cancel`, t.mina, { reason: 'Conference' })).status).toBe(200);
    expect(await slotStatus(slot)).toBe('Withdrawn');
    expect(await noticesTo(A.ahmed.email, 'CANCELLED')).toBe(1);
  });

  test('TC-567: only the two people change a meeting, and only before it starts', async () => {
    const { id } = await m.bookedMeeting(t);
    for (const token of [t.coordinator, t.sara, t.mariam]) {
      expect((await api.post(`/api/meetings/${id}/cancel`, token, { reason: 'x' })).status).toBe(403);
    }
    await model('Meeting').updateOne({ _id: id }, { startsAt: new Date(Date.now() - 60000) });
    expect((await api.post(`/api/meetings/${id}/cancel`, t.ahmed, {})).status).toBe(409);
    expect((await ask(t.ahmed, id, { type: 'SWITCH', mode: 'online' })).status).toBe(409);
  });
});

describe('Req. 151 — rescheduling needs the other side\'s approval', () => {
  test('TC-568: a reschedule request holds the new time and changes nothing until accepted', async () => {
    const { id, slot, data } = await m.bookedMeeting(t);
    const target = await m.slotFor(A.advisorMina.email, { startsIn: 11 * m.DAY, location: 'C7.305' });
    expect((await api.get(`/api/meetings/${id}/reschedule-slots`, t.ahmed)).body.data).toHaveLength(1);
    const res = await ask(t.ahmed, id, { type: 'RESCHEDULE', slotId: String(target._id) });
    expect(res.status).toBe(201);
    expect(res.body.data.startsAt).toBe(data.startsAt);
    expect(res.body.data.changeRequest).toMatchObject({ type: 'RESCHEDULE', requestedByMe: true });
    expect(await slotStatus(target)).toBe('Held');
    expect(await slotStatus(slot)).toBe('Booked');
    expect(await noticesTo(A.advisorMina.email, 'CHANGE_REQUESTED')).toBe(1);
    expect((await answer(t.ahmed, id, 'accept')).status).toBe(403);
    expect((await ask(t.mina, id, { type: 'SWITCH', mode: 'online' })).status).toBe(409);
  });

  test('TC-569: accepting moves the meeting, reopens the old time and tells the requester', async () => {
    const { id, slot } = await m.bookedMeeting(t);
    const target = await m.slotFor(A.advisorMina.email, { startsIn: 11 * m.DAY, location: 'C7.305' });
    await ask(t.ahmed, id, { type: 'RESCHEDULE', slotId: String(target._id) });
    const res = await answer(t.mina, id, 'accept');
    expect(res.body.data.startsAt).toBe(target.startsAt.toISOString());
    expect(res.body.data).toMatchObject({ location: 'C7.305', changeRequest: null });
    expect(await slotStatus(target)).toBe('Booked');
    expect(await slotStatus(slot)).toBe('Open');
    expect(await noticesTo(A.ahmed.email, 'ACCEPTED')).toBe(1);
  });

  test('TC-570: a host-requested reschedule accepted by the student withdraws the old time', async () => {
    const { id, slot } = await m.bookedMeeting(t);
    const target = await m.slotFor(A.advisorMina.email, { startsIn: 11 * m.DAY });
    await ask(t.mina, id, { type: 'RESCHEDULE', slotId: String(target._id) });
    expect((await answer(t.ahmed, id, 'accept')).status).toBe(200);
    expect(await slotStatus(slot)).toBe('Withdrawn');
  });

  test('TC-571: declining or withdrawing a request frees the held time and keeps the meeting', async () => {
    const { id, data } = await m.bookedMeeting(t);
    const target = await m.slotFor(A.advisorMina.email, { startsIn: 11 * m.DAY });
    await ask(t.ahmed, id, { type: 'RESCHEDULE', slotId: String(target._id) });
    const declined = await answer(t.mina, id, 'decline');
    expect(declined.body.data).toMatchObject({ startsAt: data.startsAt, changeRequest: null });
    expect(await slotStatus(target)).toBe('Open');
    expect(await noticesTo(A.ahmed.email, 'DECLINED')).toBe(1);
    await ask(t.ahmed, id, { type: 'RESCHEDULE', slotId: String(target._id) });
    expect((await api.del(`/api/meetings/${id}/change-requests`, t.mina)).status).toBe(409);
    expect((await api.del(`/api/meetings/${id}/change-requests`, t.ahmed)).status).toBe(200);
    expect(await slotStatus(target)).toBe('Open');
  });

  test('TC-572: a meeting can move only to an open time of the same host', async () => {
    const { id } = await m.bookedMeeting(t);
    const foreign = await m.slotFor(A.advisorMariam.email, { startsIn: 11 * m.DAY });
    const held = await m.slotFor(A.advisorMina.email, { startsIn: 12 * m.DAY, status: 'Held' });
    expect((await ask(t.ahmed, id, { type: 'RESCHEDULE', slotId: String(foreign._id) })).status).toBe(404);
    expect((await ask(t.ahmed, id, { type: 'RESCHEDULE', slotId: String(held._id) })).status).toBe(409);
  });
});

describe('Req. 151 — switching between online and in person', () => {
  test('TC-573: an accepted switch to online creates the Meet link', async () => {
    const { id } = await m.bookedMeeting(t);
    expect((await ask(t.ahmed, id, { type: 'SWITCH', mode: 'online' })).status).toBe(409);
    await m.connectCalendar(A.advisorMina.email);
    expect((await ask(t.ahmed, id, { type: 'SWITCH', mode: 'online' })).status).toBe(201);
    const res = await answer(t.mina, id, 'accept');
    expect(res.body.data).toMatchObject({ mode: 'online', location: '', meetStatus: 'Ready' });
    expect(res.body.data.meetLink).toMatch(/meet\.google\.com/);
  });

  test('TC-574: a switch to in person needs an office location, given by the host', async () => {
    await m.connectCalendar(A.advisorMina.email);
    const { id } = await m.bookedMeeting(t, { modes: ['online'], location: '', mode: 'online' });
    await ask(t.ahmed, id, { type: 'SWITCH', mode: 'in_person' });
    const seen = await api.get(`/api/meetings/${id}`, t.mina);
    expect(seen.body.data.changeRequest.needsLocation).toBe(true);
    expect((await answer(t.mina, id, 'accept')).status).toBe(400);
    const res = await answer(t.mina, id, 'accept', { location: 'C7.110' });
    expect(res.body.data).toMatchObject({ mode: 'in_person', location: 'C7.110', meetLink: null });
  });
});

describe('Req. 151 — changes made by time and by account changes', () => {
  test('TC-575: a request not answered before the meeting starts expires and frees the held time', async () => {
    const { id } = await m.bookedMeeting(t);
    const target = await m.slotFor(A.advisorMina.email, { startsIn: 11 * m.DAY });
    await ask(t.ahmed, id, { type: 'RESCHEDULE', slotId: String(target._id) });
    await jobs(new Date(Date.now() + 10 * m.DAY + 60000));
    expect((await model('Meeting').findById(id)).changeRequest).toBeNull();
    expect(await slotStatus(target)).toBe('Open');
    expect(await noticesTo(A.ahmed.email, 'WITHDRAWN')).toBe(1);
  });

  test('TC-576: reassigning the student cancels the upcoming meeting and both are told', async () => {
    const { id, slot } = await m.bookedMeeting(t);
    const student = await model('Student').findOne({ studentId: A.ahmed.studentId });
    const previous = student.advisor;
    const mariam = await model('Advisor').findOne({ user: (await m.userOf(A.advisorMariam.email))._id });
    await model('Student').updateOne({ _id: student._id }, { advisor: mariam._id });
    // The previous advisor loses the meeting at once; the new one can read it.
    expect((await api.get(`/api/meetings/${id}`, t.mina)).status).toBe(403);
    expect((await api.get(`/api/meetings/${id}`, t.mariam)).status).toBe(200);
    await jobs();
    expect((await model('Meeting').findById(id)).status).toBe('Cancelled');
    expect(await slotStatus(slot)).toBe('Open');
    expect(await noticesTo(A.ahmed.email, 'CANCELLED')).toBe(1);
    expect(await noticesTo(A.advisorMina.email, 'CANCELLED')).toBe(1);
    await model('Student').updateOne({ _id: student._id }, { advisor: previous });
  });

  test('TC-577: deactivating the host cancels the upcoming meeting and withdraws the time', async () => {
    const { id, slot } = await m.bookedMeeting(t);
    await model('User').updateOne({ email: A.advisorMina.email }, { status: 'INACTIVE' });
    await jobs();
    await model('User').updateOne({ email: A.advisorMina.email }, { status: 'ACTIVE' });
    expect((await model('Meeting').findById(id)).status).toBe('Cancelled');
    expect(await slotStatus(slot)).toBe('Withdrawn');
    expect(await noticesTo(A.ahmed.email, 'CANCELLED')).toBe(1);
  });
});
