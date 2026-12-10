# Advisor Ratings and Reports API (Reqs. 158-165)

Base path: `/api/advisor-feedback`. Every route needs a JWT (`authMiddleware`) and the role shown.
Responses use the shared envelope `{ success, message, data }`. Service errors return their status code with
`{ success: false, message }`.

Code: `server/routes/advisorFeedbackRoutes.js`, `server/controllers/advisorFeedbackController.js`,
`server/services/advisorFeedbackService.js`. Models: `AdvisorRating`, `AdvisorFeedback` (problem reports),
`CoordinatorMeeting`.

There is no positive feedback, no flag on a report and no way to propose another meeting time. The model keeps the
name `AdvisorFeedback`; every entry has `kind: 'PROBLEM'`, and every query filters on it, so entries of another kind
left in an older database are never returned.

---

## Advising student

### `GET /mine` (STUDENT)
The student's own state for the page.

Returns `{ advisor: { id, name } | null, term: { name, advisingDeadline } | null, rating: { open, closedReason, submittedAt }, reports: [{ id, category, description, createdAt, term }] }`.
`rating.open` is true while the active term's advising deadline has not passed and the student has an advisor.

### `POST /ratings` (STUDENT), Req. 158
Body: `{ responsiveness, helpfulness, clarity, attitude, comment? }`. Each score is an integer 1-5; the comment is at most 1000 characters.

| Status | When |
|---|---|
| 201 | Saved. Returns `{ id, term, submittedAt }`. |
| 400 | No advisor, no active term, the advising deadline has passed, a score is missing or out of range, or the comment is too long. |
| 409 | The student already rated their advisor for this term. A rating cannot be changed. |

The rating is stored against the student so it is once per term (unique index `{ student, term }`), but no
Coordinator endpoint ever returns the student with a rating.

### `POST /reports` (STUDENT), Req. 159
Body: `{ category, description }`. `category` is `UNRESPONSIVE`, `DISRESPECTFUL`, `INCORRECT_ADVICE` or `OTHER`.
Description required, at most 2000 characters.

201 returns `{ id, category, description, createdAt }`. All Coordinators get an `ADVISOR_FEEDBACK`
notification (`metadata.event: 'SUBMITTED'`). 400 for a missing advisor, category or description.

---

## Coordinator

### `GET /dashboard` (COORDINATOR), Reqs. 162-164
Query: `term` (term name, default the active term), `advisor` (Advisor id).

Returns:
- `term`: `{ id, name, termStart, termEnd }`
- `advisors[]`: `{ advisorId, name, email, ratings: { count, enough, criteria: { responsiveness, helpfulness, clarity, attitude }, overall }, measures: { assignedStudents, avgDaysToReview, schedulesSent, slotChangesPerStudent, reopened }, unreviewedProblems, flags: [{ code, value, label }], history: { reports, meetings } }`
- `allAdvisor`: `{ criteria, overall, advisorsCounted, avgDaysToReview }`, averaged over advisors with at least 3 ratings
- `terms[]`, `trend[]`: `{ term, allAdvisor, advisors: { [advisorId]: overall } }` for every term that has ratings
- `comments[]`: `{ id, advisorId, advisorName, term, comment, createdAt }`, with no student

`history` holds all-time counts of reports and meetings for the Advisor History list.

Averages are rounded to one decimal. An advisor with fewer than 3 ratings has `enough: false` and is left out of
the all-advisor average and of the rating flags.

**Measures (Req. 163).** Days to send a schedule run from the student's `currentAdvisorAssignedAt`, or the term
start if that is later, to `DraftSchedule.sentForReviewAt` (stamped the first time a draft reaches Ready for
Student Review). Unsent schedules are not counted. Slot changes per student and reopened schedules are counted for
the term.

**Needs attention flags (Req. 164).** Automatic, on advisors (not on reports). `LOW_OVERALL` overall below 3;
`LOW_<CRITERION>` a criterion below 2.5 (both need 3 ratings); `SLOW_SCHEDULES` days to send at least 1.5 times the
all-advisor average; `UNREVIEWED_PROBLEMS` 2 or more problem reports not reviewed. Flags are worked out on every
request, so they clear on their own.

