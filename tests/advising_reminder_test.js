const http = require('http');
const assert = require('assert');
const path = require('path');

/**
 * Req. 121 — advising deadline reminders (mail + notification) before the
 * advising deadline for assigned schedules that remain open.
 *
 * Requirement interpretation: an advisor/coordinator should receive a reminder
 * before the term's advising deadline while the advising student still has an
 * assigned schedule that remains open (workflow not finalized at 'Processed').
 * Each reminder ships as a pair — an email (GUC inbox) and an in-app notification
 * (bell + Socket.IO) — exactly like the Req. 118 probation warning.
 *
 * Part A runs without a server or database: due-check math, open-schedule state,
 * the notification copy and the rendered email copy.
 *
 * Part B exercises the HTTP contract of POST /api/schedules/reminders/evaluate
 * (dry run only, so no mail is sent). Requires the server + database running and
 * a COORDINATOR_TOKEN exported (see docs/testing/README.md).
 */

const SERVER_ROOT = path.join(
  __dirname,
  '..',
  'university-advising-system',
  'server'
);

const PORT = Number(process.env.PORT || 5000);
const HOST = 'localhost';

function request(routePath, method = 'GET', body = null, token = null) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const req = http.request(
      { hostname: HOST, port: PORT, path: routePath, method, headers },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed = {};
          try {
            parsed = data ? JSON.parse(data) : {};
          } catch {
            parsed = { raw: data };
          }
          resolve({ status: res.statusCode, body: parsed, raw: data });
        });
      }
    );

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

let passed = 0;
let failed = 0;

function check(label, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${label}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${label}\n        ${err.message}`);
  }
}

async function checkAsync(label, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${label}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${label}\n        ${err.message}`);
  }
}

