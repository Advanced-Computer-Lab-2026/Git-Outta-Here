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
- `advisors[]`: `{ advisorId, name, email, ratings: { count, enough, criteria: { responsiveness, helpfulness, clarity, attitude }, overall }, measures: { assignedStudents, avgDaysToReview, schedulesSent, slotChangesPerStudent, reopened }, problemReports, flags: [{ code, value, label }], history: { reports, meetings } }`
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
all-advisor average; `MANY_SLOT_CHANGES` slot-change requests per student and `MANY_REOPENED` reopened schedules
per student, each at least 1.5 times the all-advisor average (compared at one decimal, so exactly 1.5 times counts);
`MANY_REPORTS` 2 or more problem reports made about the advisor in the term, reviewed or not. Each advisor's `measures` also has `reopenedPerStudent`, and
`allAdvisor` has `slotChangesPerStudent` and `reopenedPerStudent`. Flags are worked out on every
request, so they clear on their own.

### `GET /reports` (COORDINATOR), Req. 160
Query: `advisor`, `reviewed` (`true`/`false`), `term`. Newest first. Each row includes the
`student` (`{ id, studentId, name }`), the `advisor`, `category`, `description`, `reviewed`, `reviewedAt` and its `meetings` (`{ id, participantRole, status, scheduledAt, requestedAt }`; `requestedAt` is when the Coordinator asked for the meeting).

### `PATCH /reports/:id/reviewed` (COORDINATOR), Req. 160
Body `{ reviewed: boolean }` (default true). 404 if the report does not exist.

### `GET /advisors/:advisorId/history` (COORDINATOR), Req. 165
Returns `{ advisor, events }`, newest first. Meeting results are worked out live for the page; they are stored (and
the Coordinators notified) only by the background job below and the seed, so opening a history does not run the
check across every advisor. Event types:
- `FLAG`: `{ term, reasons: [{ code, value, label }] }` for every started term where the advisor needed attention
- `FEEDBACK`: a problem report with its student (the type keeps the model's name)
- `MEETING`: the meeting, its outcome and `improvement: [{ code, label, before, after, result, pending }]`

`result` is `IMPROVED`, `NO_CHANGE` or `WORSE`. Rating reasons (at least 3 ratings) and schedule measures are compared with the next term once its advising deadline has passed; the report count against the next term once it has ended.

### `GET /meetings` (COORDINATOR)
Query: `advisor`, `status`. Each meeting includes `participant`, `advisor`, `feedbackId` (the report) and `improvement`.

### `POST /meetings` (COORDINATOR), Req. 160
Body: `{ participantRole: 'ADVISOR' | 'STUDENT', feedbackId?, advisorId?, notes }`. `notes` is the reason the Coordinator writes, required (400 when empty, at most 500 characters); when the person picks a time it becomes the office hour meeting's `reason`. There is no time or mode: the
meeting is `AWAITING_TIME` until the person picks one of the Coordinator's open office hour times. The response adds
`openTimes`, the number of open times the Coordinator has now.
`feedbackId` is the report the meeting is about. A meeting with a student needs it and is with the student who sent
the report; the student is never met together with the advisor. An advisor meeting stores the advisor's current
flags (`flagsAtMeeting`) for Req. 165. Scheduling from a report marks it reviewed. The participant gets a
`COORDINATOR_MEETING` notification (`REQUESTED`) asking them to choose a time.
400 for a missing role or a student meeting without a report; 404 for an unknown report or advisor; 409 when an open
request with the same person about the same report or advisor exists.

### `PATCH /meetings/:id/outcome` (COORDINATOR), Req. 161
Body `{ outcome }`. A `SCHEDULED` meeting whose time has passed: saves the outcome and sets `COMPLETED`. A `COMPLETED`
meeting: edits the outcome (stays completed; the person gets "Meeting outcome updated").

---

## Advisor or advising student

### `GET /meetings/mine` (ADVISOR, STUDENT), Req. 161
The caller's meetings: waiting for a time first, then newest first. Each has `officeMeetingId` once booked.

### `GET /meetings/:id/times` (ADVISOR, STUDENT), Req. 161
`{ timezone, slots }`: the Coordinator's open office hour times that neither side has a meeting at (same shape as `GET /api/meetings/slots/available`;
online only when the Coordinator connected Google Calendar). 409 once a time was picked; 404 if not the caller's.

### `POST /meetings/:id/time` (ADVISOR, STUDENT), Req. 161
Body `{ slotId, mode: 'in_person' | 'online' }`. Books the time as an office hour meeting with the Coordinator
(`meetingService.book`, same checks: open time, offered mode, no clash) and sets `SCHEDULED` with `scheduledAt`,
`mode`, `meetingLink` and `officeMeetingId`. The Coordinators get `COORDINATOR_MEETING` (`TIME_PICKED`). 409 if a time
was already picked or the time was taken.

Statuses are `AWAITING_TIME`, `SCHEDULED` and `COMPLETED`. Changes made in Office Hours are copied back before every
list: a moved meeting moves here, and a cancelled one goes back to `AWAITING_TIME`.

---

## Background job
`server.js` runs `evaluateImprovements()` 30 seconds after start and every 6 hours (not in tests). A meeting whose
improvement check is complete is stored once, and the Coordinators get one `ADVISOR_FEEDBACK` notification
(`metadata.event: 'IMPROVEMENT_RESULT'`).

## Google Meet links for online meetings

A Coordinator meeting is booked as an office hour meeting, so its Google Meet link comes from the office hours code
(`meetingCalendarService`), from the Coordinator's connected Google Calendar (`/coordinator/calendar`). Online times
are offered only while that calendar is connected. The link is copied onto the Coordinator meeting as `meetingLink`.
There is no separate Meet code, no `linkWarning` and no link backfill any more.
