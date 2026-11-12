# Academic Probation & Standing

This section covers the end-of-term evaluation of academic probation and the
Req. 118 warning email sent to an advising student who remains on probation for
two consecutive semesters.

## Requirement

> **Req. 118** — As an Advising Student, I should receive a warning email after
> remaining on probation for two consecutive semesters. The email is sent to the
> student's GUC email after the second consecutive probation semester. It warns
> that if the student does not leave probation in the following semester, the
> student may be exposed to termination from the university.
>
> > **Interpretation used:** the warning fires on the
> 2nd consecutive probation term *and on every consecutive probation term after
> that*, until the student returns to good academic standing. Each term with
> `streak >= 2` produces a fresh email + in-app notification, deduped per
> channel by `probationWarning.email.lastTermOrdinal` and
> `probationWarning.notification.lastTermOrdinal`. Re-evaluating a term never
> re-sends; the next probation term fires again.

## Trigger model

There is no semester-close UI in this project, so the server triggers evaluation
itself:

| Trigger | Detail |
|---|---|
| Boot | `server.js` calls `probationService.startScheduler()` inside the `NODE_ENV !== 'test'` block. |
| First pass | `setTimeout` 30 seconds after boot (lets Mongo connect first). |
| Recurring | `setInterval` every 6 hours. |
| Selection | `AcademicTerm.find({ termEnd: { $lte: now }, probationEvaluatedAt: null })`. |

`runDueEvaluations` iterates in `termEnd` order and **stops at the first term
that did not stamp**. With per-term warnings, a newer term evaluated against an
incomplete ledger could compute the wrong streak and skip a warning, so we
retry from the earliest un-stamped term on the next tick.

## Related Files

### 1. Routes
#### `routes/probationRoutes.js` (Req. 118)
Mounted at `/api/probation` in `server.js`. Both routes require `authMiddleware`
followed by `roleMiddleware(['COORDINATOR', 'ADMINISTRATOR'])`.

| Method | Path | Handler |
|---|---|---|
| `POST` | `/evaluate` | `probationController.evaluate` |
| `GET` | `/status` | `probationController.getStatus` |

### 2. Controllers
#### `controllers/probationController.js`

- `resolveTerm({ termId, termName })`
  - **Input**: `termId` (string, optional), `termName` (string, optional).
  - **Logic**: `termId` takes precedence (validated with `mongoose.isValidObjectId`);
    otherwise the name is matched case-insensitively with an escaped exact regex;
    otherwise the newest `status: 'ACTIVE'` term is returned.
  - **Returns**: `{ term }`, `{ badRequest }`, or `{ notFound: true }`.
- `evaluate(req, res, next)`
  - **Input**: optional `req.body.termId`, `req.body.term`, `req.body.dryRun`.
  - **Logic**: Resolves the term, calls `probationService.evaluateTerm`, and
    returns its summary. `dryRun` accepts `true` or the string `"true"`.
  - **Returns**: `200` with the evaluation summary; `400` for an invalid id or
    unparsable term name; `404` when no term matches.
- `getStatus(req, res, next)`
  - **Logic**: Loads all terms and all active advising students (with `user` and
    `advisor.user` populated). For each student currently on `PROBATION`, computes
    the streak against the newest ledger ordinal using
    `probationService.computeProbationStreak`.
  - **Returns**: `{ now, terms[], pendingTerms[], probationStudents[] }`.

### 3. Services
#### `services/probationService.js` (Req. 118)

- `parseTermOrdinal(termName)`
  - **Input**: term name such as `"Winter 2026"`.
  - **Logic**: Matches `^(Winter|Spring|Summer)\s+(\d{4})$` and returns
    `year * 3 + seasonIndex` with `Spring=0`, `Summer=1`, `Winter=2`. This matches
    the seeded dates (Spring 2026 → Summer 2026 → Winter 2026 → Spring 2027), so
    consecutive terms always differ by exactly 1.
  - **Returns**: `Spring 2026 = 6078`, `Summer 2026 = 6079`, `Winter 2026 = 6080`,
    `Spring 2027 = 6081`; `null` for an invalid name.
- `termNameFromOrdinal(ordinal)`
  - **Input**: an ordinal.
  - **Returns**: the inverse name (`6081` → `"Spring 2027"`), or `null`.
