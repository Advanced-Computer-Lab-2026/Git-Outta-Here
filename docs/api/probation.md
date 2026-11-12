# Probation Warning API (Req. 118)

End-of-term evaluation of academic probation, and the warning email/notification
sent to an advising student who remains on probation for two consecutive
semesters.

## General Information
- **Base URL**: `/api/probation`
- **Auth Header**: Required (`Authorization: Bearer <JWT>`)
- **Roles**: `COORDINATOR`, `ADMINISTRATOR`

## When does evaluation run?

The server evaluates a term automatically, without any HTTP request, once
`AcademicTerm.termEnd` has passed:

- `server.js` calls `probationService.startScheduler()` on boot.
- The scheduler runs 30 seconds after boot, then every **6 hours**.
- It selects every term where `termEnd <= now` **and** `probationEvaluatedAt` is
  `null`, evaluates it, then stamps the term. A term is therefore processed
  exactly once, even across server restarts.

These endpoints expose the same code path for manual re-runs, demos and tests.
They are **idempotent**: re-evaluating a term never sends a second warning for
the same probation streak, and never duplicates the in-app notification.

---

## Endpoints

### 1. `POST /evaluate`

Records the standing of every active advising student for a term and sends the
warning email to students whose streak reaches two consecutive probation terms.

**Request body** (all fields optional):

| Field | Type | Description |
|---|---|---|
| `termId` | ObjectId | Evaluate this term by id. Takes precedence over `term`. |
| `term` | string | Evaluate by name, e.g. `"Winter 2026"` (case-insensitive). |
| `dryRun` | boolean | Compute only — no ledger writes, no email, no bell, no term stamp. |

With neither `termId` nor `term`, the currently `ACTIVE` term is used.

```json
{ "term": "Winter 2026", "dryRun": true }
```

**Logic**

1. Resolve the term (`termId` → `term` → active term). Unknown term → `404`.
2. Load every `studentType: 'ADVISING'`, `enrollmentStatus: 'ACTIVE'` student
   with `user` and `advisor.user` populated. Normal students are never emailed.
3. Convert the term name to a calendar ordinal
   (`year * 3 + seasonIndex`, `Spring=0`, `Summer=1`, `Winter=2`), so
   consecutive terms differ by exactly 1.
4. Upsert one `academicStandingHistory` entry for that term, using the student's
   current `academicStanding` and `gpa` as input. `academicStanding` itself is
   **never modified** — evaluating a past term must not regress current standing.
5. Walk the ledger backwards from the evaluated term while the standing is
   `PROBATION`. A missing term or a good-standing term breaks the streak.
6. When the streak reaches `>= 2` and that streak has not been warned yet
   (`probationWarning.streakStartOrdinal` differs), send the email first, then
   stamp `probationWarning` and create the in-app notification. If the email
   fails, nothing is stamped and no notification is created, so the next run
   retries.
7. Stamp the term (`probationEvaluatedAt`, `probationEvaluatedCount`) only when
   no student failed. A failed email leaves the term eligible for retry.

**Response** `200 OK`:

```json
{
  "success": true,
  "message": "Probation evaluation completed",
  "data": {
    "term": {
      "id": "6abf8000c872370a0ea11700",
      "name": "Winter 2026",
      "termEnd": "2027-01-12T00:00:00.000Z",
      "termOrdinal": 6080
    },
    "dryRun": false,
    "stamped": true,
    "evaluatedAt": "2026-11-12T13:25:56.493Z",
    "evaluated": 12,
    "probationCount": 3,
    "warningsDue": 1,
    "warningsSent": 1,
    "notificationsCreated": 1,
    "failures": 0,
    "students": [
      {
        "studentId": "64-10002",
        "email": "sara.hassan@student.guc.edu.eg",
        "fullName": "Sara Hassan Ibrahim",
        "standing": "PROBATION",
        "gpa": 3.85,
        "streak": 2,
        "streakStartOrdinal": 6079,
        "warningDue": true,
        "warningSent": true,
        "notificationCreated": true,
        "error": null
      }
    ]
  }
}
```

A second evaluation of the same term returns `warningsDue: 0`,
`warningsSent: 0`, and `stamped: true` (the original timestamp is preserved).

**Errors**

| Status | Meaning |
|---|---|
| `400` | `termId` is not a valid ObjectId, or the stored term name cannot be parsed. |
| `401` | Missing or invalid JWT. |
| `403` | Caller is not a `COORDINATOR` or `ADMINISTRATOR`. |
| `404` | No term matches the selector. |

---

### 2. `GET /status`

Observability for coordinators: which terms have been evaluated, which finished
terms are still pending, and the current probation streak of every active
advising student.

**Response** `200 OK`:

```json
{
  "success": true,
  "message": "Probation status fetched",
  "data": {
    "now": "2026-11-12T13:25:56.000Z",
    "terms": [
      {
        "id": "6abf8000c872370a0ea11700",
        "name": "Winter 2026",
        "status": "ACTIVE",
        "termEnd": "2027-01-12T00:00:00.000Z",
        "probationEvaluatedAt": "2026-11-12T13:25:56.493Z",
        "probationEvaluatedCount": 1
      }
    ],
    "pendingTerms": [],
    "probationStudents": [
      {
        "studentId": "64-10002",
        "fullName": "Sara Hassan Ibrahim",
        "email": "sara.hassan@student.guc.edu.eg",
        "advisor": "Mariam Fahmy",
        "gpa": 3.85,
        "streak": 2,
        "streakStartOrdinal": 6079,
        "lastEvaluatedTerm": "Winter 2026",
        "warningSentAt": "2026-11-12T13:25:56.480Z",
        "warningTerm": "Winter 2026"
      }
    ]
  }
}
```

---

## Email and in-app copy

**Email** (`emailService.execute({ template: 'PROBATION_WARNING', ... })`)
- Subject: `Academic probation warning — <term>`
- Sent to the student's GUC email (`User.email`).
- States that this is the second consecutive probation semester, the next term
  in which the student must return to good academic standing, and that failing
  to do so may expose them to termination from the university.
- Names the student's advisor when one is assigned.

**In-app notification** (`PROBATION_WARNING / WARNING`)
- Title: `You have been on academic probation for two consecutive semesters`
- Delivered through the Req. 117 pipeline (bell badge + Socket.IO
  `notification:new`), advising students only.
- Clicking it opens `/student/profile`, which shows the current academic
  standing.

## Persistence

| Collection | Field | Purpose |
|---|---|---|
| `students` | `academicStandingHistory[]` | One entry per term (`term`, `termName`, `termOrdinal`, `standing`, `gpa`, `recordedAt`). Upserted, never duplicated. |
| `students` | `probationWarning` | `sentAt`, `term`, `termName`, `streakStartOrdinal`. The streak identity prevents repeat emails. |
| `academicterms` | `probationEvaluatedAt` | Scheduler idempotency key. |
| `academicterms` | `probationEvaluatedCount` | Number of warnings sent when the term was evaluated. |

## Seed data

`seed/data/advisingStudents.json` gives `sara.hassan@student.guc.edu.eg` a prior
`Summer 2026` probation entry (`termOrdinal: 6079`). Evaluating `Winter 2026`
(`6080`) therefore produces a streak of 2 immediately, which makes the feature
demoable without waiting for a real semester to end.
