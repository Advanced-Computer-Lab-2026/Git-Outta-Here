# Scheduling & Preference Logic

This section describes the logic for managing student academic schedules, scheduling preferences, and the request-based modification of slots (swaps and changes).

## Related Files

### 1. Routes
#### `scheduleRoutes.js`
Handles the retrieval and assignment of student schedules.
- `POST /assign-group` $\rightarrow$ `scheduleController.assignGroup` (Coordinator only: assigns a normal student to a template group).
- `GET /available-groups` $\rightarrow$ `scheduleController.getAvailableGroups` (Coordinator or Student: group templates, optionally for a term; students read them on the Scheduling Preferences page).
- `POST /reminders/evaluate` $\rightarrow$ `scheduleController.evaluateAdvisingReminders` (**Req. 121**: advising-deadline reminders for assigned schedules that remain open).
- `GET /:studentId/weekly` $\rightarrow$ `scheduleController.getWeeklySchedule` (Returns the processed weekly calendar).
- `GET /:studentId/courses` $\rightarrow$ `scheduleController.getRegisteredCourses` (Returns course list and total credit hours).
- `GET /:studentId/courses/:courseCode` $\rightarrow$ `scheduleController.getCourseSlots` (Returns every group of the course's active-term offering).
- `GET /:studentId/swap-eligible-groups` $\rightarrow$ `scheduleController.getSwapEligibleGroups` (Finds other groups with the same course set).

#### `preferenceRoutes.js`
Handles student scheduling preferences (days off, time slots).
- `POST /submit` $\rightarrow$ `preferenceController.submitPreferences`, `GET /my` $\rightarrow$ `getMyPreferences`.

#### Swap and slot-change routes
The student-side swap and slot-change routes (`/swaps/...`, `/slots/...`, `/:studentId/accept`) are declared in `scheduleRoutes.js` and handled by `swapController.js` and `scheduleController.js`. The decision side is in `slotChangeRoutes.js` and the templates in `templateRoutes.js`; see `requests_templates.md`.

### 2. Controller: `scheduleController.js`
Orchestrates the retrieval and assignment of schedules.
- `assignGroup(req, res, next)` (Req. 30)
  - **Logic**:
    1. Verifies the student is a `NORMAL` student.
    2. Finds the `ScheduleTemplate` for the student's major, semester, requested group and term.
    3. With no existing schedule for the term it calls `templateAssignmentService.assignStudents` (reserves a seat in every slot atomically, writes the `Processed` schedule copy, sets the student's group and workflow status `Schedule Assigned`, records the `PROCESSED` audit entry). With a schedule in another group it calls `templateAssignmentService.move` (reserves the new seats first, then releases the old ones). The same group changes nothing.
    4. A group with no seats left answers `409`.
- `acceptAdvisingSchedule(req, res, next)` (Req. 80, 81): the owner accepts a `Ready for Student Review` schedule (no pending slot-change request, and its term's advising deadline not passed); it becomes `Ready to Process`.
- `getAvailableGroups(req, res, next)` (Req. 30): lists templates filtered by term, major and semester.
- `getWeeklySchedule(req, res, next)`
  - **Logic**: 
    1. Checks if the requester is the owner or staff.
    2. **Status Gating**: 
       - `NORMAL` students only see schedules with status `Processed`.
       - `ADVISING` students see schedules with status `Ready for Student Review` or `Processed`.
       - Reqs. 16, 17: once its term's advising deadline has passed, an advising student's schedule that is not `Processed` is hidden from the student (`utils/scheduleVisibility.isHiddenFromStudent`; `404` with the deadline message). Staff still read it.
- `getRegisteredCourses(req, res, next)`
  - **Which schedule counts as registered**: the Processed schedule of the active term. An advising student whose schedule is Ready for Student Review or Ready to Process and who has at least one slot change request of the active term (any status) also has their courses registered; with no request the schedule is not set yet, and a draft or reopened schedule gives none. The same lookup (`getRegisteredSchedule`) serves the course slot page.
  - **Logic**: 
    1. `getRegisteredSchedule(student)` finds the student's `ProcessedSchedule` of the active term with `scheduleStatus: Processed` (normal and advising students alike); without one the list is empty. After the active term's advising deadline the review-stage exception no longer applies.
    2. Extracts course codes from that schedule.
    3. Normalizes course codes (removing spaces/case) to join with the `Course` catalog.
    4. Calculates the total sum of `creditHours`.
- `getCourseSlots(req, res, next)`
  - **Logic**: needs the same processed active-term schedule with the course in it (otherwise `404`); returns every `CourseSlot` of the course's published offering in the active term with its group number, day, time and room; no seat counts, and the student's own slots are not marked.
- `getSwapEligibleGroups(req, res, next)`
  - **Logic**: 
    1. Verifies student is `NORMAL` and has a `Processed` schedule.
    2. Identifies all other `ScheduleTemplates` in the same term that contain the exact same set of courses.

#### `scheduleController.evaluateAdvisingReminders(req, res, next)` (**Req. 121**)
Orchestrates the advising-deadline reminder sweep.
- **Inputs**: optional `req.body.termId`, `req.body.term`, `req.body.dryRun`.
- **Logic**:
  1. Resolves the term (`termId` → `term` → due-terms sweep) and delegates to the advising reminder service.
  2. The service evaluates only advising students whose assigned schedule remains open.
  3. Sends the reminder (email + in-app notification) while the term advising deadline is within the lead window and still ahead.
- **Returns**: `200` with the reminder evaluation summary; `400` for an invalid id; `404` when no term matches.

#### `swapController.js` (swaps and slot-change requests, student side)
All handlers run for `STUDENT` tokens. Whole-schedule swaps (Req. 35-39): `createSwapRequest` (refused when the schedule's term is not found), `getMySwapRequests` (runs `swapExpiryService.expirePastDeadlineSwaps` first), `getEligibleOpenSwaps` (empty after the term's swap deadline), `completeSwapRequest` (atomic claim, exchanges both schedules, rolls back on failure), `withdrawSwapRequest`. Slot-change requests (Req. 40-42): `submitSlotChange`, `getMySlotRequests`, `withdrawSlotRequest`.
- `submitSlotChange(req, res, next)`
  - **Inputs**: `courseCode`, `componentType` (`lecture` | `tutorial` | `lab`), `currentGroup`, optional `preferenceNote`.
  - **Logic**:
    1. Finds the authenticated student and requires a `ProcessedSchedule` in `Ready for Student Review`.
    2. Rejects requests after the term's `advisingDeadline`.
    3. Creates a `Pending` `SlotChangeRequest`, then moves the student to `Change Request Pending`.
    4. Req. 119 — calls `notificationService.notifyStudentAdvisor` with the `advisorSlotChangeSubmitted` template (`SLOT_CHANGE / SUBMITTED`). The notification is skipped when no active advisor is assigned and never rolls back the request.
  - **Returns**: `201` with the created request.
- `withdrawSlotRequest(req, res, next)`
  - **Logic**:
    1. Only a `Pending` request may be withdrawn; sets it to `Withdrawn`.
    2. Restores the student to `Ready for Student Review`.
    3. Req. 119 — notifies the assigned advisor with the `advisorSlotChangeWithdrawn` template (`SLOT_CHANGE / WITHDRAWN`).
  - **Returns**: `200` with an empty data object.

### 3. Services
Which processed schedule is current is decided by `utils/currentSchedule.js` (Req. 137-b): the Summer one only while a Summer term is active by its dates; advising, swap and slot-change code reads regular schedules only.

#### `advisingReminderService.js` (**Req. 121**)
Reminder engine for advising deadlines. All functions are internal to the server.
- `isReminderDue({ advisingDeadline, now, leadDays })`
  - **Input**: term advising deadline, reference time, optional reminder lead window in days (default `7`).
  - **Logic**: true when the deadline is in the future and within the lead window (the reminder fires *before* the deadline).
  - **Returns**: `boolean`.
- `isScheduleOpen(student)`
  - **Input**: lean advising student document.
  - **Logic**: true while the advising workflow is one of the open advising states (`Draft`, `Ready for Student Review`, `Change Request Pending`, `Pending Approval`, `Awaiting Payment Choice`, `Deferred to Next Installment`, `Ready to Process`, `Reopened`); `Processed` finalizes and closes the schedule.
  - **Returns**: `boolean`.
- `isReminderChannelSent(student, channel, termName)`
  - **Input**: lean student, channel (`'email'` | `'notification'`), term name.
  - **Logic**: reads the per-term delivery pointer; false while the channel has not fired for that term.
  - **Returns**: `boolean`.
- `evaluateStudent({ student, term, now, dryRun })`
  - **Input**: lean advising student (user + advisor populated), term doc, reference time, dry-run flag.
  - **Logic**: when the schedule is open and the reminder is due, delivers the email (`ADVISOR_DEADLINE_REMINDER`) and the in-app notification (`ADVISOR_DEADLINE_REMINDER` / `REMINDER`), advancing each channel's pointer after a successful send.
  - **Returns**: reminder evaluation result (`scheduleOpen`, `reminderDue`, `reminderSent`, `emailSent`, `notificationCreated`, error flags).
- `evaluateTerm({ term, dryRun, now })`
  - **Logic**: loads every `ADVISING` + `ACTIVE` student, evaluates each, aggregates counters.
- `runDueReminders({ now, dryRun })`
  - **Logic**: finds terms whose advising deadline is within the lead window and ahead of now, oldest first, and evaluates them.
- `startScheduler()` / `stopScheduler()`
  - **Logic**: 30-second kickoff + 6-hour interval (both `unref()`ed); no-op when `NODE_ENV === 'test'`.

### 4. Models
- **`ProcessedSchedule.js`**: The finalized schedule assigned to a student.
  - **Fields**: `student` (ref), `term`, `studyGroup`, `slots` (embedded array of course code, component type, day, time, room, instructor), `scheduleStatus` (e.g., `Processed`).
- **`ScheduleTemplate.js`**: The blueprint for a study group.
  - **Fields**: `major` (CS/DMET), `semester`, `studyGroup`, `term`, `slots` (embedded array of slot details).
- **`SchedulingPreference.js`**: Student requests for their ideal schedule.
  - **Fields**: `student` (ref), `term` (ref), `preferredDaysOff`, `preferredDaysToAttend`, `preferredTimeSlots`, `preferredGroups`, `priorityOrder`.
- **`SwapRequest.js`**: Request to swap slots between two students.
- **`SlotChangeRequest.js`**: Request to move a single course slot.
- **`Student.js`**: Advising-deadline reminder delivery pointers (Req. 121).
  - **Fields**: `advisingReminder.email.lastTerm` / `advisingReminder.email.lastSentAt` (per-term email dedup), `advisingReminder.notification.lastTerm` / `advisingReminder.notification.lastSentAt` (per-term in-app bell dedup). Mirrors the Req. 118 `probationWarning` pointers.

## Functionality Summary
This system manages a two-tier scheduling model:
1.  **Template-Based (Normal Students)**: Students are assigned to a pre-defined `ScheduleTemplate` (Study Group). This is a bulk process handled by coordinators.
2.  **Request-Based (Advising Students)**: Students submit `SchedulingPreferences`, and advisors build custom schedules.
3.  **Modification Workflow**: `SwapRequests` and `SlotChangeRequests` allow students to request changes, which typically require advisor approval before updating the `ProcessedSchedule`.
4.  **Privacy & Gating**: Strict checks ensure students can only view their schedules once they reach the required `scheduleStatus` (e.g., `Processed`).