- `computeProbationStreak(history, currentOrdinal)`
  - **Input**: `academicStandingHistory` array and the ordinal being evaluated.
  - **Logic**: Builds an ordinal → standing map, then walks backwards one ordinal
    at a time while the standing is `PROBATION`. A gap (missing ordinal) or a
    `GOOD_ACADEMIC_STANDING` term stops the walk.
  - **Returns**: `{ streak, streakStartOrdinal }`. `streakStartOrdinal` is the
    ordinal of the streak's first probation term (its identity) or `null`.
- `upsertHistoryEntry(history, entry)`
  - **Logic**: Removes any entry with the same `termOrdinal`, appends the new one,
    and keeps the array sorted by ordinal. Guarantees one row per term.
- `isChannelDue(probationWarning, channel, termOrdinal)`
  - **Input**: `probationWarning` sub-doc, channel name (`'email'` or
    `'notification'`), and the ordinal being evaluated.
  - **Logic**: Returns `true` when
    `probationWarning[channel].lastTermOrdinal` is unset or is `< termOrdinal`.
    Used per channel so email and notification retry independently after a
    partial failure, and each new probation term fires again (interpretation B).
  - **Returns**: `boolean`.
- `isSameHistoryEntry(existing, entry)`
  - **Logic**: True when standing, GPA and term name already match, so re-running a
    term does not churn `recordedAt`.
- `evaluateStudent({ student, term, termOrdinal, dryRun })`
  - **Input**: lean Student (user + advisor populated), AcademicTerm, ordinal,
    `dryRun` flag.
  - **Logic**:
    1. Reads `student.academicStanding` and `student.gpa` as **input**; it never
       writes `academicStanding` back.
    2. Upserts the term entry into `academicStandingHistory`.
        3. Computes the streak and per-channel due flags:
       `needsEmail = streak >= 2 && isChannelDue(warning, 'email', ordinal)`,
       same for `notification`. `warningDue = needsEmail || needsNotification`.
    4. On `dryRun`, returns the computation without writing.
    5. Otherwise persists the ledger (skipped when unchanged), then attempts the
       email (if `needsEmail`). On success advances
       `probationWarning.email.lastTermOrdinal`; on failure records a
       **retryable** error and leaves the pointer untouched. A missing
       `User.email` records a **permanent** error (does not block stamping).
    6. If `needsNotification`, always attempts the in-app bell — independently
       of the email outcome — and advances
       `probationWarning.notification.lastTermOrdinal` on success.
  - **Returns**: `{ studentId, email, fullName, standing, gpa, streak,
    streakStartOrdinal, warningDue, warningSent, notificationCreated, error }`.
- `evaluateTerm({ term, dryRun })`
  - **Logic**: Loads `{ studentType: 'ADVISING', enrollmentStatus: 'ACTIVE' }`
    students only (normal students are excluded by requirement), evaluates each
    one, aggregates counters, then stamps the term with `probationEvaluatedAt`
    and `probationEvaluatedCount`.
  - **Failure rule**: the term is stamped only when no student has a
    **retryable** failure (email delivery failed, bell dispatch threw).
    **Permanent** failures (e.g. `User.email` missing) are surfaced in
    `permanentFailures` but do **not** block stamping — a single bad row must
    not pin the scheduler on the same term forever. A re-run preserves the
    original timestamp and never lowers the warning count.
  - **Returns**: `{ term, dryRun, stamped, evaluatedAt, evaluated,
    probationCount, warningsDue, warningsSent, notificationsCreated,
    retryableFailures, permanentFailures, failures, students[] }`.
- `runDueEvaluations({ now })`
  - **Logic**: Finds finished, unstamped terms ordered by `termEnd`, evaluates each
    one, and logs (without throwing) any per-term failure.
  - **Returns**: an array of `evaluateTerm` summaries.
- `startScheduler()` / `stopScheduler()`
  - **Logic**: Installs the 30-second kickoff and the 6-hour interval, both
    `unref()`ed; `startScheduler` is a no-op when `NODE_ENV === 'test'` or when the
    scheduler is already running.

### 4. Models
#### `models/Student.js`
- `academicStandingHistory[]`: `{ term, termName, termOrdinal, standing, gpa,
  recordedAt }`. One entry per term, upserted by `termOrdinal`.