### `GET /reports` (COORDINATOR), Req. 160
Query: `advisor`, `reviewed` (`true`/`false`), `term`. Newest first. Each row includes the
`student` (`{ id, studentId, name }`), the `advisor`, `category`, `description`, `reviewed`, `reviewedAt` and its `meetings`.

### `PATCH /reports/:id/reviewed` (COORDINATOR), Req. 160
Body `{ reviewed: boolean }` (default true). 404 if the report does not exist.

### `GET /advisors/:advisorId/history` (COORDINATOR), Req. 165
Runs the improvement check first, then returns `{ advisor, events }`, newest first. Event types:
- `FLAG`: `{ term, reasons: [{ code, value, label }] }` for every started term where the advisor needed attention
- `FEEDBACK`: a problem report with its student (the type keeps the model's name)
- `MEETING`: the meeting, its outcome and `improvement: [{ code, label, before, after, result, pending }]`

`result` is `IMPROVED`, `NO_CHANGE` or `WORSE`. Rating reasons are compared once the next term has at least 3
ratings; the other reasons at the end of the meeting's term.

### `GET /meetings` (COORDINATOR)
Query: `advisor`, `status`. Each meeting includes `participant`, `advisor`, `feedbackId` (the report) and `improvement`.

### `POST /meetings` (COORDINATOR), Req. 160
Body: `{ participantRole: 'ADVISOR' | 'STUDENT', feedbackId?, advisorId?, scheduledAt, mode: 'IN_PERSON' | 'ONLINE', notes? }`.
`feedbackId` is the report the meeting is about. A meeting with a student needs it and is with the student who sent
the report; the student is never met together with the advisor. An advisor meeting stores the advisor's current
flags (`flagsAtMeeting`) for Req. 165. Scheduling from a report marks it reviewed. The participant gets a
`COORDINATOR_MEETING` notification asking them to accept.
400 for a past time, a missing mode or role, or a student meeting without a report; 404 for an unknown report or advisor.

### `PATCH /meetings/:id/outcome` (COORDINATOR), Req. 161
Body `{ outcome }`. Only a `CONFIRMED` meeting whose time has passed. Sets `COMPLETED`.

---

## Advisor or advising student

### `GET /meetings/mine` (ADVISOR, STUDENT), Req. 161
The caller's meetings, newest first.

### `PATCH /meetings/:id/accept` (ADVISOR, STUDENT), Req. 161
Only while `PENDING`. Sets `CONFIRMED` and notifies the Coordinators. Accepting is the only answer: a meeting
cannot be declined and another time cannot be proposed. 404 if the meeting is not the caller's.

Statuses are `PENDING`, `CONFIRMED` and `COMPLETED`. A meeting stored as `TIME_PROPOSED` by an older version is
shown as `PENDING` and can still be accepted.

---

## Background job
`server.js` runs `evaluateImprovements()` 30 seconds after start and every 6 hours (not in tests). A meeting whose
improvement check is complete is stored once, and the Coordinators get one `ADVISOR_FEEDBACK` notification
(`metadata.event: 'IMPROVEMENT_RESULT'`).

## Google Meet links for online meetings

Uses the same Google Calendar connection as office hour meetings (Reqs. 150, 151): the Coordinator connects Google Calendar once on `/coordinator/calendar` (`/api/calendar/connect`, redirect `/student/calendar/callback`). No extra routes or redirect URIs.

`POST /meetings` with `mode: "ONLINE"` creates an event in the Coordinator's calendar with a Meet request (`calendarService.saveEvent`, `conferenceDataVersion=1`, `sendUpdates=none`) and the participant as a guest, and saves `meetingLink`. Without a connected calendar, or if Google fails, the meeting is still created and the response has `linkWarning`. Every meeting view includes `meetingLink`; the participant's notification includes it too.

Meetings scheduled before the calendar was connected: `GET /meetings` and `GET /advisors/:advisorId/history` first run `backfillMeetLinks(coordinatorUserId)`. It gives every upcoming online meeting that is not completed and has no `meetingLink` a calendar event and a link, and sends the participant a `COORDINATOR_MEETING` notification (`metadata.event: "LINK_ADDED"`). It does nothing without a connected calendar, and a meeting Google refuses is not retried for ten minutes.
