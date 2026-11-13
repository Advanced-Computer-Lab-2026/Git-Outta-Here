const http = require('http');
const assert = require('assert');
const path = require('path');

/**
 * Req. 117 — student notifications for lifecycle events.
 * Req. 119 — advisor notifications for assignments and advisee slot-change
 * submissions/withdrawals.
 * Req. 120 — coordinator notifications for graduation-plan, exit-exam,
 * mandatory-removal and extra-hours action requests plus pending financial
 * reversals.
 * Req. 121 — advisor/coordinator reminders for assigned advising schedules that
 * remain open before the advising deadline (mail + notification).
 *
 * Part A runs without a server or database: it exercises the notification
 * templates (type, event, wording, privacy).
 *
 * Part B exercises the HTTP contract of GET /api/notifications (type/since/limit
 * filters, unreadCount, self-scoping). Export STUDENT_TOKEN before running it.
 */

const PORT = Number(process.env.PORT || 5000);
const HOST = 'localhost';

function request(routePath, method = 'GET', body = null, token = null) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const req = http.request({ hostname: HOST, port: PORT, path: routePath, method, headers }, (res) => {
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
    });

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

function testTemplates() {
  console.log('Part A: notification templates\n');

  const templates = require(path.join(
    __dirname,
    '..',
    'university-advising-system',
    'server',
    'services',
    'notificationTemplates.js'
  ));
  const { TYPE, EVENT } = require(path.join(
    __dirname,
    '..',
    'university-advising-system',
    'server',
    'utils',
    'notificationEvents.js'
  ));
  const { TYPE_AUDIENCE } = require(path.join(
    __dirname,
    '..',
    'university-advising-system',
    'server',
    'utils',
    'notificationEvents.js'
  ));
  const notificationService = require(path.join(
    __dirname,
    '..',
    'university-advising-system',
    'server',
    'services',
    'notificationService.js'
  ));

  check('coordinator dispatcher exists as an internal service helper', () => {
    assert.strictEqual(typeof notificationService.notifyCoordinators, 'function');
  });

  check('mandatory-removal type targets advising students and all money types stay open', () => {
    assert.deepStrictEqual(TYPE_AUDIENCE[TYPE.MANDATORY_REMOVAL], ['ADVISING']);
    assert.ok(TYPE_AUDIENCE[TYPE.REFUND].includes('NORMAL'));
    assert.ok(TYPE_AUDIENCE[TYPE.REFUND].includes('ADVISING'));
  });

  const swapOpen = templates.swapRequestOpened({
    requesterGroup: '3',
    desiredGroups: ['5', '6'],
    term: 'Winter 2026',
  });
  check('swap open uses SWAP_REQUEST / OPEN', () => {
    assert.strictEqual(swapOpen.type, TYPE.SWAP_REQUEST);
    assert.strictEqual(swapOpen.metadata.event, EVENT.OPEN);
    assert.match(swapOpen.message, /group 3/);
    assert.match(swapOpen.message, /groups 5 or 6/);
  });

  const swapMatch = templates.swapRequestAvailable({
    requesterGroup: '3',
    desiredGroups: ['5'],
    term: 'Winter 2026',
  });
  check('swap match never leaks a student identity', () => {
    assert.match(swapMatch.message, /A student in group 3/);
    assert.doesNotMatch(swapMatch.message, /\d{2}-\d{5}/);
  });

  const approved = templates.slotChangeApproved({
    courseCode: 'CSEN 101',
    componentType: 'lecture',
    slot: { day: 'Monday', startTime: '10:00', endTime: '11:30', room: 'C7' },
  });
  check('approved slot change includes the new slot', () => {
    assert.strictEqual(approved.type, TYPE.SLOT_CHANGE);
    assert.strictEqual(approved.metadata.event, EVENT.APPROVED);
    assert.match(approved.message, /CSEN 101/);
    assert.match(approved.message, /Monday 10:00-11:30, room C7/);
  });

  const rejected = templates.slotChangeRejected({
    courseCode: 'CSEN 101',
    componentType: 'lab',
    note: 'No seats left.',
  });
  check('rejected slot change carries the note', () => {
    assert.strictEqual(rejected.metadata.event, EVENT.REJECTED);
    assert.match(rejected.message, /No seats left\./);
  });

  const advisorAssigned = templates.advisorAssignedStudent({ studentId: '64-12345' });
  check('advisor assignment uses ADVISOR_ASSIGNED / ASSIGNED', () => {
    assert.strictEqual(advisorAssigned.type, TYPE.ADVISOR_ASSIGNED);
    assert.strictEqual(advisorAssigned.metadata.event, EVENT.ASSIGNED);
    assert.match(advisorAssigned.message, /64-12345/);
  });

  const advisorSubmitted = templates.advisorSlotChangeSubmitted({
    studentId: '64-12345',
    courseCode: 'CSEN 101',
    componentType: 'lecture',
    currentGroup: '3',
  });
  const advisorWithdrawn = templates.advisorSlotChangeWithdrawn({
    studentId: '64-12345',
    courseCode: 'CSEN 101',
    componentType: 'lecture',
    currentGroup: '3',
  });
  check('advisor slot-change events use SLOT_CHANGE / SUBMITTED|WITHDRAWN', () => {
    assert.strictEqual(advisorSubmitted.type, TYPE.SLOT_CHANGE);
    assert.strictEqual(advisorSubmitted.metadata.event, EVENT.SUBMITTED);
    assert.strictEqual(advisorWithdrawn.type, TYPE.SLOT_CHANGE);
    assert.strictEqual(advisorWithdrawn.metadata.event, EVENT.WITHDRAWN);
    assert.match(advisorSubmitted.message, /CSEN 101/);
    assert.match(advisorWithdrawn.message, /withdrew/);
  });

  const coordinatorPlan = templates.coordinatorGraduationPlanSubmitted({
    studentId: '64-12345',
    advisorName: 'Dr. Maya',
    termCount: 3,
  });
  const coordinatorExitExam = templates.coordinatorExitExamSubmitted({
    studentId: '64-12345',
    advisorName: 'Dr. Maya',
    courseCode: 'CSEN 402',
  });
  const coordinatorRemoval = templates.coordinatorMandatoryRemovalSubmitted({
    studentId: '64-12345',
    advisorName: 'Dr. Maya',
    courseCode: 'CSEN 301',
  });
  const coordinatorExtraHours = templates.coordinatorExtraHoursSubmitted({
    studentId: '64-12345',
    advisorName: 'Dr. Maya',
    hours: 3,
  });
  check('coordinator action requests use domain types with SUBMITTED', () => {
    assert.strictEqual(coordinatorPlan.type, TYPE.GRADUATION_PLAN);
    assert.strictEqual(coordinatorPlan.metadata.event, EVENT.SUBMITTED);
    assert.strictEqual(coordinatorExitExam.type, TYPE.EXIT_EXAM);
    assert.strictEqual(coordinatorExitExam.metadata.event, EVENT.SUBMITTED);
    assert.strictEqual(coordinatorRemoval.type, TYPE.MANDATORY_REMOVAL);
    assert.strictEqual(coordinatorRemoval.metadata.event, EVENT.SUBMITTED);
    assert.strictEqual(coordinatorExtraHours.type, TYPE.EXTRA_HOURS);
    assert.strictEqual(coordinatorExtraHours.metadata.event, EVENT.SUBMITTED);
  });

  check('coordinator request copy names the course and the advisor', () => {
    assert.match(coordinatorExitExam.message, /CSEN 402/);
    assert.match(coordinatorRemoval.message, /CSEN 301/);
    assert.match(coordinatorPlan.message, /Dr\. Maya/);
    assert.match(coordinatorExtraHours.message, /3 extra credit hours/);
  });

  const reversalRequest = templates.coordinatorRefundReversalRequested({
    studentId: '64-12345',
    amount: 2400,
    settlementStatus: 'PAID',
  });
  const deferredReversalRequest = templates.coordinatorRefundReversalRequested({
    studentId: '64-12345',
    amount: 2400,
    settlementStatus: 'DEFERRED',
  });
  check('financial reversal uses REFUND / REVERSAL_REQUESTED', () => {
    assert.strictEqual(reversalRequest.type, TYPE.REFUND);
    assert.strictEqual(reversalRequest.metadata.event, EVENT.REVERSAL_REQUESTED);
    assert.match(reversalRequest.message, /EGP 2,400/);
    assert.match(reversalRequest.message, /Refund the paid amount/);
    assert.match(deferredReversalRequest.message, /Cancel the unpaid deferred charge/);
  });

  const advisorDeadline = templates.advisorDeadlineReminder({
    studentId: '64-12345',
    term: 'Winter 2026',
    advisorName: 'Dr. Maya',
    daysBefore: 7,
  });
  check('advisor deadline reminders use ADVISOR_DEADLINE_REMINDER / REMINDER', () => {
    assert.strictEqual(advisorDeadline.type, TYPE.ADVISOR_DEADLINE_REMINDER);
    assert.strictEqual(advisorDeadline.metadata.event, EVENT.REMINDER);
    assert.strictEqual(advisorDeadline.type, 'ADVISOR_DEADLINE_REMINDER');
    assert.strictEqual(advisorDeadline.metadata.event, 'REMINDER');
  });

  check('advisor deadline reminder nudges the advisor before the advising deadline', () => {
    assert.match(advisorDeadline.title, /Advising deadline approaching/i);
    assert.match(advisorDeadline.message, /64-12345/);
    assert.match(advisorDeadline.message, /Winter 2026/);
    assert.match(advisorDeadline.message, /still has an open advising schedule/i);
    assert.match(advisorDeadline.message, /before it passes/i);
  });

  const reopened = templates.scheduleReopened({ term: 'Winter 2026', reason: 'Timetable fix' });
  check('reopened schedule includes the reason', () => {
    assert.strictEqual(reopened.type, TYPE.SCHEDULE);
    assert.strictEqual(reopened.metadata.event, EVENT.REOPENED);
    assert.match(reopened.message, /Timetable fix/);
  });

  const wallet = templates.paymentCompleted({ amount: 2400, method: 'WALLET' });
  check('wallet payment formats the amount', () => {
    assert.strictEqual(wallet.type, TYPE.PAYMENT);
    assert.strictEqual(wallet.metadata.event, EVENT.PAID);
    assert.match(wallet.message, /EGP 2,400/);
    assert.match(wallet.message, /wallet/);
  });

  const gateway = templates.paymentCompleted({ amount: 800, method: 'GATEWAY', last4: '4242' });
  check('gateway payment shows only the last four digits', () => {
    assert.match(gateway.message, /card ending 4242/);
    assert.doesNotMatch(gateway.message, /424242424242/);
  });

  const deferred = templates.deferredChargeCreated({ amount: 1200, reference: 'DEF-1' });
  check('deferred charge uses DEFERRED_CHARGE / DEFERRED', () => {
    assert.strictEqual(deferred.type, TYPE.DEFERRED_CHARGE);
    assert.strictEqual(deferred.metadata.event, EVENT.DEFERRED);
    assert.match(deferred.message, /DEF-1/);
  });

  const refund = templates.refundProcessed({ amount: 1200, mode: 'WALLET_REFUND' });
  const cancelled = templates.refundProcessed({ amount: 1200, mode: 'DEFERRED_CANCEL' });
  check('refund and cancellation use distinct events', () => {
    assert.strictEqual(refund.metadata.event, EVENT.REFUNDED);
    assert.strictEqual(cancelled.metadata.event, EVENT.CANCELLED);
    assert.strictEqual(refund.type, TYPE.REFUND);
  });

  const planAccepted = templates.graduationPlanDecision({ status: 'ACCEPTED', note: 'Looks good' });
  const planRejected = templates.graduationPlanDecision({ status: 'REJECTED', note: 'Missing a course' });
  check('graduation decision dispatcher maps status to event', () => {
    assert.strictEqual(planAccepted.type, TYPE.GRADUATION_PLAN);
    assert.strictEqual(planAccepted.metadata.event, EVENT.ACCEPTED);
    assert.strictEqual(planRejected.metadata.event, EVENT.REJECTED);
    assert.match(planRejected.message, /Missing a course/);
  });

  check('every template exposes a title, message and event', () => {
    const all = [
      swapOpen, swapMatch, approved, rejected, reopened, wallet, gateway,
      deferred, refund, cancelled, planAccepted, planRejected,
      templates.exitExamApproved({ courseCode: 'CSEN 402' }),
      templates.exitExamRejected({ courseCode: 'CSEN 402', note: 'Not eligible' }),
      templates.scheduleReadyForReview({ term: 'Winter 2026' }),
      templates.scheduleProcessed({ term: 'Winter 2026' }),
      templates.extraHoursApproved({ hours: 3 }),
      templates.extraHoursRejected({ hours: 3, note: 'Over limit' }),
      templates.swapCompleted({ newGroup: '5', previousGroup: '3', term: 'Winter 2026' }),
      advisorAssigned, advisorSubmitted, advisorWithdrawn,
      advisorDeadline,
      coordinatorPlan, coordinatorExitExam, coordinatorRemoval,
      coordinatorExtraHours, reversalRequest, deferredReversalRequest,
    ];
    for (const template of all) {
      assert.ok(template.title && template.title.length > 0, 'title missing');
      assert.ok(template.message && template.message.length > 0, 'message missing');
      assert.ok(template.type, 'type missing');
      assert.ok(template.metadata?.event, 'event missing');
    }
  });
}

