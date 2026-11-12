const http = require('http');
const assert = require('assert');
const path = require('path');

/**
 * Req. 118 — warning email after two consecutive semesters on probation.
 *
 * Requirement interpretation (B): the warning fires for the 2nd consecutive
 * probation term AND for every consecutive probation term after that, until
 * the student returns to good standing. Part A verifies the per-channel
 * dedup logic and the copy for the 2nd, 3rd, ... consecutive term.
 *
 * Part B exercises the HTTP contract of /api/probation. It only uses
 * `dryRun: true`, so it never sends mail. Export COORDINATOR_TOKEN before
 * running it (see docs/testing/README.md).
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
  console.log('Part A: term ordinals, streak math and copy\n');

  const probation = require(path.join(SERVER_ROOT, 'services', 'probationService.js'));
  const templates = require(path.join(SERVER_ROOT, 'services', 'notificationTemplates.js'));
  const events = require(path.join(SERVER_ROOT, 'utils', 'notificationEvents.js'));
  const emailService = require(path.join(SERVER_ROOT, 'services', 'emailService.js'));

  const { TYPE, EVENT, TYPE_AUDIENCE } = events;

  // ── term ordinals ─────────────────────────────────────────────────────────
  check('parseTermOrdinal maps seasons in calendar order', () => {
    assert.strictEqual(probation.parseTermOrdinal('Spring 2026'), 2026 * 3 + 0);
    assert.strictEqual(probation.parseTermOrdinal('Summer 2026'), 2026 * 3 + 1);
    assert.strictEqual(probation.parseTermOrdinal('Winter 2026'), 2026 * 3 + 2);
    assert.strictEqual(probation.parseTermOrdinal('Spring 2027'), 2027 * 3 + 0);
  });

  check('consecutive terms differ by exactly 1', () => {
    const sequence = ['Spring 2026', 'Summer 2026', 'Winter 2026', 'Spring 2027'];
    const ordinals = sequence.map(probation.parseTermOrdinal);
    for (let i = 1; i < ordinals.length; i += 1) {
      assert.strictEqual(ordinals[i] - ordinals[i - 1], 1);
    }
  });

  check('parseTermOrdinal accepts mixed case and rejects junk', () => {
    assert.strictEqual(
      probation.parseTermOrdinal('winter 2026'),
      probation.parseTermOrdinal('Winter 2026')
    );
    assert.strictEqual(probation.parseTermOrdinal('Fall 2026'), null);
    assert.strictEqual(probation.parseTermOrdinal('Winter 26'), null);
    assert.strictEqual(probation.parseTermOrdinal(undefined), null);
  });

  check('termNameFromOrdinal inverts parseTermOrdinal', () => {
    for (const name of ['Spring 2026', 'Summer 2026', 'Winter 2026', 'Spring 2027']) {
      assert.strictEqual(
        probation.termNameFromOrdinal(probation.parseTermOrdinal(name)),
        name
      );
    }
    assert.strictEqual(probation.termNameFromOrdinal(null), null);
  });

  // ── streak math ───────────────────────────────────────────────────────────
  const entry = (termOrdinal, standing) => ({ termOrdinal, standing });

  check('two consecutive probation terms make a streak of 2', () => {
    const history = [entry(6079, 'PROBATION'), entry(6080, 'PROBATION')];
    const { streak, streakStartOrdinal } = probation.computeProbationStreak(history, 6080);
    assert.strictEqual(streak, 2);
    assert.strictEqual(streakStartOrdinal, 6079);
  });

  check('a single probation term is not enough to warn', () => {
    const history = [entry(6079, 'GOOD_ACADEMIC_STANDING'), entry(6080, 'PROBATION')];
    const { streak, streakStartOrdinal } = probation.computeProbationStreak(history, 6080);
    assert.strictEqual(streak, 1);
    assert.strictEqual(streakStartOrdinal, 6080);
  });

  check('a gap in the ledger breaks the streak', () => {
    // 6078 probation, 6079 missing, 6080 probation -> not consecutive.
    const history = [entry(6078, 'PROBATION'), entry(6080, 'PROBATION')];
    const { streak } = probation.computeProbationStreak(history, 6080);
    assert.strictEqual(streak, 1);
  });

  check('three consecutive terms keep the original streak start', () => {
    const history = [
      entry(6078, 'PROBATION'),
      entry(6079, 'PROBATION'),
      entry(6080, 'PROBATION'),
    ];
    const { streak, streakStartOrdinal } = probation.computeProbationStreak(history, 6080);
    assert.strictEqual(streak, 3);
    assert.strictEqual(streakStartOrdinal, 6078);
  });

  check('an empty history yields no streak', () => {
    const { streak, streakStartOrdinal } = probation.computeProbationStreak([], 6080);
    assert.strictEqual(streak, 0);
    assert.strictEqual(streakStartOrdinal, null);
  });

  check('upsertHistoryEntry replaces the same term and stays sorted', () => {
    const history = [entry(6080, 'PROBATION'), entry(6079, 'PROBATION')];
    const next = probation.upsertHistoryEntry(history, entry(6080, 'GOOD_ACADEMIC_STANDING'));
    assert.strictEqual(next.length, 2);
    assert.deepStrictEqual(
      next.map((item) => [item.termOrdinal, item.standing]),
      [
        [6079, 'PROBATION'],
        [6080, 'GOOD_ACADEMIC_STANDING'],
      ]
    );
  });

  // ── per-channel, per-term de-duplication (interpretation B) ──────────────
  check('each channel warns once per term, then again for the next term', () => {
    // No prior warning → both channels due.
    assert.strictEqual(probation.isChannelDue(null, 'email', 6080), true);
    assert.strictEqual(probation.isChannelDue(null, 'notification', 6080), true);
    assert.strictEqual(probation.isChannelDue({}, 'email', 6080), true);

    // Email sent for 6080 → not due for 6080, but due for 6081.
    const warned6080 = { email: { lastTermOrdinal: 6080 } };
    assert.strictEqual(probation.isChannelDue(warned6080, 'email', 6080), false);
    assert.strictEqual(probation.isChannelDue(warned6080, 'email', 6081), true);
    // Notification channel is independent: still due for 6080.
    assert.strictEqual(probation.isChannelDue(warned6080, 'notification', 6080), true);

    // Both channels fired for 6080 → both due again for 6081 (per-term warning).
    const both = {
      email: { lastTermOrdinal: 6080 },
      notification: { lastTermOrdinal: 6080 },
    };
    assert.strictEqual(probation.isChannelDue(both, 'email', 6081), true);
    assert.strictEqual(probation.isChannelDue(both, 'notification', 6081), true);

    // Pointer for a LATER term than the one being evaluated → not due (defensive).
    assert.strictEqual(
      probation.isChannelDue({ email: { lastTermOrdinal: 6090 } }, 'email', 6080),
      false
    );
  });

  // ── notification copy ─────────────────────────────────────────────────────
  const warning = templates.probationWarning({
    term: 'Winter 2026',
    nextTerm: 'Spring 2027',
    gpa: 3.85,
    advisorName: 'Mariam Fahmy',
    streak: 2,
  });

  check('probation warning uses PROBATION_WARNING / WARNING', () => {
    assert.strictEqual(warning.type, TYPE.PROBATION_WARNING);
    assert.strictEqual(warning.metadata.event, EVENT.WARNING);
    assert.strictEqual(TYPE.PROBATION_WARNING, 'PROBATION_WARNING');
  });

  check('probation warning mentions the second term and the next term', () => {
    assert.match(warning.message, /Winter 2026/);
    assert.match(warning.message, /second consecutive semester/);
    assert.match(warning.message, /Spring 2027/);
  });

  check('probation warning states the termination risk', () => {
    assert.match(warning.message, /termination from the university/i);
  });

  check('probation warning names the advisor but no other student', () => {
    assert.match(warning.message, /Mariam Fahmy/);
    assert.doesNotMatch(warning.message, /\d{2}-\d{5}/);
  });

  check('probation warning is advising-only in the audience map', () => {
    assert.deepStrictEqual(TYPE_AUDIENCE[TYPE.PROBATION_WARNING], ['ADVISING']);
    assert.ok(!TYPE_AUDIENCE[TYPE.PROBATION_WARNING].includes('NORMAL'));
  });

  check('third consecutive term produces a distinct notification and email', () => {
    const thirdNotice = templates.probationWarning({
      term: 'Spring 2027',
      nextTerm: 'Summer 2027',
      gpa: 3.85,
      advisorName: 'Mariam Fahmy',
      streak: 3,
    });
    assert.match(thirdNotice.message, /third consecutive semester on probation/);
    assert.match(thirdNotice.title, /3 consecutive semesters/);

    const thirdEmail = emailService.render({
      template: 'PROBATION_WARNING',
      email: 'sara.hassan@student.guc.edu.eg',
      name: 'Sara Hassan Ibrahim',
      extra: {
        term: 'Spring 2027',
        nextTerm: 'Summer 2027',
        gpa: 3.85,
        advisorName: 'Mariam Fahmy',
        streak: 3,
      },
    });
    assert.match(thirdEmail.body, /third consecutive semester on probation/);
  });

  // ── email copy (rendered, never sent) ─────────────────────────────────────
  const rendered = emailService.render({
    template: 'PROBATION_WARNING',
    email: 'sara.hassan@student.guc.edu.eg',
    name: 'Sara Hassan Ibrahim',
    extra: {
      term: 'Winter 2026',
      nextTerm: 'Spring 2027',
      gpa: 3.85,
      advisorName: 'Mariam Fahmy',
      streak: 2,
    },
  });

  check('email subject names the probation term', () => {
    assert.match(rendered.subject, /Academic probation warning/);
    assert.match(rendered.subject, /Winter 2026/);
  });

  check('email body carries the requirement wording', () => {
    assert.match(rendered.body, /Sara Hassan Ibrahim/);
    assert.match(rendered.body, /second consecutive semester on probation/);
    assert.match(rendered.body, /Spring 2027/);
    assert.match(rendered.body, /termination from the university/);
    assert.match(rendered.body, /Mariam Fahmy/);
  });

  check('email body formats the GPA and ignores a missing one', () => {
    assert.match(rendered.body, /3\.85/);
    const withoutGpa = emailService.render({
      template: 'PROBATION_WARNING',
      email: 'x@student.guc.edu.eg',
      name: 'X',
      extra: { term: 'Winter 2026', nextTerm: 'Spring 2027', gpa: null },
    });
    assert.doesNotMatch(withoutGpa.body, /recorded GPA/);
  });

  if (process.argv.includes('--show-email')) {
    console.log('\n──────── PROBATION_WARNING email preview ────────');
    console.log('To:      sara.hassan@student.guc.edu.eg');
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

  await checkAsync('unauthenticated evaluation is rejected', async () => {
    const res = await request('/api/probation/evaluate', 'POST', {});
    assert.strictEqual(res.status, 401);
  });

  await checkAsync('dry-run evaluates the active term without writing', async () => {
    const res = await request(
      '/api/probation/evaluate',
      'POST',
      { dryRun: true },
      token
    );
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.dryRun, true);
    assert.ok(res.body.data.term.name);
    assert.strictEqual(res.body.data.stamped, false);
    assert.strictEqual(typeof res.body.data.evaluated, 'number');
    assert.ok(res.body.data.evaluated >= 1, 'expected advising students to be evaluated');
  });

  await checkAsync('dry-run is idempotent', async () => {
    const first = await request('/api/probation/evaluate', 'POST', { dryRun: true }, token);
    const second = await request('/api/probation/evaluate', 'POST', { dryRun: true }, token);
    assert.strictEqual(first.body.data.warningsDue, second.body.data.warningsDue);
    assert.strictEqual(first.body.data.evaluated, second.body.data.evaluated);
  });

  await checkAsync('an unknown term name returns 404', async () => {
    const res = await request(
      '/api/probation/evaluate',
      'POST',
      { term: 'Winter 1999', dryRun: true },
      token
    );
    assert.strictEqual(res.status, 404);
  });

  await checkAsync('GET /api/probation/status lists terms and probation students', async () => {
    const res = await request('/api/probation/status', 'GET', null, token);
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body.data.terms));
    assert.ok(Array.isArray(res.body.data.probationStudents));
    for (const student of res.body.data.probationStudents) {
      assert.ok(student.studentId);
      assert.strictEqual(typeof student.streak, 'number');
    }
  });
}

(async () => {
  console.log('Req. 118 — probation warning email\n');
  testPure();
  await testHttpContract();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
})();