# Advisor Feedback (Reqs. 153-160)

Students rate and give feedback on their advisor; the Coordinator reviews it, meets the advisor or the student,
watches the Ratings page and sees whether a flagged advisor improved. Endpoint details are in
`docs/api/advisor_feedback.md`.

## Files

| File | Role |
|---|---|
| `models/AdvisorRating.js` | `student`, `advisor`, `term` (name), `responsiveness`, `helpfulness`, `clarity`, `attitude` (integers 1-5), `comment` (max 1000). Unique `{ student, term }`. |
| `models/AdvisorFeedback.js` | `student`, `advisor`, `term`, `kind` (`POSITIVE`/`PROBLEM`), `category`, `description` (max 2000), `reviewed`, `reviewedAt`, `flagged`. Exports `FEEDBACK_KINDS`, `PROBLEM_CATEGORIES`. |
| `models/CoordinatorMeeting.js` | `participantRole` (`ADVISOR`/`STUDENT`), `participantUser`, `advisor`, `student`, `feedback`, `term`, `scheduledAt`, `mode`, `notes`, `status` (`PENDING`, `TIME_PROPOSED`, `CONFIRMED`, `COMPLETED`), `proposedAt`, `outcome`, `completedAt`, `createdBy`, `flagsAtMeeting`, `improvement`, `improvementNotifiedAt`. |
| `models/DraftSchedule.js` | New `sentForReviewAt`, stamped once by `advisingService.markScheduleReadyForReview` (Req. 158). |
| `services/advisorFeedbackService.js` | All logic (below). |
| `controllers/advisorFeedbackController.js` | Thin handlers; a service error with `statusCode` becomes that response. |
| `routes/advisorFeedbackRoutes.js` | Mounted at `/api/advisor-feedback` in `server.js`. |
| `server.js` | Runs `evaluateImprovements()` after 30 s and every 6 h outside tests. |

## Service logic

- **Rating window (Req. 153).** Open while the active term's `advisingDeadline` has not passed and the student has an advisor. One per term; a second is 409.
- **Averages (Req. 157).** Per advisor and term: each criterion and the overall (mean of the four), rounded to one decimal. `enough` needs at least 3 ratings (`MIN_RATINGS`). The all-advisor average is the mean of the advisors' own averages, counting only advisors with enough ratings.
- **Measures (Req. 158).** Assigned students (current advisor), average days from assignment (or term start, if later) to `sentForReviewAt`, slot-change requests per student, and reopened schedules from activity logs.
- **Flags (Req. 159).** `flagsFor()` returns `LOW_OVERALL` (< 3), `LOW_<CRITERION>` (< 2.5), `SLOW_SCHEDULES` (>= 1.5 x all-advisor days) and `UNREVIEWED_PROBLEMS` (>= 2). Nothing is stored, so flags clear on their own.
- **Meetings (Reqs. 155, 156).** A student meeting must come from that student's feedback and never includes the advisor. Scheduling marks the feedback reviewed and snapshots the advisor's flags. The participant accepts or proposes a time (no decline); the Coordinator confirms or rejects the proposal; the outcome is recorded after a confirmed meeting has taken place.
- **Improvement (Req. 160).** `improvementFor()` compares each snapshot flag: rating flags against the next term once it has 3 ratings, the others at the end of the meeting's term. `compare()` gives `IMPROVED`, `NO_CHANGE` or `WORSE` (lower is better for `SLOW_SCHEDULES` and `UNREVIEWED_PROBLEMS`). `evaluateImprovements()` stores finished results and notifies the Coordinators once.
- **History (Req. 160).** `advisorHistory()` lists flags per term, feedback and meetings, newest first.

- **Meet link backfill.** `backfillMeetLinks(coordinatorUserId)` runs when the Coordinator lists meetings or opens an advisor history. It adds a Google Meet link to upcoming online meetings that have none (scheduled before the calendar was connected) and notifies the participant. Past and completed meetings are left alone; a refused meeting is retried after ten minutes.

## Notifications

| Type | Event | Who |
|---|---|---|
| `ADVISOR_FEEDBACK` | `SUBMITTED` | Coordinators, when a student sends feedback |
| `COORDINATOR_MEETING` | `SCHEDULED`, `TIME_CONFIRMED`, `TIME_REJECTED`, `COMPLETED` | The meeting participant |
| `COORDINATOR_MEETING` | `ACCEPTED`, `TIME_PROPOSED` | Coordinators |
| `ADVISOR_FEEDBACK` | `IMPROVEMENT_RESULT` | Coordinators, once per meeting |

## Assumptions

- "Start of advising" is the term's `termStart`; terms have no separate advising-start date.
- Req. 160 refers to office-hour notes from Req. 151, which is not on main yet; only Coordinator meetings are listed.


## Dashboard: per-advisor history counts

`dashboard()` (`GET /dashboard`) also returns `history` on each advisor: `reports`, `feedback` and `meetings`. They are all-time counts, not filtered by term, and feed the Advisor History list.

## Google Meet links

- `models/CoordinatorMeeting.js`: `meetingLink` and `googleEventId`.
- `services/advisorFeedbackService.js`: `addMeetLink` uses `calendarService.openCalendar` and `saveEvent` (the office hours meeting code) to create the Coordinator's event with a Meet link and the participant as a guest; `scheduleMeeting` returns `linkWarning` when there is no link; `answerProposal` moves the event when a new time is confirmed; `meetingView` returns `meetingLink`.