async function testHttpContract() {
  console.log('\nPart B: HTTP contract\n');

  const token = process.env.STUDENT_TOKEN;
  if (!token) {
    console.log('  SKIP  STUDENT_TOKEN is not set (see docs/testing/README.md)');
    return;
  }

  await checkAsync('unauthenticated requests are rejected', async () => {
    const res = await request('/api/notifications');
    assert.strictEqual(res.status, 401);
  });

  const all = await request('/api/notifications', 'GET', null, token);
  await checkAsync('GET /api/notifications returns notifications + unreadCount', async () => {
    assert.strictEqual(all.status, 200);
    assert.ok(Array.isArray(all.body.data.notifications));
    assert.strictEqual(typeof all.body.data.unreadCount, 'number');
  });

  await checkAsync('limit is applied', async () => {
    const res = await request('/api/notifications?limit=1', 'GET', null, token);
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.data.notifications.length <= 1);
  });

  await checkAsync('type filter is honoured', async () => {
    const res = await request('/api/notifications?type=SLOT_CHANGE', 'GET', null, token);
    assert.strictEqual(res.status, 200);
    for (const notification of res.body.data.notifications) {
      assert.strictEqual(notification.type, 'SLOT_CHANGE');
    }
  });

  await checkAsync('comma-separated type filter is honoured', async () => {
    const res = await request('/api/notifications?type=SLOT_CHANGE,SCHEDULE', 'GET', null, token);
    assert.strictEqual(res.status, 200);
    for (const notification of res.body.data.notifications) {
      assert.ok(['SLOT_CHANGE', 'SCHEDULE'].includes(notification.type));
    }
  });

  await checkAsync('since filter is honoured', async () => {
    const future = encodeURIComponent(new Date(Date.now() + 60_000).toISOString());
    const res = await request(`/api/notifications?since=${future}`, 'GET', null, token);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.notifications.length, 0);
  });

  const unread = (all.body.data?.notifications || []).find((notification) => !notification.isRead);
  if (unread) {
    await checkAsync('marking one notification read decrements unreadCount', async () => {
      const before = all.body.data.unreadCount;
      const res = await request(`/api/notifications/${unread._id}/read`, 'PATCH', null, token);
      assert.strictEqual(res.status, 200);

      const after = await request('/api/notifications', 'GET', null, token);
      assert.strictEqual(after.body.data.unreadCount, before - 1);
    });
  } else {
    console.log('  SKIP  mark-as-read (no unread notifications for this user)');
  }

  await checkAsync('mark-all is idempotent', async () => {
    const first = await request('/api/notifications/read-all', 'POST', null, token);
    const second = await request('/api/notifications/read-all', 'POST', null, token);
    assert.strictEqual(first.status, 200);
    assert.strictEqual(second.status, 200);
    assert.strictEqual(second.body.data.updated, 0);
  });
}

(async () => {
  console.log('Req. 117 / 119 / 120 / 121 — notification events\n');
  testTemplates();
  await testHttpContract();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
})();
