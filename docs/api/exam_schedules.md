# Exam Schedules API

The midterm and final exam schedules: built by the Coordinator, published as a draft and a final version, voted on by students, read by the Administrator and Advisor. Requirements 166-183 (see `docs/extra features/exam_schedules.md`).

## General Information
- **Base URL**: `/api/exam-schedules`
- **Auth Header**: Required (JWT). `401` without a valid token.
- **Controller**: `examScheduleController.js`; **Routes**: `examScheduleRoutes.js`; **Rules (pure, tested without a database)**: `services/examScheduleRules.js`; **Voting deadline**: `services/examVotingService.js`; **Slots**: `constants/examSlots.js`.
- **Models**: `ExamSchedule` (the schedule, its working copy, published versions, voting and decisions), `ExamVote` (one vote per student per schedule), `ExamScheduleLog` (the history).
- **Dates** are plain `YYYY-MM-DD` texts (no time zone). Slot keys: `M1`-`M4` for a Midterms schedule, `F1`-`F4` for a Finals schedule.

## Roles
| Role | May |
| :--- | :--- |
| COORDINATOR | everything: create, place, move, swap, clear, publish, voting, decisions, results, history |
| ADMINISTRATOR | read the same as the Coordinator (working copy, checks, results, history); no write |
| ADVISOR | list and read the **published** version only (all courses, or one own advisee with `?studentId=`) |
| STUDENT | list and read the **published** version of their own registered courses; vote |

## Endpoints

### `GET /slots` (any of the four roles)
`{ midterm: [{ key, start, end, kind, hours }], final: [...] }`.

### `GET /` (any of the four roles) - Reqs. 167, 175, 176, 177
Staff get every schedule, students and advisors only those with a published version. Each item: `_id`, `termName`, `type` (`MIDTERM` | `FINAL`), `startDate`, `endDate`, `state` (`WORKING` | `DRAFT_PUBLISHED` | `FINAL_PUBLISHED`), `voting` (`NOT_STARTED` | `OPEN` | `CLOSED`), `votingClosesAt` (the deadline, or `null`), `votingMsLeft` (milliseconds left while open, else `null`), `placedCourses`, `versions[]`, `deadlines { draft, final }`.

### `GET /minimum-days` (COORDINATOR) - Req. 167
For the active term: `{ MIDTERM: { days, group }, FINAL: { days, group } }`, the size of the largest set of core courses of one major and semester (each needs its own day). The create and edit dialogs warn when a period is shorter; nothing is refused. `404` no active term.

### `POST /` (COORDINATOR) - Req. 167
Body `{ type, startDate, endDate }` for the active term. `201` with the schedule. `400` unknown type, dates not Saturday-Thursday, backwards, or outside the term; `404` no active term; `409` the term already has that schedule.

### `PUT /:id/period` (COORDINATOR) - Req. 167
Body `{ startDate, endDate }`: changes the exam period. `400` dates missing, not Saturday-Thursday, backwards or outside the term; `409` the final version is published, voting is open, or an exam of the working copy or published draft would fall outside (the message names the courses). Records `PERIOD_CHANGED`. Returns the working copy.

