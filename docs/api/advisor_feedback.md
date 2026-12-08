# Advisor Feedback API (Reqs. 153-160)

Base path: `/api/advisor-feedback`. Every route needs a JWT (`authMiddleware`) and the role shown.
Responses use the shared envelope `{ success, message, data }`. Service errors return their status code with
`{ success: false, message }`.

Code: `server/routes/advisorFeedbackRoutes.js`, `server/controllers/advisorFeedbackController.js`,
`server/services/advisorFeedbackService.js`. Models: `AdvisorRating`, `AdvisorFeedback`, `CoordinatorMeeting`.

---

## Advising student

### `GET /mine` (STUDENT)
The student's own state for the page.

Returns `{ advisor: { id, name } | null, term: { name, advisingDeadline } | null, rating: { open, closedReason, submittedAt }, feedback: [{ id, kind, category, description, createdAt, term }] }`.
`rating.open` is true while the active term's advising deadline has not passed and the student has an advisor.

### `POST /ratings` (STUDENT), Req. 153
Body: `{ responsiveness, helpfulness, clarity, attitude, comment? }`. Each score is an integer 1-5; the comment is at most 1000 characters.

| Status | When |
|---|---|
| 201 | Saved. Returns `{ id, term, submittedAt }`. |
| 400 | No advisor, no active term, the advising deadline has passed, a score is missing or out of range, or the comment is too long. |
| 409 | The student already rated their advisor for this term. A rating cannot be changed. |

The rating is stored against the student so it is once per term (unique index `{ student, term }`), but no
Coordinator endpoint ever returns the student with a rating.

### `POST /feedback` (STUDENT), Req. 154
Body: `{ kind: 'POSITIVE' | 'PROBLEM', category?, description }`. `category` is required for a problem:
`UNRESPONSIVE`, `DISRESPECTFUL`, `INCORRECT_ADVICE` or `OTHER`. Description required, at most 2000 characters.

201 returns `{ id, kind, category, description, createdAt }`. All Coordinators get an `ADVISOR_FEEDBACK`
notification (`metadata.event: 'SUBMITTED'`). 400 for a missing advisor, kind, category or description.

---

## Coordinator

### `GET /dashboard` (COORDINATOR), Reqs. 157-159
Query: `term` (term name, default the active term), `advisor` (Advisor id).

Returns:
- `term`: `{ id, name, termStart, termEnd }`
- `advisors[]`: `{ advisorId, name, email, ratings: { count, enough, criteria: { responsiveness, helpfulness, clarity, attitude }, overall }, measures: { assignedStudents, avgDaysToReview, schedulesSent, slotChangesPerStudent, reopened }, unreviewedProblems, flags: [{ code, value, label }] }`
- `allAdvisor`: `{ criteria, overall, advisorsCounted, avgDaysToReview }`, averaged over advisors with at least 3 ratings
- `terms[]`, `trend[]`: `{ term, allAdvisor, advisors: { [advisorId]: overall } }` for every term that has ratings
- `comments[]`: `{ id, advisorId, advisorName, term, comment, createdAt }`, with no student

Averages are rounded to one decimal. An advisor with fewer than 3 ratings has `enough: false` and is left out of
the all-advisor average and of the rating flags.

**Measures (Req. 158).** Days to send a schedule run from the student's `currentAdvisorAssignedAt`, or the term
start if that is later, to `DraftSchedule.sentForReviewAt` (stamped the first time a draft reaches Ready for
Student Review). Unsent schedules are not counted. Slot changes per student and reopened schedules are counted for
the term.

**Flags (Req. 159).** `LOW_OVERALL` overall below 3; `LOW_<CRITERION>` a criterion below 2.5 (both need 3 ratings);
`SLOW_SCHEDULES` days to send at least 1.5 times the all-advisor average; `UNREVIEWED_PROBLEMS` 2 or more problem
reports not reviewed. Flags are worked out on every request, so they clear on their own.

### `GET /feedback` (COORDINATOR), Req. 155
Query: `advisor`, `kind`, `reviewed` (`true`/`false`), `term`. Newest first. Each row includes the
`student` (`{ id, studentId, name }`), the `advisor`, `reviewed`, `reviewedAt`, `flagged` and its `meetings`.

