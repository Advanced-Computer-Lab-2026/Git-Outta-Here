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
| `models/CoordinatorMeeting.js` | `participantRole` (`ADVISOR`/`STUDENT`), `participantUser`, `advisor`, `student`, `feedback` (the report), `term`, `scheduledAt` and `mode` (copied from the booked office hour meeting, empty until then), `officeMeeting` (the booked `Meeting`), `meetingLink`, `notes`, `status` (`AWAITING_TIME`, `SCHEDULED`, `COMPLETED`), `outcome`, `completedAt`, `createdBy`, `flagsAtMeeting`, `improvement`, `improvementNotifiedAt`. |
| `models/DraftSchedule.js` | New `sentForReviewAt`, stamped once by `advisingService.markScheduleReadyForReview` (Req. 163). |
| `services/advisorFeedbackService.js` | All logic (below). |
| `controllers/advisorFeedbackController.js` | Thin handlers; a service error with `statusCode` becomes that response. |
| `routes/advisorFeedbackRoutes.js` | Mounted at `/api/advisor-feedback` in `server.js`. |
| `server.js` | Runs `evaluateImprovements()` after 30 s and every 6 h outside tests. |

## Service logic

- **Rating window (Req. 158).** Open while the active term's `advisingDeadline` has not passed and the student has an advisor. One per term; a second is 409.
- **Averages (Req. 162).** Per advisor and term: each criterion and the overall (mean of the four), rounded to one decimal. `enough` needs at least 3 ratings (`MIN_RATINGS`). The all-advisor average is the mean of the advisors' own averages, counting only advisors with enough ratings.
- **Measures (Req. 163).** Assigned students (current advisor), average days from assignment (or term start, if later) to `sentForReviewAt`, slot-change requests per student, and reopened schedules from activity logs (a count and `reopenedPerStudent`).
- **Needs attention flags (Req. 164).** Automatic, on advisors. `flagsFor()` returns `LOW_OVERALL` (< 3), `LOW_<CRITERION>` (< 2.5), `SLOW_SCHEDULES`, `MANY_SLOT_CHANGES` and `MANY_REOPENED` (the measure in `MEASURE_FLAGS` at least 1.5 x its all-advisor average, rounded to one decimal; per student for slot changes and reopened schedules, so an advisor is not flagged only for having more students) and `MANY_REPORTS` (2 or more problem reports in the term, from `problemReports`, reviewed or not: reviewing is the Coordinator's job). Nothing is stored, so flags clear on their own.
- **Meetings (Reqs. 160, 161).** The Coordinator does not set the time: the advisor or student picks one of the Coordinator's open office hour times (Reqs. 149-151), which books an office hour meeting with the Coordinator. `scheduleMeeting()` creates the request (`AWAITING_TIME`, no time), refuses a second open request with the same person about the same report or advisor (409), marks the report reviewed, snapshots the advisor's flags and returns `openTimes` (the Coordinator's open office hour times now). `availableTimes()` lists the Coordinator's open times (`officeHourService.openSlots`). `chooseTime()` books one through `meetingService.book(..., { allowHostIds: [coordinator] })` and sets `SCHEDULED` with the time, mode and Meet link. `syncWithOfficeHours()` runs before every list: a moved office hour meeting moves the request too, a cancelled one sends it back to `AWAITING_TIME`. The outcome is recorded after a scheduled meeting has taken place, and the Coordinator can edit it later (the meeting stays completed and the person is told it was updated). Old `PENDING`/`CONFIRMED`/`TIME_PROPOSED` rows are shown as `SCHEDULED`. A student meeting must come from that student's report and never includes the advisor; no decline.
- **Improvement (Req. 165).** `improvementFor()` compares each snapshot flag: rating flags (at least 3 ratings) and schedule measures (SLOW_SCHEDULES, MANY_SLOT_CHANGES, MANY_REOPENED) against the next term once its advising deadline has passed, since they are final at the deadline; MANY_REPORTS against the next term once it has ended (reports can be made at any time). `compare()` gives `IMPROVED`, `NO_CHANGE` or `WORSE` (lower is better for `SLOW_SCHEDULES`, `MANY_SLOT_CHANGES`, `MANY_REOPENED` and `MANY_REPORTS`). `evaluateImprovements()` stores finished results and notifies the Coordinators once.
- **History (Req. 165).** `advisorHistory()` lists flags per term, reports and meetings, newest first. It works each started term out once (`termOverview`, all terms at the same time, sharing one list of active advisors) and shares those results with every meeting's `improvementFor` (an `overviews` map). It does not store results; `evaluateImprovements()` does.
- **Speed.** Each database read is a round trip, so independent reads run together with `Promise.all`: `dashboard()` loads the overview, the report and meeting counts, all ratings (the trend is grouped in memory, not one query per term), the comments and the advisor names at once and takes the active term from the term list already loaded; `myFeedback()` loads the student and the term together.


## Notifications

| Type | Event | Who |
|---|---|---|
| `ADVISOR_FEEDBACK` | `SUBMITTED` | Coordinators, when a student sends a problem report |
| `COORDINATOR_MEETING` | `REQUESTED`, `COMPLETED` | The meeting participant (booking also sends the usual office hour notifications) |
| `COORDINATOR_MEETING` | `TIME_PICKED` | Coordinators |
| `COORDINATOR_MEETING` | `TIME_NEEDED` | The meeting participant, when the booked office hour meeting was cancelled and the request waits for a new time (`syncWithOfficeHours`, which runs when meetings are listed and in the 6-hourly `evaluateImprovements` job) |
| `ADVISOR_FEEDBACK` | `IMPROVEMENT_RESULT` | Coordinators, once per meeting |

## Assumptions

- "Start of advising" is the term's `termStart`; terms have no separate advising-start date.
- Req. 165 refers to office-hour notes from Req. 151, which is not on main yet; only Coordinator meetings are listed.


## Dashboard: per-advisor history counts

`dashboard()` (`GET /dashboard`) also returns `history` on each advisor: `reports` and `meetings`. They are all-time counts, not filtered by term, and feed the Advisor History list.

## Office hours changes (Req. 161)

Three narrow changes in `services/meetingService.js` so a Coordinator meeting request can use office hours:
- `book(userId, body, now, { allowHostIds })`: extra hosts the caller may book, passed only by server code (`chooseTime`), never from the request body. A student still cannot book the Coordinator from the Office Hours page.
- `accessOf()`: a Coordinator hosting a student meeting is its host (can change it and record it).
- `invalidReason()`: the assigned-advisor check applies only to meetings hosted by an advisor, so a student's meeting with the Coordinator is not cancelled.

Google Meet links come from the office hour meeting (`meetingCalendarService`); `addMeetLink` and `backfillMeetLinks` were removed.
