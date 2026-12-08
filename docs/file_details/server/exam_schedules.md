# Exam Schedules (Req. 166-183)

Contract: [`docs/api/exam_schedules.md`](../../api/exam_schedules.md). Requirements and workflow: [`docs/extra features/exam_schedules.md`](../../extra%20features/exam_schedules.md).

## Related Files

### 1. Route and controller
- `routes/examScheduleRoutes.js` (`/api/exam-schedules`): reads for all four roles, writes for the Coordinator, results and history for the Coordinator and the Administrator, votes for students. Each route has `auth` and `role([...])`.
- `controllers/examScheduleController.js`: one function per route.
  - `loadContext(schedule)` fetches the term's published offerings without HUMA courses (one aggregate join), the processed schedules of the term and the term's `examDates` together, so a page costs few database round trips; `staffView` builds the Coordinator's view from it (courses, registered counts, checks).
  - `record()` writes a history entry (the actor's name and email are cached per user).
  - `publishDraft` with `durationMinutes` also starts voting (`votingProblem`, `startVoting`, `announceVoting`, shared with `openVoting`).
  - `loadSchedule` and the list close an overdue vote before reading it; a student gets no draft once voting has closed.
  - Writes after the final version is published answer `409`.
  - `sharedCodes(courses)` marks the courses whose offering is open to groups of more than one semester: left out of `allowedSwaps` and of the results, and refused by the vote.
  - `studentSwaps(schedule, courses, mine)` lists the swaps a student may ask for, on the published draft.

### 2. Rules and constants
| File | What it holds |
| :--- | :--- |
| `constants/examSlots.js` | The midterm slots `M1`-`M4`, the finals slots `F1`-`F4` and their pairing (`F2` with `F1`, `F3` with `F4`), `slotsFor`, `slotByKey`, `primaryKind`, `NO_EXAM_COURSES` and `hasExam` (courses without an exam) |
| `services/examScheduleRules.js` | Pure functions, no database: `validateSchedulePeriod`, `findOutsidePeriod`, `minimumExamDays`, `validatePlacementInput`, `placementsFor`, `applyPlacement`, `clearPlacement`, `swapPlacements`, `findMissing`, `findUnknown`, `findClashes`, `findConflictPairs`, `describeClash`, `suggestPlacements`, `runChecks`, `describeChecks`, `allowedSwaps`, `readSwaps`, `swapState`, `buildSwapResults`, `groupSemesters`, `validateVotingDuration` |
| `services/examVotingService.js` | `broadcast` (a notification to every active student, advisor, coordinator and administrator, 50 at a time), `closeIfDue` (closes an overdue vote once, with its history entry and notification), `runExamVotingJobs` and the 30-second scheduler started by `server.js` |

### 3. Models
| Model | What it holds |
| :--- | :--- |
| `models/ExamSchedule.js` | term, type, period, the working-copy `placements`, the published `versions` (DRAFT version 1, FINAL version 2, each with a snapshot of the placements), `voting` (`NOT_STARTED` / `OPEN` / `CLOSED`, with `openedAt`, `closesAt`, `closedAt`) and `decisions`. Unique per term and type. |
| `models/ExamVote.js` | one vote per student per schedule: the `swaps` (`courseA`, `courseB`) they ask for. Unique per schedule and student. |
| `models/ExamScheduleLog.js` | the history: action, course, before and after, version, note and the staff member (name, email, role) |
| `models/AcademicTerm.js` | `examDates` (Req. 166), optional |

### 4. Terms
`controllers/termController.js` reads `examDates` on create and update (`readExamDates`, `validateExamDates`): inside the term, in order, saved dates count too. Nothing changes for a request that does not send them.

### 5. Notifications
`utils/notificationEvents.js` has the type `EXAM_SCHEDULE` (audience: normal and advising students) and the events `CLOSED` and `PUBLISHED`; `services/notificationTemplates.js` has `examVotingOpened`, `examVotingClosed` and `examFinalPublished`.

### 6. Tests
`testing/unit/examScheduleRules.test.js` (rules and copy, no database) and `testing/integration/exams/examSchedule.test.js` (the HTTP contract end to end). The seed dates the terms from today, so the integration test works out its dates from the term.
