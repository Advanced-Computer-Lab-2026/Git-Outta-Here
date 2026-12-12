// Requirements 149, 150: publishing office hour times and booking them
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.CALENDAR_TOKEN_SECRET = 'test-calendar-secret';

const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');
const m = require('../../helpers/meetings');

const t = {};
let google;
beforeAll(async () => {
  await connect();
  for (const [key, account] of Object.entries({
    mina: A.advisorMina, mariam: A.advisorMariam, coordinator: A.coordinator, admin: A.admin, ahmed: A.ahmed, sara: A.sara, nadia: A.nadia,
  })) t[key] = await tokenFor(account.email);
});
beforeEach(async () => {
  await m.clearMeetings();
  google = m.fakeGoogle();
});
afterEach(() => google.restore());
afterAll(disconnect);

const form = (over = {}) => ({ date: m.futureDate(), startTime: '10:00', endTime: '10:45', mode: 'in_person', location: 'C7.201', ...over });
const publish = (token, over) => api.post('/api/meetings/slots', token, form(over));

describe('Req. 149 — publishing office hours', () => {
  test('TC-548: advisors and coordinators publish an in-person time with its office location', async () => {
    for (const token of [t.mina, t.coordinator]) {
      const res = await publish(token);
      expect(res.status).toBe(201);
      expect(res.body.data[0]).toMatchObject({ modes: ['in_person'], location: 'C7.201', status: 'Open' });
    }
    const mine = await api.get('/api/meetings/slots/mine', t.mina);
    expect(mine.body.data.slots).toHaveLength(1);
  });

  test('TC-549: an in-person or both time without an office location is refused', async () => {
    for (const mode of ['in_person', 'both']) {
      const res = await publish(t.mina, { mode, location: '  ' });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/office location/i);
    }
  });

  test('TC-550: any start and end are accepted up to 1 hour; longer, reversed, past and Friday times are refused', async () => {
    expect((await publish(t.mina, { startTime: '09:07', endTime: '10:07' })).status).toBe(201);
    expect((await publish(t.mina, { startTime: '11:00', endTime: '12:01' })).body.message).toMatch(/1 hour/);
    expect((await publish(t.mina, { startTime: '11:00', endTime: '11:00' })).status).toBe(400);
    expect((await publish(t.mina, { date: '2020-01-05' })).body.message).toMatch(/future/);
    const friday = new Date(Date.now() + 20 * m.DAY);
    friday.setUTCDate(friday.getUTCDate() + ((5 - friday.getUTCDay() + 7) % 7));
    expect((await publish(t.mina, { date: friday.toISOString().slice(0, 10) })).body.message).toMatch(/Friday/);
  });

  test('TC-551: online times need the host\'s connected Google Calendar', async () => {
    for (const mode of ['online', 'both']) {
      const res = await publish(t.mina, { mode });
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/Connect your Google Calendar/);
    }
    await m.connectCalendar(A.advisorMina.email);
    const res = await publish(t.mina, { mode: 'both' });
    expect(res.status).toBe(201);
    expect(res.body.data[0].modes).toEqual(['online', 'in_person']);
  });

  test('TC-552: a weekly repeat creates one time per week, and an overlapping time is refused', async () => {
    const date = m.futureDate(7);
    const until = new Date(new Date(`${date}T00:00:00Z`).getTime() + 14 * m.DAY).toISOString().slice(0, 10);
    const res = await publish(t.mina, { date, repeatUntil: until });
    expect(res.body.data).toHaveLength(3);
    const clash = await publish(t.mina, { date: until, startTime: '10:30', endTime: '11:00' });
    expect(clash.status).toBe(409);
    expect(clash.body.message).toMatch(/overlaps/);
  });

  test('TC-553: an unbooked time can be edited and withdrawn, a booked one cannot', async () => {
    const [slot] = (await publish(t.mina)).body.data;
    const edited = await api.patch(`/api/meetings/slots/${slot.id}`, t.mina, form({ location: 'C7.305' }));
    expect(edited.body.data.location).toBe('C7.305');
    expect((await api.del(`/api/meetings/slots/${slot.id}`, t.mariam)).status).toBe(404);
    expect((await api.del(`/api/meetings/slots/${slot.id}`, t.mina)).status).toBe(200);
    const booked = await m.slotFor(A.advisorMina.email);
    await m.book(t.ahmed, booked);
    expect((await api.del(`/api/meetings/slots/${booked._id}`, t.mina)).status).toBe(409);
    expect((await api.patch(`/api/meetings/slots/${booked._id}`, t.mina, form())).status).toBe(409);
  });

  test('TC-554: students and administrators cannot publish office hours', async () => {
    for (const token of [t.ahmed, t.admin]) expect((await publish(token)).status).toBe(403);
    expect((await api.get('/api/meetings/slots/mine')).status).toBe(401);
  });
});