function testPure() {
  console.log('Part A: due-check math, open schedules and reminder copy\n');

  const service = require(path.join(SERVER_ROOT, 'services', 'advisingReminderService.js'));
  const templates = require(path.join(SERVER_ROOT, 'services', 'notificationTemplates.js'));
  const events = require(path.join(SERVER_ROOT, 'utils', 'notificationEvents.js'));
  const emailService = require(path.join(SERVER_ROOT, 'services', 'emailService.js'));

  const { TYPE, EVENT } = events;

  // ── due-check math ─────────────────────────────────────────────────────────
  check('reminder is due when the deadline is within the lead window', () => {
    const now = new Date('2026-11-12T09:00:00.000Z');
    const deadline = new Date('2026-11-15T23:59:59.000Z'); // 3.5 days away
    assert.strictEqual(service.isReminderDue({ advisingDeadline: deadline, now }), true);
  });

  check('reminder is not due when the deadline is beyond the lead window', () => {
    const now = new Date('2026-11-12T09:00:00.000Z');
    const deadline = new Date('2026-12-15T23:59:59.000Z'); // ~33 days away
    assert.strictEqual(service.isReminderDue({ advisingDeadline: deadline, now }), false);
  });

  check('reminder is not due once the advising deadline has passed', () => {
    const now = new Date('2026-11-12T09:00:00.000Z');
    const deadline = new Date('2026-11-10T23:59:59.000Z');
    assert.strictEqual(service.isReminderDue({ advisingDeadline: deadline, now }), false);
  });

  check('reminder rejects an invalid deadline', () => {
    assert.strictEqual(service.isReminderDue({ advisingDeadline: null, now: new Date() }), false);
    assert.strictEqual(service.isReminderDue({ advisingDeadline: 'not-a-date', now: new Date() }), false);
  });

  check('reminder honours a custom lead window', () => {
    const now = new Date('2026-11-12T09:00:00.000Z');
    const deadline = new Date('2026-11-20T23:59:59.000Z'); // 8.5 days away
    assert.strictEqual(service.isReminderDue({ advisingDeadline: deadline, now, leadDays: 10 }), true);
    assert.strictEqual(service.isReminderDue({ advisingDeadline: deadline, now, leadDays: 5 }), false);
  });

  // ── open-schedule state ────────────────────────────────────────────────────
  check('open advising workflows keep a reminder due', () => {
    assert.strictEqual(service.isScheduleOpen({ workflowStatus: 'Draft' }), true);
    assert.strictEqual(service.isScheduleOpen({ workflowStatus: 'Ready for Student Review' }), true);
    assert.strictEqual(service.isScheduleOpen({ workflowStatus: 'Ready to Process' }), true);
    assert.strictEqual(service.isScheduleOpen({ workflowStatus: 'Reopened' }), true);
    assert.strictEqual(service.isScheduleOpen({ workflowStatus: 'Change Request Pending' }), true);
  });

  check('a finalized advising schedule (Processed) is closed', () => {
    assert.strictEqual(service.isScheduleOpen({ workflowStatus: 'Processed' }), false);
  });

  check('a student without an advising workflow has no open schedule', () => {
    assert.strictEqual(service.isScheduleOpen({ workflowStatus: 'Not Started' }), false);
    assert.strictEqual(service.isScheduleOpen({}), false);
  });

  // ── per-channel, per-term de-duplication ────────────────────────────────────
  check('each channel waits for its own per-term pointer', () => {
    assert.strictEqual(service.isReminderChannelSent({ advisingReminder: {} }, 'email', 'Winter 2026'), false);
    assert.strictEqual(
      service.isReminderChannelSent(
        { advisingReminder: { email: { lastTerm: 'Winter 2026' } } },
        'email',
        'Winter 2026'
      ),
      true
    );
    assert.strictEqual(
      service.isReminderChannelSent(
        { advisingReminder: { email: { lastTerm: 'Winter 2026' } } },
        'email',
        'Spring 2026'
      ),
      false
    );
    assert.strictEqual(
      service.isReminderChannelSent(
        { advisingReminder: { notification: { lastTerm: 'Winter 2026' } } },
        'notification',
        'Winter 2026'
      ),
      true
    );
  });

  // ── notification copy ──────────────────────────────────────────────────────
  const reminder = templates.advisorDeadlineReminder({
    studentId: '64-12345',
    term: 'Winter 2026',
    advisorName: 'Mariam Fahmy',
    daysBefore: 7,
  });

  check('advisor deadline reminder uses ADVISOR_DEADLINE_REMINDER / REMINDER', () => {
    assert.strictEqual(reminder.type, TYPE.ADVISOR_DEADLINE_REMINDER);
    assert.strictEqual(reminder.type, 'ADVISOR_DEADLINE_REMINDER');
    assert.strictEqual(reminder.metadata.event, EVENT.REMINDER);
    assert.strictEqual(reminder.metadata.event, 'REMINDER');
  });

  check('advisor deadline reminder wording names the open schedule and term', () => {
    assert.match(reminder.title, /Advising deadline approaching/i);
    assert.match(reminder.message, /64-12345/);
    assert.match(reminder.message, /Winter 2026/);
    assert.match(reminder.message, /still has an open advising schedule/i);
    assert.match(reminder.message, /before it passes/i);
  });

  check('advisor deadline reminder metadata carries the reminder context', () => {
    assert.strictEqual(reminder.metadata.studentId, '64-12345');
    assert.strictEqual(reminder.metadata.term, 'Winter 2026');
    assert.strictEqual(reminder.metadata.advisorName, 'Mariam Fahmy');
    assert.strictEqual(reminder.metadata.daysBefore, 7);
  });

  // ── email copy (rendered, never sent) ───────────────────────────────────────
  const rendered = emailService.render({
    template: 'ADVISOR_DEADLINE_REMINDER',
    email: 'mariam.fahmy@advisor.guc.edu.eg',
    name: 'Mariam Fahmy',
    extra: {
      term: 'Winter 2026',
      studentId: '64-12345',
      advisorName: 'Mariam Fahmy',
      daysBefore: 7,
      advisingDeadline: new Date('2026-11-15T23:59:59.000Z'),
    },
  });

  check('advisor deadline reminder email subject names the term', () => {
    assert.match(rendered.subject, /Advising deadline reminder/);
    assert.match(rendered.subject, /Winter 2026/);
  });

  check('advisor deadline reminder email body carries the requirement wording', () => {
    assert.match(rendered.body, /Mariam Fahmy/);
    assert.match(rendered.body, /64-12345/);
    assert.match(rendered.body, /Winter 2026/);
    assert.match(rendered.body, /still open/i);
    assert.match(rendered.body, /before the deadline/i);
  });

  check('advisor deadline reminder email renders without a deadline', () => {
    const fallback = emailService.render({
      template: 'ADVISOR_DEADLINE_REMINDER',
      email: 'mariam.fahmy@advisor.guc.edu.eg',
      name: 'Mariam Fahmy',
      extra: { term: 'Winter 2026', studentId: '64-12345' },
    });
    assert.match(fallback.body, /the upcoming deadline/);
  });

  if (process.argv.includes('--show-email')) {
    console.log('\n──────── ADVISOR_DEADLINE_REMINDER email preview ────────');
    console.log('To:      mariam.fahmy@advisor.guc.edu.eg');
    console.log(`Subject: ${rendered.subject}`);
    console.log(`\n${rendered.body}`);
    console.log('─────────────────────────────────────────────────\n');
  }
}

async function testHttpContract() {
  console.log('\nPart B: HTTP contract (dry run only)\n');

  const token = process.env.COORDINATOR_TOKEN;
  if (!token) {
    console.log('  SKIP  COORDINATOR_TOKEN is not set (see docs/testing/README.md)');
    return;
  }

  await checkAsync('unauthenticated reminder evaluation is rejected', async () => {
    const res = await request('/api/schedules/reminders/evaluate', 'POST', {});
    assert.strictEqual(res.status, 401);
  });

  await checkAsync('dry-run evaluates an advising term without sending', async () => {
    const res = await request(
      '/api/schedules/reminders/evaluate',
      'POST',
      { term: 'Winter 2026', dryRun: true },
      token
    );
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.dryRun, true);
    assert.ok(res.body.data.term.name);
    assert.ok(Array.isArray(res.body.data.students));
  });

  await checkAsync('an unknown term name returns 404', async () => {
    const res = await request(
      '/api/schedules/reminders/evaluate',
      'POST',
      { term: 'Winter 1999', dryRun: true },
      token
    );
    assert.strictEqual(res.status, 404);
  });
}

(async () => {
  console.log('Req. 121 — advising deadline reminders (mail + notification)\n');
  testPure();
  await testHttpContract();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
})();