### `PATCH /feedback/:id/reviewed` and `PATCH /feedback/:id/flagged` (COORDINATOR)
Body `{ reviewed: boolean }` or `{ flagged: boolean }` (default true). 404 if the feedback does not exist.

### `GET /advisors/:advisorId/history` (COORDINATOR), Req. 160
Runs the improvement check first, then returns `{ advisor, events }`, newest first. Event types:
- `FLAG`: `{ term, reasons: [{ code, value, label }] }` for every started term where the advisor was flagged
- `FEEDBACK`: the feedback with its student
- `MEETING`: the meeting, its outcome and `improvement: [{ code, label, before, after, result, pending }]`

`result` is `IMPROVED`, `NO_CHANGE` or `WORSE`. Rating reasons are compared once the next term has at least 3
ratings; the other reasons at the end of the meeting's term.

### `GET /meetings` (COORDINATOR)
Query: `advisor`, `status`. Each meeting includes `participant`, `advisor`, `feedbackId` and `improvement`.

### `POST /meetings` (COORDINATOR), Req. 155
Body: `{ participantRole: 'ADVISOR' | 'STUDENT', feedbackId?, advisorId?, scheduledAt, mode: 'IN_PERSON' | 'ONLINE', notes? }`.
A meeting with a student needs `feedbackId` and is with the student who sent it; the student is never met
together with the advisor. An advisor meeting stores the advisor's current flags (`flagsAtMeeting`) for Req. 160.
Scheduling from feedback marks it reviewed. The participant gets a `COORDINATOR_MEETING` notification.
400 for a past time, a missing mode or role, or a student meeting without feedback; 404 for unknown feedback or advisor.

### `PATCH /meetings/:id/confirm-proposal` and `/reject-proposal` (COORDINATOR), Req. 156
Only for a meeting in `TIME_PROPOSED`. Confirm moves the meeting to the proposed time (`CONFIRMED`); reject keeps
the original time and sets it back to `PENDING`. The participant is notified.

### `PATCH /meetings/:id/outcome` (COORDINATOR), Req. 160
Body `{ outcome }`. Only a `CONFIRMED` meeting whose time has passed. Sets `COMPLETED`.

---

## Advisor or advising student

### `GET /meetings/mine` (ADVISOR, STUDENT), Req. 156
The caller's meetings, newest first.

### `PATCH /meetings/:id/accept` (ADVISOR, STUDENT)
Only while `PENDING`. Sets `CONFIRMED` and notifies the Coordinators.

### `PATCH /meetings/:id/propose` (ADVISOR, STUDENT)
Body `{ proposedAt }` (future). Only while `PENDING`. Sets `TIME_PROPOSED`. There is no decline.
404 if the meeting is not the caller's.

---

## Background job
`server.js` runs `evaluateImprovements()` 30 seconds after start and every 6 hours (not in tests). A meeting whose
improvement check is complete is stored once, and the Coordinators get one `ADVISOR_FEEDBACK` notification
(`metadata.event: 'IMPROVEMENT_RESULT'`).


`GET /dashboard`: each item in `advisors` also has `history: { reports, feedback, meetings }` (all-time).

## Google Meet links for online meetings

Uses the same Google Calendar connection as office hour meetings (Reqs. 150, 151): the Coordinator connects Google Calendar once on `/coordinator/calendar` (`/api/calendar/connect`, redirect `/student/calendar/callback`). No extra routes or redirect URIs.

`POST /meetings` with `mode: "ONLINE"` creates an event in the Coordinator's calendar with a Meet request (`calendarService.saveEvent`, `conferenceDataVersion=1`, `sendUpdates=none`) and the participant as a guest, and saves `meetingLink`. Without a connected calendar, or if Google fails, the meeting is still created and the response has `linkWarning`. Confirming a proposed time moves the same event. Every meeting view includes `meetingLink`; the participant's notification includes it too.

Meetings scheduled before the calendar was connected: `GET /meetings` and `GET /advisors/:advisorId/history` first run `backfillMeetLinks(coordinatorUserId)`. It gives every upcoming online meeting that is not completed and has no `meetingLink` a calendar event and a link, and sends the participant a `COORDINATOR_MEETING` notification (`metadata.event: "LINK_ADDED"`). It does nothing without a connected calendar, and a meeting Google refuses is not retried for ten minutes.
