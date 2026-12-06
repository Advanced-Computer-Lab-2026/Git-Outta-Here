// Requirement 116: third-party calendar synchronization (Google Calendar)
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5173/student/calendar/callback';
process.env.CALENDAR_TOKEN_SECRET = 'test-calendar-secret';

const { ACCOUNTS: A, model, service, util, api, connect, disconnect, tokenFor, request, getApp, bearer } = require('../../helpers');

let nadia; let sara; let advisor;
beforeAll(async () => {
  await connect();
  nadia = await tokenFor(A.nadia.email);
  sara = await tokenFor(A.sara.email);
  advisor = await tokenFor(A.advisorMina.email);
});
afterAll(disconnect);

describe('event building and .ics generation (no server needed)', () => {
  const { buildEventDescriptors, buildIcsCalendar } = require('../../../server/services/calendarService').__internals;
  const term = { name: 'Winter 2026', teachingStart: new Date('2026-09-05T00:00:00.000Z'), teachingEnd: new Date('2026-12-17T00:00:00.000Z') };
  const slots = [
    { courseCode: 'CSEN 101', courseName: 'Introduction to Computer Science', componentType: 'lecture', groupNumber: '1', day: 'Sunday', startTime: '08:15', endTime: '09:45', room: 'L101', instructor: 'Dr. Smith' },
    { courseCode: 'MATH 103', courseName: 'Mathematics III', componentType: 'lab', groupNumber: '2', day: 'Saturday', startTime: '10:00', endTime: '11:30', room: 'LAB3' },
    { courseCode: 'BROKEN', componentType: 'lecture', day: 'Friday', startTime: '99:99', endTime: '00:00', room: 'X' },
  ];
  const events = buildEventDescriptors(slots, term, 'Africa/Cairo');

  test('TC-203: one recurring event per valid slot; malformed slots are skipped', () => {
    expect(events).toHaveLength(2);
  });

  test('TC-203, TC-326: the recurrence covers the whole teaching period and times use the university timezone', () => {
    events.forEach((e) => expect(e.untilUtc).toBe('20261217T215959Z'));
    const lecture = events.find((e) => e.componentType === 'lecture');
    expect(lecture.start.timeZone).toBe('Africa/Cairo');
    expect(lecture.start.dateTime).toBe('2026-09-06T08:15:00');
    expect(lecture.startUtc).toBe('20260906T051500Z');
  });

  test('TC-203: each event carries course code and name, slot type, time, room and instructor', () => {
    const lecture = events.find((e) => e.componentType === 'lecture');
    expect(lecture.summary).toBe('CSEN 101 - Introduction to Computer Science (Lecture)');
    expect(lecture.description).toContain('Lecture (Group 1)');
    expect(lecture.description).toContain('Dr. Smith');
    expect(lecture.location).toBe('L101');
  });

  test('TC-203: the .ics export is a valid recurring calendar', () => {
    const ics = buildIcsCalendar(events, { timezone: 'Africa/Cairo', calendarName: 'Winter 2026 schedule' });
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) || []).length).toBe(2);
    expect(ics).toContain('X-WR-TIMEZONE:Africa/Cairo');
    expect(ics).toMatch(/RRULE:FREQ=WEEKLY;BYDAY=SU;UNTIL=20261217T215959Z/);
  });

  test('X-08: event times follow the Cairo UTC offset across a daylight-saving change', () => {
    const summer = buildEventDescriptors([slots[0]], { ...term, teachingStart: new Date('2026-07-01T00:00:00Z') }, 'Africa/Cairo')[0];
    const winter = buildEventDescriptors([slots[0]], { ...term, teachingStart: new Date('2026-12-01T00:00:00Z') }, 'Africa/Cairo')[0];
    expect(summer.startUtc.slice(9, 15)).not.toBe(winter.startUtc.slice(9, 15));
  });
});