### `GET /:id` (any of the four roles) - Reqs. 175, 176, 177
- Staff: the working copy: everything in the list item plus `locked`, `placements[]`, `courses[]` (the term's published offerings without HUMA courses and without the courses that have no exam of this type (`constants/examSlots.js` `NO_EXAM_COURSES`), each with `courseType`, `semesters`, `major`, `placed` and `registered`), `termStart`, `termEnd`, `minimumDays { days, group }`, `checks`, `conflictPairs[{ courses[2], students, sameSemester }]` (course pairs that cannot share a day: students registered in both, or both core courses of the same semester and major), `draftPlacements[]`, `decisions[]`.
- Advisor: `{ ...summary, version, placements, decisions, courses[{ courseCode, courseType, semesters }], student }` of the latest published version; `?studentId=<student id>` narrows it to one of their own advisees (`403` for any other student).
- Student: the same limited to their own registered courses, plus `courses[{ courseCode, semesters }]`, `allowedSwaps[[courseA, courseB]]` (empty unless voting is open) and `mySwaps[{ courseA, courseB }]`.
- Student, once voting has closed and before the final version: no draft. The summary and `version` with `awaitingFinal: true` and empty `placements`, `courses`, `allowedSwaps`, `mySwaps` and `decisions`. Advisors and staff still see the draft.
- `404` when it is not published yet (students and advisors).

A placement: `{ courseCode, courseName, kind: 'MIDTERM' | 'FINAL' | 'MAKEUP', date, slot }`. `checks`: `{ ok, missing[], unknown[], clashes[{ date, courses[2], students, sameSemester }] }` (a conflict pair with both exams on `date`).

### `PUT /:id/placements` (COORDINATOR) - Reqs. 168, 169, 171
Body `{ courseCode, date, slot }`: places or moves the exam. A final goes in `F2` or `F3` and takes its second-chance midterm (`F1` / `F4`) along. `400` course not offered, date outside the period or a Friday, wrong slot (a second-chance slot cannot be chosen directly); `409` the final version is published, or the day would give the course a clash (one exam a day; the message names the other course). Returns the working copy.

### `POST /:id/suggest` (COORDINATOR) - Req. 170
No body. Places every course that has no exam in a default slot (never two courses of a conflict pair on one day) and keeps what is already placed. Returns the working copy; a course with no clash-free day stays in `checks.missing`. `409` the final version is published.

### `POST /:id/swap` (COORDINATOR) - Req. 171
Body `{ courseA, courseB }`: the two courses exchange dates and slots. `400` either is not placed, or the same course twice; `409` the swap would give either course a clash.

### `DELETE /:id/placements/:courseCode` (COORDINATOR) - Req. 171
Clears the course's exam. `404` when it has none.

### `POST /:id/publish-draft` (COORDINATOR) - Req. 173
Needs passing checks and, when the term sets one, a date not past the draft submission date. Once only. `409` otherwise (`errors` carries the checks).
Optional body `{ durationMinutes }` (the page always sends it) also starts voting, with the same limits and notification as `voting/open`: `400` for a bad time, and then nothing is published. One save does both.

### `POST /:id/voting/open` (COORDINATOR) - Reqs. 173, 179
The page uses it only for a draft that was published without voting.
Body `{ durationMinutes }`: a whole number from `2` to `2880` (48 hours). Only on a published draft version, once (`409`). `400` for a missing or out-of-range number, or when voting would not close before the term's final submission date for this exam. Stores `closesAt` and notifies every active student, advisor, coordinator and administrator (`EXAM_SCHEDULE`, event `OPEN`, with the closing time in Cairo time).

### Closing (no endpoint) - Reqs. 174, 180
Voting closes by itself at `closesAt`; it cannot be closed early, extended or reopened. A job checks every 30 seconds, and any request that reads a schedule closes an overdue vote first, so a late vote gets `409`. Closing happens once, records `VOTING_CLOSED` (actor `System`) and notifies everyone (event `CLOSED`). A vote left open without a deadline (opened before deadlines existed) is given 48 hours from the first time the server sees it.

### `PUT /:id/vote` and `DELETE /:id/vote` (STUDENT) - Req. 178
Body `{ swaps: [{ courseA, courseB }] }`: every pair of exams the student wants exchanged; it replaces the earlier vote, and an empty list withdraws it. Response `{ swaps }`, each pair in course code order. `409` unless voting is on. `400` when `swaps` is not a list; a course is not one of the student's registered courses, or is shared between semesters (its offering is open to groups of more than one semester); the two courses are the same; a course is in two swaps; or the swap is not in `allowedSwaps` (the exams share a slot, or exchanging them in the published draft would give someone two exams on one day). Votes saved before swap voting have no pairs and are ignored.

### `GET /:id/results` (COORDINATOR, ADMINISTRATOR) - Req. 181
`{ voting, registeredStudents, voters, rows: [{ courseA, courseB, requests, eligible, percent, semesters[], state, reason }] }`, one row per requested pair, most requested first. `courseA` and `courseB` are `{ courseCode, courseName, date, slot }` as in the working copy; `eligible` counts the students registered in both. `state` is `OPEN` (both still where the draft has them), `SWAPPED` (they have exchanged their draft places) or `UNAVAILABLE` (one was moved elsewhere, or the swap would now clash; `reason` says which). Counts only. Pairs with a shared course are left out. Applying a row uses `POST /:id/swap`.

### `PUT /:id/decisions/:courseCode` (COORDINATOR) - Req. 182
Body `{ decision: 'KEPT' | 'CHANGED', note? }`. Only after voting has closed and for a course in a requested swap. `CHANGED` needs the exam to have been moved since the draft version; `KEPT` needs it not to have been. No page calls this since the interface review.

### `POST /:id/publish-final` (COORDINATOR) - Reqs. 182, 183
Needs a published draft version, voting not open, passing checks and (when set) a date not past the final submission date. Records a decision for the courses of requested swaps without one, then publishes version 2 and notifies everyone (event `PUBLISHED`). The schedule is locked afterwards (`409` on any change).

### `GET /history` (COORDINATOR, ADMINISTRATOR) - not a numbered requirement
Query: `schedule`, `action` (`CREATED`, `PERIOD_CHANGED`, `PLACED`, `MOVED`, `SWAPPED`, `CLEARED`, `DRAFT_PUBLISHED`, `FINAL_PUBLISHED`, `VOTING_OPENED`, `VOTING_CLOSED`, `DECISION`), `from`, `to`, `q` (course code, staff name or email). Newest first, at most 500.

## Exam dates of a term - Req. 166
`PUT/POST /api/terms` accept an optional `examDates: { midtermDraft, midtermFinal, finalsDraft, finalsFinal }` (dates or `null`). They must fall inside the term and be in that order (a date sent alone is compared with the ones already saved). See `docs/api/terms.md`.
