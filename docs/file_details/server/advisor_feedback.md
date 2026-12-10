# Advisor Ratings and Reports (Reqs. 158-165)

Students rate their advisor and report problems; the Coordinator reviews the reports, meets the advisor or the
student, watches the Ratings page and sees whether an advisor who needed attention improved. There is no positive
feedback, no flag on a report and no way to propose another meeting time. Endpoint details are in
`docs/api/advisor_feedback.md`.

## Files

| File | Role |
|---|---|
| `models/AdvisorRating.js` | `student`, `advisor`, `term` (name), `responsiveness`, `helpfulness`, `clarity`, `attitude` (integers 1-5), `comment` (max 1000). Unique `{ student, term }`. |
| `models/AdvisorFeedback.js` | A problem report: `student`, `advisor`, `term`, `kind` (always `PROBLEM`), `category` (required), `description` (max 2000), `reviewed`, `reviewedAt`. Exports `FEEDBACK_KINDS`, `PROBLEM_CATEGORIES`. Queries filter on `kind: 'PROBLEM'`, so older entries of another kind are never returned. |
| `models/CoordinatorMeeting.js` | `participantRole` (`ADVISOR`/`STUDENT`), `participantUser`, `advisor`, `student`, `feedback` (the report), `term`, `scheduledAt`, `mode`, `notes`, `status` (`PENDING`, `CONFIRMED`, `COMPLETED`), `outcome`, `completedAt`, `createdBy`, `flagsAtMeeting`, `improvement`, `improvementNotifiedAt`. |
| `models/DraftSchedule.js` | New `sentForReviewAt`, stamped once by `advisingService.markScheduleReadyForReview` (Req. 163). |
| `services/advisorFeedbackService.js` | All logic (below). |
| `controllers/advisorFeedbackController.js` | Thin handlers; a service error with `statusCode` becomes that response. |
| `routes/advisorFeedbackRoutes.js` | Mounted at `/api/advisor-feedback` in `server.js`. |
| `server.js` | Runs `evaluateImprovements()` after 30 s and every 6 h outside tests. |

## Service logic

- **Rating window (Req. 158).** Open while the active term's `advisingDeadline` has not passed and the student has an advisor. One per term; a second is 409.
- **Averages (Req. 162).** Per advisor and term: each criterion and the overall (mean of the four), rounded to one decimal. `enough` needs at least 3 ratings (`MIN_RATINGS`). The all-advisor average is the mean of the advisors' own averages, counting only advisors with enough ratings.
- **Measures (Req. 163).** Assigned students (current advisor), average days from assignment (or term start, if later) to `sentForReviewAt`, slot-change requests per student, and reopened schedules from activity logs.
- **Needs attention flags (Req. 164).** Automatic, on advisors. `flagsFor()` returns `LOW_OVERALL` (< 3), `LOW_<CRITERION>` (< 2.5), `SLOW_SCHEDULES` (>= 1.5 x all-advisor days) and `UNREVIEWED_PROBLEMS` (>= 2). Nothing is stored, so flags clear on their own.
- **Meetings (Reqs. 160, 161).** A student meeting must come from that student's report and never includes the advisor. Scheduling marks the report reviewed and snapshots the advisor's flags. The participant can only accept (no decline, no other time); the outcome is recorded after a confirmed meeting has taken place. A meeting stored as `TIME_PROPOSED` by an older version is shown as `PENDING` and can still be accepted.
- **Improvement (Req. 165).** `improvementFor()` compares each snapshot flag: rating flags against the next term once it has 3 ratings, the others at the end of the meeting's term. `compare()` gives `IMPROVED`, `NO_CHANGE` or `WORSE` (lower is better for `SLOW_SCHEDULES` and `UNREVIEWED_PROBLEMS`). `evaluateImprovements()` stores finished results and notifies the Coordinators once.
- **History (Req. 165).** `advisorHistory()` lists flags per term, reports and meetings, newest first.

- **Meet link backfill.** `backfillMeetLinks(coordinatorUserId)` runs when the Coordinator lists meetings or opens an advisor history. It adds a Google Meet link to upcoming online meetings that have none (scheduled before the calendar was connected) and notifies the participant. Past and completed meetings are left alone; a refused meeting is retried after ten minutes.

## Notifications

| Type | Event | Who |
|---|---|---|
| `ADVISOR_FEEDBACK` | `SUBMITTED` | Coordinators, when a student sends a problem report |
| `COORDINATOR_MEETING` | `SCHEDULED`, `LINK_ADDED`, `COMPLETED` | The meeting participant |
| `COORDINATOR_MEETING` | `ACCEPTED` | Coordinators |
| `ADVISOR_FEEDBACK` | `IMPROVEMENT_RESULT` | Coordinators, once per meeting |

## Assumptions

- "Start of advising" is the term's `termStart`; terms have no separate advising-start date.
- Req. 165 refers to office-hour notes from Req. 151, which is not on main yet; only Coordinator meetings are listed.


## Dashboard: per-advisor history counts

`dashboard()` (`GET /dashboard`) also returns `history` on each advisor: `reports` and `meetings`. They are all-time counts, not filtered by term, and feed the Advisor History list.

## Google Meet links

- `models/CoordinatorMeeting.js`: `meetingLink` and `googleEventId`.
- `services/advisorFeedbackService.js`: `addMeetLink` uses `calendarService.openCalendar` and `saveEvent` (the office hours meeting code) to create the Coordinator's event with a Meet link and the participant as a guest; `scheduleMeeting` returns `linkWarning` when there is no link; `meetingView` returns `meetingLink`.