describe('HTTP contract', () => {
  test('TC-203: unauthenticated requests are rejected and staff cannot synchronize or export a student schedule', async () => {
    expect((await api.get('/api/calendar/status')).status).toBe(401);
    expect((await api.post('/api/calendar/sync', advisor, {})).status).toBe(403);
    expect((await api.get('/api/calendar/export', advisor)).status).toBe(403);
  });

  test('TC-203, TC-204: status shows provider and connection state and never exposes tokens', async () => {
    const res = await api.get('/api/calendar/status', nadia);
    expect(res.status).toBe(200);
    expect(res.body.data.provider.id).toBe('google');
    expect(typeof res.body.data.connected).toBe('boolean');
    expect(res.body.data).toHaveProperty('schedulePreview');
    expect(JSON.stringify(res.body)).not.toMatch(/accessToken|refreshToken/);
  });

  test('TC-204: the connect URL uses OAuth consent and never asks for a calendar password', async () => {
    const res = await api.get('/api/calendar/connect/google', nadia);
    expect(res.status).toBe(200);
    const url = res.body.data.authorizationUrl;
    expect(url.startsWith('https://accounts.google.com/o/oauth2/v2/auth?')).toBe(true);
    expect(url).toContain('access_type=offline');
    expect(url).not.toMatch(/password/i);
    expect((await api.get('/api/calendar/connect/outlook', nadia)).status).toBe(400);
  });

  test('a forged OAuth state is rejected', async () => {
    const res = await api.post('/api/calendar/connect', nadia, { code: 'fake', state: 'not-a-real-state' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/invalid or has expired/i);
  });

  test('TC-203: the processed schedule can be downloaded as a valid .ics calendar', async () => {
    const res = await request(getApp()).get('/api/calendar/export').set(bearer(nadia));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/calendar/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename=".+\.ics"/);
    expect(res.text.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(res.text).toContain('BEGIN:VEVENT');
  });

  test('TC-327: a schedule that is not processed cannot be synchronised or exported', async () => {
    expect((await api.get('/api/calendar/export', sara)).status).toBe(404);
    await model('CalendarIntegration').create({ user: (await model('User').findOne({ email: A.sara.email }))._id, provider: 'google', status: 'CONNECTED', accessToken: util('tokenCrypto').encrypt('access'), refreshToken: util('tokenCrypto').encrypt('refresh'), tokenExpiresAt: new Date(Date.now() + 3600000) });
    const res = await api.post('/api/calendar/sync', sara, {});
    expect(res.status).toBe(404);
  });

  test('syncing without a connected calendar is refused', async () => {
    const res = await api.post('/api/calendar/sync', nadia, {});
    expect(res.status).toBe(409);
  });
});

describe('connected calendar', () => {
  let fetchSpy; let inserts;
  beforeAll(async () => {
    inserts = 0;
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url, options = {}) => {
      if (String(url).includes('/events') && (options.method || 'GET') === 'POST') inserts += 1;
      return { ok: true, status: 200, text: async () => JSON.stringify({ id: `evt-${Math.random()}`, email: 'student@gmail.com' }) };
    });
    const user = await model('User').findOne({ email: A.nadia.email });
    await model('CalendarIntegration').create({ user: user._id, provider: 'google', status: 'CONNECTED', accessToken: util('tokenCrypto').encrypt('access'), refreshToken: util('tokenCrypto').encrypt('refresh'), tokenExpiresAt: new Date(Date.now() + 3600000) });
  });
  afterAll(() => fetchSpy.mockRestore());

  test('TC-203: a sync creates one recurring event per slot of the processed schedule', async () => {
    const res = await api.post('/api/calendar/sync', nadia, {});
    expect(res.status).toBe(200);
    expect(inserts).toBeGreaterThan(0);
    const integration = await model('CalendarIntegration').findOne({ user: (await model('User').findOne({ email: A.nadia.email }))._id });
    expect(integration.syncedEvents.length).toBe(inserts);
  });

  test('TC-455: syncing twice does not leave duplicate events', async () => {
    await api.post('/api/calendar/sync', nadia, {});
    const integration = await model('CalendarIntegration').findOne({ user: (await model('User').findOne({ email: A.nadia.email }))._id });
    const slots = (await model('ProcessedSchedule').findOne({ student: (await model('Student').findOne({ studentId: '70-20001' }))._id })).slots.length;
    expect(integration.syncedEvents.length).toBeLessThanOrEqual(slots);
  });

  test('TC-454: disconnecting removes the stored tokens and a later sync is refused', async () => {
    const res = await api.post('/api/calendar/disconnect', nadia, {});
    expect(res.status).toBe(200);
    expect(await model('CalendarIntegration').countDocuments({ user: (await model('User').findOne({ email: A.nadia.email }))._id })).toBe(0);
    expect((await api.post('/api/calendar/sync', nadia, {})).status).toBe(409);
    expect(service('calendarService')).toBeTruthy();
  });
});
