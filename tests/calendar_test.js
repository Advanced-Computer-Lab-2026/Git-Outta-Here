const http = require('http');
const assert = require('assert');

/**
 * Req. 116 - third-party calendar synchronization.
 *
 * Part A runs without a server or database: it exercises the event builder and
 * the .ics generator directly (recurring events, teaching period, timezone,
 * event payload contents).
 *
 * Part B exercises the HTTP contract. Export STUDENT_TOKEN / ADVISOR_TOKEN
 * (see docs/testing/README.md) before running it.
 */

const PORT = Number(process.env.PORT || 5000);
const HOST = 'localhost';

function request(path, method = 'GET', body = null, token = null) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const req = http.request({ hostname: HOST, port: PORT, path, method, headers }, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        let parsed = {};
        try {
          parsed = data ? JSON.parse(data) : {};
        } catch {
          parsed = { raw: data };
        }
        resolve({ status: res.statusCode, headers: res.headers, body: parsed, raw: data });
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function testEventBuilding() {
  console.log('Part A: recurring event + .ics generation\n');

  const path = require('path');
  const servicePath = path.join(
    __dirname,
    '..',
    'university-advising-system',
    'server',
    'services',
    'calendarService.js'
  );
  const service = require(servicePath);
  const { buildEventDescriptors, buildIcsCalendar } = service.__internals;

  const term = {
    name: 'Winter 2026',
    teachingStart: new Date('2026-09-05T00:00:00.000Z'),
    teachingEnd: new Date('2026-12-17T00:00:00.000Z'),
  };

  const slots = [
    {
      courseCode: 'CSEN 101',
      courseName: 'Introduction to Computer Science',
      componentType: 'lecture',
      groupNumber: '1',
      day: 'Sunday',
      startTime: '08:15',
      endTime: '09:45',
      room: 'L101',
      instructor: 'Dr. Smith',
    },
    {
      courseCode: 'MATH 103',
      courseName: 'Mathematics III',
      componentType: 'lab',
      groupNumber: '2',
      day: 'Saturday',
      startTime: '10:00',
      endTime: '11:30',
      room: 'LAB3',
    },
    {
      // Malformed rows must be skipped, never crash the sync.
      courseCode: 'BROKEN',
      componentType: 'lecture',
      day: 'Friday',
      startTime: '99:99',
      endTime: '00:00',
      room: 'X',
    },
  ];

  const events = buildEventDescriptors(slots, term, 'Africa/Cairo');

  console.log('Test A1: one recurring event per valid slot...');
  assert.strictEqual(events.length, 2, 'Friday / malformed slots must be skipped');
  console.log('  Passed (2 events)');

  console.log('Test A2: recurring rule covers the whole teaching period...');
  events.forEach((event) => {
    assert.strictEqual(event.untilUtc, '20261217T215959Z', 'UNTIL must be the last teaching day in UTC');
  });
  console.log('  Passed');

  console.log('Test A3: times are expressed in the university timezone...');
  const lecture = events.find((event) => event.componentType === 'lecture');
  assert.strictEqual(lecture.start.timeZone, 'Africa/Cairo');
  assert.strictEqual(lecture.start.dateTime, '2026-09-06T08:15:00', 'first Sunday after teachingStart');
  assert.strictEqual(lecture.startUtc, '20260906T051500Z', 'Cairo is UTC+3 in September');
  console.log('  Passed');

  console.log('Test A4: event carries code, name, slot type, time, room and instructor...');
  assert.strictEqual(lecture.summary, 'CSEN 101 - Introduction to Computer Science (Lecture)');
  assert.ok(lecture.description.includes('Lecture (Group 1)'));
  assert.ok(lecture.description.includes('Dr. Smith'));
  assert.strictEqual(lecture.location, 'L101');
  assert.strictEqual(lecture.day, 'Sunday');
  assert.strictEqual(lecture.startTime, '08:15');
  console.log('  Passed');

  console.log('Test A5: .ics export is a valid recurring calendar...');
  const ics = buildIcsCalendar(events, {
    timezone: 'Africa/Cairo',
    calendarName: 'Winter 2026 schedule - 64-12345',
  });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR'));
  assert.ok(ics.trimEnd().endsWith('END:VCALENDAR'));
  assert.strictEqual((ics.match(/BEGIN:VEVENT/g) || []).length, 2, 'one VEVENT per weekly slot');
  assert.ok(ics.includes('X-WR-TIMEZONE:Africa/Cairo'));
  assert.ok(/RRULE:FREQ=WEEKLY;BYDAY=SU;UNTIL=20261217T215959Z/.test(ics));
  assert.ok(ics.includes('SUMMARY:CSEN 101 - Introduction to Computer Science (Lecture)'));
  assert.ok(ics.includes('LOCATION:L101'));
  console.log(`  Passed (${Buffer.byteLength(ics)} bytes)`);
}

async function testHttpContract() {
  console.log('\nPart B: HTTP contract\n');

  const STUDENT_TOKEN = process.env.STUDENT_TOKEN;
  const ADVISOR_TOKEN = process.env.ADVISOR_TOKEN;

  if (!STUDENT_TOKEN) {
    console.log('Skipped: STUDENT_TOKEN is not set. Run seed_profiles.js and export the tokens.');
    return;
  }

  console.log('Test B1: unauthenticated status request is rejected...');
  const anonymous = await request('/api/calendar/status');
  assert.strictEqual(anonymous.status, 401, 'JWT is required');
  console.log('  Passed');

  console.log('Test B2: staff cannot use the student calendar endpoints...');
  if (ADVISOR_TOKEN) {
    const advisor = await request('/api/calendar/status', 'GET', null, ADVISOR_TOKEN);
    assert.strictEqual(advisor.status, 403, 'Actors are Normal / Advising students only');
    console.log('  Passed');
  } else {
    console.log('  Skipped (ADVISOR_TOKEN not set)');
  }

  console.log('Test B3: status returns provider, connection state and schedule preview...');
  const status = await request('/api/calendar/status', 'GET', null, STUDENT_TOKEN);
  assert.strictEqual(status.status, 200, 'Should return 200');
  assert.ok(status.body.data.provider, 'provider info is required');
  assert.strictEqual(status.body.data.provider.id, 'google');
  assert.strictEqual(typeof status.body.data.connected, 'boolean');
  assert.ok('schedulePreview' in status.body.data, 'schedule preview is required');
  assert.ok(!('accessToken' in status.body.data), 'tokens must never be exposed');
  console.log(`  Passed (connected=${status.body.data.connected})`);

  console.log('Test B4: connect URL is generated only when OAuth is configured...');
  const connect = await request('/api/calendar/connect/google', 'GET', null, STUDENT_TOKEN);
  assert.ok([200, 503].includes(connect.status), 'Either a consent URL or a clear configuration error');
  if (connect.status === 200) {
    const url = connect.body.data.authorizationUrl;
    assert.ok(url.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));
    assert.ok(url.includes('access_type=offline'), 'offline access is required to sync later');
    assert.ok(!/password/i.test(url), 'a calendar password must never be requested');
  } else {
    assert.ok(/not configured/i.test(connect.body.message));
  }
  console.log(`  Passed (HTTP ${connect.status})`);

  console.log('Test B5: unsupported providers are rejected...');
  const outlook = await request('/api/calendar/connect/outlook', 'GET', null, STUDENT_TOKEN);
  assert.strictEqual(outlook.status, 400, 'Only Google Calendar is supported');
  console.log('  Passed');

  console.log('Test B6: a forged OAuth state is rejected...');
  const forged = await request(
    '/api/calendar/connect',
    'POST',
    { code: 'fake-code', state: 'not-a-real-state' },
    STUDENT_TOKEN
  );
  assert.strictEqual(forged.status, 400);
  assert.ok(/invalid or has expired/i.test(forged.body.message));
  console.log('  Passed');

  console.log('Test B7: syncing without a connected calendar is refused...');
  const sync = await request('/api/calendar/sync', 'POST', {}, STUDENT_TOKEN);
  assert.ok([409, 401].includes(sync.status), 'Must not attempt a sync without a connection');
  console.log(`  Passed (HTTP ${sync.status})`);

  console.log('Test B8: .ics export is served as a calendar download...');
  const exported = await request('/api/calendar/export', 'GET', null, STUDENT_TOKEN);
  if (exported.status === 200) {
    assert.ok(/text\/calendar/.test(exported.headers['content-type']));
    assert.ok(/attachment; filename=".+\.ics"/.test(exported.headers['content-disposition']));
    assert.ok(exported.raw.startsWith('BEGIN:VCALENDAR'));
    assert.ok(exported.raw.includes('BEGIN:VEVENT'));
    console.log('  Passed');
  } else {
    // The seeded schedule may still be a draft, or reference a term with no teaching dates.
    assert.strictEqual(exported.status, 409);
    assert.ok(
      /processed schedule|academic term/i.test(exported.body.message),
      `Unexpected 409 message: ${exported.body.message}`
    );
    console.log(`  Skipped (${exported.body.message})`);
  }
}

(async () => {
  console.log('Starting Requirement 116 (Third-Party Calendar Synchronization) Tests...\n');
  try {
    testEventBuilding();
    await testHttpContract();
    console.log('\nAll Requirement 116 checks completed.');
  } catch (err) {
    console.error('\nTest failed:', err.message);
    process.exit(1);
  }
})();