describe('Req. 150 — booking', () => {
  test('TC-619: a time that clashes with a meeting of the host or of the person booking is not offered', async () => {
    const hour = 60 * 60000;
    // Ahmed already meets Mina; Mina already meets the coordinator two days later.
    await m.bookedMeeting(t, { startsIn: 10 * m.DAY, minutes: 60 });
    await m.book(t.mina, await m.slotFor(A.coordinator.email, { startsIn: 12 * m.DAY, minutes: 60 }));
    await m.slotFor(A.advisorMina.email, { startsIn: 12 * m.DAY + hour / 2 }); // Mina is busy
    const free = await m.slotFor(A.advisorMina.email, { startsIn: 13 * m.DAY });
    const coordinatorClash = await m.slotFor(A.coordinator.email, { startsIn: 10 * m.DAY + hour / 2 }); // Mina is busy
    const coordinatorFree = await m.slotFor(A.coordinator.email, { startsIn: 14 * m.DAY });

    const ids = async (token) => (await api.get('/api/meetings/slots/available', token)).body.data.slots.map((s) => s.id);
    expect(await ids(t.ahmed)).toEqual([String(free._id)]);
    expect(await ids(t.mina)).toEqual([String(coordinatorFree._id)]);
    expect((await m.book(t.mina, coordinatorClash)).status).toBe(409);
  });

  test('TC-555: an advising student is offered and may book only their assigned advisor', async () => {
    const own = await m.slotFor(A.advisorMina.email);
    const other = await m.slotFor(A.advisorMariam.email);
    const coordinator = await m.slotFor(A.coordinator.email);
    const available = await api.get('/api/meetings/slots/available', t.ahmed);
    expect(available.body.data.slots.map((s) => s.id)).toEqual([String(own._id)]);
    expect((await m.book(t.ahmed, other)).status).toBe(404);
    expect((await m.book(t.ahmed, coordinator)).status).toBe(404);
  });

  test('TC-556: only advisors book coordinator times; normal students and coordinators book nothing', async () => {
    const slot = await m.slotFor(A.coordinator.email);
    expect((await api.get('/api/meetings/slots/available', t.mina)).body.data.slots).toHaveLength(1);
    expect((await api.get('/api/meetings/slots/available', t.nadia)).status).toBe(403);
    expect((await m.book(t.coordinator, slot)).status).toBe(403);
    const res = await m.book(t.mina, slot);
    expect(res.status).toBe(201);
    expect(res.body.data.guest.role).toBe('ADVISOR');
  });

  test('TC-557: an in-person booking needs a reason, takes the time and carries the office location with no link', async () => {
    const slot = await m.slotFor(A.advisorMina.email);
    expect((await m.book(t.ahmed, slot, 'in_person', '  ')).status).toBe(400);
    expect((await m.book(t.ahmed, slot, 'online')).status).toBe(400);
    const res = await m.book(t.ahmed, slot);
    expect(res.body.data).toMatchObject({ mode: 'in_person', location: 'C7.201', meetLink: null, meetStatus: 'None', displayStatus: 'Scheduled' });
    expect((await model('OfficeHourSlot').findById(slot._id)).status).toBe('Booked');
    expect(google.calls).toHaveLength(0);
    expect(await model('Notification').countDocuments({ type: 'MEETING', 'relatedEntity.id': res.body.data.id })).toBe(2);
  });

  test('TC-558: an online booking creates a calendar event with a Google Meet link', async () => {
    await m.connectCalendar(A.advisorMina.email);
    const slot = await m.slotFor(A.advisorMina.email, { modes: ['online'], location: '' });
    const res = await m.book(t.ahmed, slot, 'online');
    expect(res.body.data.meetLink).toMatch(/^https:\/\/meet\.google\.com\//);
    expect(res.body.data.meetStatus).toBe('Ready');
    const [insert] = google.calls;
    expect(insert.url).toContain('conferenceDataVersion=1');
    expect(insert.url).toContain('sendUpdates=none');
    expect(insert.body.conferenceData.createRequest.conferenceSolutionKey.type).toBe('hangoutsMeet');
    // The student has no connected calendar, so is added as a guest of the host's event.
    expect(insert.body.attendees).toEqual([{ email: A.ahmed.email }]);
  });

  test('TC-559: a connected student gets their own event with the same link', async () => {
    await m.connectCalendar(A.advisorMina.email);
    await m.connectCalendar(A.ahmed.email);
    const slot = await m.slotFor(A.advisorMina.email, { modes: ['online'], location: '' });
    const res = await m.book(t.ahmed, slot, 'online');
    const inserts = google.calls.filter((c) => c.method === 'POST');
    expect(inserts).toHaveLength(2);
    expect(inserts[0].body.attendees).toEqual([]);
    expect(inserts[1].body.location).toBe(res.body.data.meetLink);
    expect(inserts[1].body.conferenceData).toBeUndefined();
  });

  test('TC-560: an in-person booking creates an event with the office location and no link', async () => {
    await m.connectCalendar(A.advisorMina.email);
    const slot = await m.slotFor(A.advisorMina.email);
    await m.book(t.ahmed, slot);
    expect(google.calls[0].body.location).toBe('C7.201');
    expect(google.calls[0].body.conferenceData).toBeNull();
  });

  test('TC-561: online cannot be booked once the host is no longer connected', async () => {
    const slot = await m.slotFor(A.advisorMina.email, { modes: ['online', 'in_person'] });
    const available = await api.get('/api/meetings/slots/available', t.ahmed);
    expect(available.body.data.slots[0].modes).toEqual(['in_person']);
    expect((await m.book(t.ahmed, slot, 'online')).status).toBe(409);
  });

  test('TC-562: a Google failure keeps the booking with the link pending, and the next job run adds it', async () => {
    await m.connectCalendar(A.advisorMina.email);
    const slot = await m.slotFor(A.advisorMina.email, { modes: ['online'], location: '' });
    google.state.fail = true;
    const res = await m.book(t.ahmed, slot, 'online');
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ meetLink: null, meetStatus: 'Pending' });
    google.state.fail = false;
    await require('../../../server/services/meetingReminderService').runMeetingJobs();
    const meeting = await model('Meeting').findById(res.body.data.id);
    expect(meeting.meetStatus).toBe('Ready');
    expect(meeting.meetLink).toMatch(/meet\.google\.com/);
  });

  test('TC-563: two students cannot book the same time, and one person cannot hold two overlapping meetings', async () => {
    const slot = await m.slotFor(A.advisorMina.email);
    const youssef = await tokenFor(A.youssef.email);
    await model('Student').updateOne({ studentId: A.youssef.studentId }, { advisor: (await model('Student').findOne({ studentId: A.ahmed.studentId })).advisor });
    const results = await Promise.all([m.book(t.ahmed, slot), m.book(youssef, slot)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const coordinator = await m.slotFor(A.coordinator.email, { startsIn: 12 * m.DAY });
    const own = await m.slotFor(A.advisorMina.email, { startsIn: 12 * m.DAY + 60000 });
    expect((await m.book(t.mina, coordinator)).status).toBe(201);
    const winner = results[0].status === 201 ? t.ahmed : youssef;
    expect((await m.book(winner, own)).body.message).toMatch(/host already has a meeting/);
  });

  test('TC-564: a past time cannot be booked and a meeting is private to its people and the staff over them', async () => {
    const past = await m.slotFor(A.advisorMina.email, { startsIn: -m.DAY });
    expect((await m.book(t.ahmed, past)).status).toBe(409);
    const { id } = await m.bookedMeeting(t);
    expect((await api.get(`/api/meetings/${id}`, t.sara)).status).toBe(403);
    expect((await api.get(`/api/meetings/${id}`, t.mariam)).status).toBe(403);
    expect((await api.get(`/api/meetings/${id}`, t.admin)).status).toBe(403);
    expect((await api.get(`/api/meetings/${id}`, t.coordinator)).status).toBe(200);
    expect((await api.get('/api/meetings/not-an-id', t.ahmed)).status).toBe(404);
  });
});