- `probationWarning`: per-channel, per-term delivery pointers.
  - `email: { lastTermOrdinal, lastSentAt, lastTerm, lastTermName }`
  - `notification: { lastTermOrdinal, lastSentAt }`
  - `streakStartOrdinal` (informational)

  Each channel's `lastTermOrdinal` advances only after that channel succeeds,
  so a partial failure (email ok, bell down) retries just the failed channel,
  and each new consecutive probation term fires again (interpretation B).
- `academicStanding` itself remains the single source of current standing and is
  not modified by this feature.

#### `models/AcademicTerm.js`
- `probationEvaluatedAt` (Date, default `null`): scheduler idempotency key.
- `probationEvaluatedCount` (Number, default `0`): warnings sent for that term.

### 5. Email and notifications
#### `services/emailService.js`
- `render(params)` (new): pure text composition, extracted from `execute`, so every
  template's subject/body can be unit-tested without sending mail.
- `execute({ template, email, name, token, extra })`: the new optional `extra`
  object carries template-specific data. The `PROBATION_WARNING` case renders:
  - Subject `Academic probation warning — <term>`.
  - Body: second consecutive probation semester, the GPA (when present), the next
    term in which good standing must be restored, the termination warning, and the
    advisor's name when assigned.
- The existing console fallback (no Gmail credentials) still prints the email and
  returns `{ success: true, messageId: 'console-fallback' }`.

#### `utils/notificationEvents.js`
- `TYPE.PROBATION_WARNING = 'PROBATION_WARNING'`
- `EVENT.WARNING = 'WARNING'`
- `TYPE_AUDIENCE[PROBATION_WARNING] = ['ADVISING']` — normal students never receive it.

#### `services/notificationTemplates.js`
- `probationWarning({ term, nextTerm, gpa, advisorName })` → `{ type:
  PROBATION_WARNING, metadata: { event: WARNING, term, nextTerm, gpa,
  advisorName } }`. Title: “You have been on academic probation for two
  consecutive semesters”. The message mirrors the requirement's termination
  warning and never contains another student's identity.

### 6. Middleware / wiring
- `middleware/authMiddleware.js`: standard JWT verification (`req.user = { id, email, role }`).
- `middleware/roleMiddleware.js`: `role(['COORDINATOR', 'ADMINISTRATOR'])` on both routes.
- `server.js`: mounts `/api/probation` and starts the scheduler in the
  `NODE_ENV !== 'test'` block.

## Seed data

`seed/data/advisingStudents.json` gives
`sara.hassan@student.guc.edu.eg` one prior probation term:

```json
"academicStandingHistory": [
  { "termName": "Summer 2026", "termOrdinal": 6079, "standing": "PROBATION", "gpa": 3.85 }
]
```

`seed.js` passes the array through (`academicStandingHistory: s.academicStandingHistory || []`).
Evaluating `Winter 2026` (`6080`) therefore yields a streak of 2 and sends the
warning immediately, without waiting for a real semester end.

## Demo / verification flow

1. Log in as a coordinator/admin.
2. `POST /api/probation/evaluate { "term": "Winter 2026", "dryRun": true }` —
   `warningsDue: 1` for `64-10002` (Sara).
3. `POST /api/probation/evaluate { "term": "Winter 2026" }` — `warningsSent: 1`,
   `notificationsCreated: 1`, term stamped.
4. Log in as `sara.hassan@student.guc.edu.eg` and open the bell: one
   `PROBATION_WARNING` notification; clicking it opens `/student/profile`.
5. Re-run step 3 — `warningsDue: 0`, `warningsSent: 0` (idempotent for the
   same term), and `GET /api/probation/status` still reports
   `probationEvaluatedCount: 1`.
6. Create a **later** finished term (e.g. `Spring 2027`) with a past `termEnd`,
   leave Sara on `PROBATION`, and evaluate it. `warningsDue: 1,
   warningsSent: 1` fires again and the copy reads *"third consecutive
   semester on probation"*. This is the difference from interpretation (A),
   where the same streak never warned again.
7. To repeat the demo, reset the evaluation with
   `node seed/helping-scripts/reset_probation_demo.js` (optionally
   `--term "Winter 2026" --email sara.hassan@student.guc.edu.eg`). It removes
   that term's ledger entry, the per-channel warning pointers, the
   `PROBATION_WARNING` notification, and clears the term's evaluation stamp,
   leaving the seeded `Summer 2026` entry untouched.
