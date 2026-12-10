// Requirements 152, 153: reminder preferences, calendar reminders and calendar files
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.CALENDAR_TOKEN_SECRET = 'test-calendar-secret';

const { ACCOUNTS: A, model, service, api, connect, disconnect, tokenFor, request, getApp, bearer } = require('../../helpers');
const m = require('../../helpers/meetings');

const HOUR = 60 * 60 * 1000;
const t = {};
let google;
beforeAll(async () => {
  await connect();
  for (const [key, account] of Object.entries({
    mina: A.advisorMina, coordinator: A.coordinator, admin: A.admin, ahmed: A.ahmed, sara: A.sara, nadia: A.nadia,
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
const remindersTo = async (email) => model('Notification').countDocuments({ userId: (await m.userOf(email))._id, 'metadata.event': 'REMINDER' });
const prefs = (token, minutes) => api.put('/api/meetings/reminder-preferences', token, { minutes });
const download = (token, id) => request(getApp()).get(`/api/meetings/${id}/calendar.ics`).set(bearer(token));
// Reminder times are measured from when the meeting time was set, so tests book first and move the clock.
const at = (startsAt, before) => new Date(new Date(startsAt).getTime() - before + 1000);

describe('Req. 152 — reminder preferences', () => {
  test('TC-578: students and staff start with 24 hours and 1 hour and can set their own times', async () => {
    for (const token of [t.ahmed, t.mina, t.coordinator]) {
      expect((await api.get('/api/meetings/reminder-preferences', token)).body.data.minutes).toEqual([1440, 60]);
    }
    expect((await prefs(t.ahmed, [90, 2880, 90])).body.data.minutes).toEqual([2880, 90]);
    expect((await api.get('/api/meetings/reminder-preferences', t.mina)).body.data.minutes).toEqual([1440, 60]);
    expect((await api.get('/api/meetings/reminder-preferences', t.admin)).status).toBe(403);
    expect((await api.get('/api/meetings/reminder-preferences', t.nadia)).status).toBe(403);
  });

  test('TC-579: times outside 5 minutes to 7 days, more than five, and non-numbers are refused', async () => {
    for (const minutes of [[4], [10081], [30.5], ['60'], [10, 20, 30, 40, 50, 60], 'soon']) {
      expect((await prefs(t.ahmed, minutes)).status).toBe(400);
    }
  });

  test('TC-580: each side is reminded at 24 hours and 1 hour, once each', async () => {
    const { data } = await m.bookedMeeting(t, { startsIn: 3 * m.DAY });
    expect((await jobs()).reminders).toBe(0);
    expect((await jobs(at(data.startsAt, 24 * HOUR))).reminders).toBe(2);
    expect((await jobs(at(data.startsAt, 24 * HOUR))).reminders).toBe(0);
    expect((await jobs(at(data.startsAt, HOUR))).reminders).toBe(2);
    expect(await remindersTo(A.ahmed.email)).toBe(2);
    expect(await remindersTo(A.advisorMina.email)).toBe(2);
  });

  test('TC-581: a custom time is honoured and an empty list turns reminders off', async () => {
    await prefs(t.ahmed, [180]);
    await prefs(t.mina, []);
    const { data } = await m.bookedMeeting(t, { startsIn: 3 * m.DAY });
    expect((await jobs(at(data.startsAt, 24 * HOUR))).reminders).toBe(0);
    expect((await jobs(at(data.startsAt, 3 * HOUR))).reminders).toBe(1);
    expect(await remindersTo(A.ahmed.email)).toBe(1);
    expect(await remindersTo(A.advisorMina.email)).toBe(0);
  });

  test('TC-582: a reminder already past at booking is skipped, and late ones are sent as one message', async () => {
    const soon = await m.bookedMeeting(t, { startsIn: 2 * HOUR });
    expect((await jobs()).reminders).toBe(0);
    expect((await jobs(at(soon.data.startsAt, HOUR))).reminders).toBe(2);
    await model('Notification').deleteMany({});
    const later = await m.bookedMeeting(t, { startsIn: 5 * m.DAY });
    await jobs(at(later.data.startsAt, 30 * 60000));
    expect(await remindersTo(A.ahmed.email)).toBe(1);
  });

  test('TC-583: a cancelled meeting is not reminded and a rescheduled one is reminded for its new time', async () => {
    const first = await m.bookedMeeting(t, { startsIn: 3 * m.DAY });
    await jobs(at(first.data.startsAt, 24 * HOUR));
    const target = await m.slotFor(A.advisorMina.email, { startsIn: 4 * m.DAY });
    await api.post(`/api/meetings/${first.id}/change-requests`, t.ahmed, { type: 'RESCHEDULE', slotId: String(target._id) });
    expect((await jobs(at(target.startsAt, 24 * HOUR))).reminders).toBe(2);
    await api.post(`/api/meetings/${first.id}/cancel`, t.ahmed, {});
    expect((await jobs(at(target.startsAt, HOUR))).reminders).toBe(0);
  });

  test('TC-584: the meeting email carries the title and the text of the notice', () => {
    const { subject, body } = service('emailService').render({
      template: 'MEETING_NOTICE', email: A.ahmed.email, name: 'Ahmed', extra: { subject: 'Meeting reminder', message: 'Your meeting is on Sunday.' },
    });
    expect(subject).toBe('Meeting reminder');
    expect(body).toContain('Your meeting is on Sunday.');
  });
});

describe('Req. 153 — Google Calendar and calendar files', () => {
  test('TC-585: advisors and coordinators connect a calendar, but the schedule sync stays with students', async () => {
    for (const token of [t.mina, t.coordinator]) {
      expect((await api.get('/api/calendar/status', token)).status).toBe(200);
      expect((await api.get('/api/calendar/connect/google', token)).status).toBe(200);
      expect((await api.post('/api/calendar/sync', token, {})).status).toBe(403);
    }
    expect((await api.get('/api/calendar/status', t.admin)).status).toBe(403);
  });

  test('TC-586: without any connected calendar both sides download a calendar file with their reminders', async () => {
    await prefs(t.mina, [30]);
    const { id } = await m.bookedMeeting(t);
    const student = await download(t.ahmed, id);
    expect(student.status).toBe(200);
    expect(student.headers['content-type']).toMatch(/text\/calendar/);
    expect(student.text).toContain('LOCATION:C7.201');
    expect(student.text).toContain('TRIGGER:-PT1440M');
    expect(student.text).not.toContain('RRULE');
    expect((await download(t.mina, id)).text).toContain('TRIGGER:-PT30M');
    expect((await download(t.sara, id)).status).toBe(403);
    expect((await download(t.coordinator, id)).status).toBe(403);
  });

  test('TC-587: the file of a cancelled meeting cancels the earlier entry', async () => {
    const { id } = await m.bookedMeeting(t);
    await api.post(`/api/meetings/${id}/cancel`, t.ahmed, {});
    const { text } = await download(t.ahmed, id);
    expect(text).toContain('METHOD:CANCEL');
    expect(text).toContain('STATUS:CANCELLED');
    expect(text).toContain(`UID:meeting-${id}@guc-advising-system`);
    expect(text).not.toContain('VALARM');
  });

  test('TC-615: staff download all their upcoming meetings, hosted and booked', async () => {
    const all = (token) => request(getApp()).get('/api/meetings/calendar.ics').set(bearer(token));
    expect((await all(t.mina)).status).toBe(409);
    expect((await all(t.ahmed)).status).toBe(403);
    await m.bookedMeeting(t, { startsIn: 3 * m.DAY });
    const booked = await m.book(t.mina, await m.slotFor(A.coordinator.email, { startsIn: 4 * m.DAY }));
    const res = await all(t.mina);
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('upcoming-meetings.ics');
    expect(res.text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    await api.post(`/api/meetings/${booked.body.data.id}/cancel`, t.mina, {});
    expect((await all(t.mina)).text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect((await all(t.coordinator)).status).toBe(409);
  });

  test('TC-588: a connected calendar reminds at the chosen times and follows changes and cancellation', async () => {
    await m.connectCalendar(A.ahmed.email);
    const { id } = await m.bookedMeeting(t);
    expect(google.calls[0].body.reminders.overrides.map((o) => o.minutes)).toEqual([1440, 60]);
    await prefs(t.ahmed, [15]);
    const update = google.calls.at(-1);
    expect(update.method).toBe('PATCH');
    expect(update.body.reminders.overrides).toEqual([{ method: 'popup', minutes: 15 }]);
    await api.post(`/api/meetings/${id}/cancel`, t.ahmed, {});
    expect(google.calls.at(-1).method).toBe('DELETE');
    expect((await model('Meeting').findById(id)).calendarEvents).toHaveLength(0);
  });

  test('TC-589: connecting adds the upcoming meetings and disconnecting removes them', async () => {
    const { id } = await m.bookedMeeting(t);
    await m.connectCalendar(A.ahmed.email);
    await service('meetingCalendarService').syncUserMeetings((await m.userOf(A.ahmed.email))._id);
    expect((await model('Meeting').findById(id)).calendarEvents).toHaveLength(1);
    expect((await api.post('/api/calendar/disconnect', t.ahmed, {})).status).toBe(200);
    expect((await model('Meeting').findById(id)).calendarEvents).toHaveLength(0);
    expect(google.calls.some((call) => call.method === 'DELETE')).toBe(true);
  });

  test('TC-597: the connection status counts the meetings in the calendar apart from the class events', async () => {
    await m.bookedMeeting(t);
    const url = (await api.get('/api/calendar/connect/google', t.ahmed)).body.data.authorizationUrl;
    const connected = await api.post('/api/calendar/connect', t.ahmed, { code: 'code', state: new URL(url).searchParams.get('state') });
    // The answer to connecting already counts the meeting it added.
    expect(connected.body.data).toMatchObject({ connected: true, meetingEventCount: 1, syncedEventCount: 0, lastSyncedAt: null });
    expect((await api.get('/api/calendar/status', t.ahmed)).body.data.meetingEventCount).toBe(1);
    // Mina has not connected, so none of hers is in a calendar.
    expect((await api.get('/api/calendar/status', t.mina)).body.data.meetingEventCount).toBe(0);
    await api.post('/api/calendar/disconnect', t.ahmed, {});
    expect((await api.get('/api/calendar/status', t.ahmed)).body.data.meetingEventCount).toBe(0);
  });
});
