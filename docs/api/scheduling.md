# Scheduling API

Handles the assignment, retrieval, and modification of student schedules.

## General Information
- **Base URL**: `/api/schedules`
- **Auth Header**: Required (JWT)

---

## Endpoints

### 1. `POST /assign-group`
Assigns (or reassigns) a normal student to a standard schedule group based on a template (Req. 30).
- **Auth**: **Coordinator only**.
- **Request Body**:
  ```json
  { "studentId": "70-20001", "studyGroup": "1", "term": "Winter 2026" }
  ```
  `term` is the term name.
- **Logic**: finds the template of the student's major and semester for the group and term. A student without a schedule gets the template's slots as a `Processed` schedule, workflow status `Schedule Assigned` and an audit entry; the seat of every slot is reserved atomically. A student already in another group is moved: the new seats are reserved first, then the old ones are released. Assigning the group the student is already in changes nothing.
- **Response**: `200 OK` with `{ student: { id, studyGroup }, schedule }`.
- **Error Codes**: `400` missing field, or the term's swap deadline has passed (`swapDeadlineMiddleware.forBodyTerm`, Req. 16, 17); `404` the student is not a normal student, or no template exists; `409` the group has no seats left.

### 1b. `GET /available-groups`
- **Auth**: Coordinator or Student (students read it on the Scheduling Preferences page to pick preferred groups; read only). **Query**: `term`, `major`, `semester` (all optional; leave a filter out to not filter on it).
- **Response**: `200 OK` with templates as `{ _id, studyGroup, major, semester, term, slots, label }`.

### 2. `GET /:studentId/weekly`
Retrieves the processed weekly calendar for a student. While a Summer term is active by its dates this is the schedule of that term; otherwise Summer schedules are ignored (Req. 137-b, `utils/currentSchedule.js`).
- **Auth**: Owner (Student) or Staff.
- **Status Gating**: 
  - `NORMAL` students only see schedules with status `Processed`.
  - `ADVISING` students see schedules with status `Ready for Student Review` or `Processed`.
  - **After the advising deadline (Req. 16, 17)** an advising student's schedule that was never processed (`utils/scheduleVisibility.isHiddenFromStudent`: any status but `Processed`, once its term's advising deadline has passed) is hidden from the student: `404` "The advising deadline has passed. Your schedule was not processed, so there is no schedule for this term." The document is kept and staff still see it.
- **Administrator, advising student** (`getLastSavedAdvisingSchedule`): the last version saved on purpose, never the builder's work in progress. A processed schedule (`scheduleStatus: Processed`) is returned as is; otherwise the draft's `savedCopy` (Save draft, Mark ready for review, Process) with `savedAt` and `scheduleStatus` `Draft` (or the processed copy's review status); a reopened schedule from before saved copies existed falls back to its processed copy. Nothing saved yet: `404` `No saved draft`.
- **Response**: `200 OK` with the `ProcessedSchedule` object (or the saved draft, above).

### 3. `GET /:studentId/courses`
Returns the list of courses the student is registered for and the total credit hours. Normal and advising students alike are registered only by a **processed** schedule (`scheduleStatus: Processed`) of the **active term** (a Summer term whose dates contain today, otherwise the active Winter or Spring term); any other schedule (draft, review, ready to process, reopened, or another term) gives an empty list. After the active term's advising deadline only a processed schedule counts (a schedule under review with a slot-change request no longer does).
- **Auth**: Owner (Student).
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "courses": [
        { "courseCode": "CSEN 101", "courseName": "...", "creditHours": 3 },
        ...
      ],
      "totalCreditHours": 15,
      "term": "Winter 2026"
    }
  }
  ```

### 4. `GET /:studentId/courses/:courseCode`
One registered course with every lecture, tutorial and lab group of its **published offering in the active term**, not only the student's own slots.
- **Auth**: Owner (Student).
- **Response**: `200 OK` with `{ courseCode, courseName, creditHours, term, slots }`. Each entry of `slots` has `slotId`, `courseCode`, `courseName`, `componentType`, `groupNumber`, `day`, `startTime`, `endTime` and `room`. Students get no seat counts, and their own slots are not marked.
- **Errors**: `404` when there is no processed schedule in the active term, or the course is not one of the student's registered courses; `403` for anyone but the student.

### 5. `GET /:studentId/swap-eligible-groups`
Identifies other study groups in the same term that have the exact same course set as the student.
- **Auth**: `NORMAL` students only.
- **Response**: `200 OK` with an array of eligible groups and their schedules.

### 6. `POST /slots/request`
Submits a slot-change request for an advising student's review-ready schedule.
- **Auth**: `STUDENT` (advising student).
- **Request Body**:
  ```json
  {
    "courseCode": "CSEN 101",
    "componentType": "lecture",
    "currentGroup": "3",
    "preferenceNote": "Prefer a morning slot"
  }
  ```
- **Logic**: Requires a `ProcessedSchedule` with `scheduleStatus = "Ready for Student Review"` and a term whose `advisingDeadline` has not passed. A student may have only one `Pending` request for the same course component (course code compared without spaces or case, and the same `componentType`); a second one is rejected with `409 Conflict`. Creates a `Pending` `SlotChangeRequest`, sets the student's workflow to `Change Request Pending`, and sends the assigned advisor a `SLOT_CHANGE / SUBMITTED` notification (Req. 119).
- **Response**: `201 Created` with the request document. A student with no assigned advisor still gets a successful request; only the advisor notification is skipped.
- **Error Codes**: `400` outside the review phase or after the advising deadline; `404` if the student record is missing.

### 7. `PATCH /slots/:id/withdraw`
Withdraws the student's own pending slot-change request.
- **Auth**: `STUDENT` (advising student).
- **Logic**: Only a `Pending` request may be withdrawn. Sets the status to `Withdrawn`, restores the student's workflow to `Ready for Student Review` only when the student has no other `Pending` slot-change request (otherwise the workflow stays `Change Request Pending`), and sends the assigned advisor a `SLOT_CHANGE / WITHDRAWN` notification (Req. 119).
- **Response**: `200 OK` with an empty data object.
- **Error Codes**: `400` when the request is missing or not `Pending`; `403` when the request belongs to another student.

### 8. `POST /reminders/evaluate`
Sends advising-deadline reminders (Req. 121) for assigned schedules that remain open before the advising deadline. Delegates to the advising reminder service (mail + in-app notification pair).

- **Auth**: `COORDINATOR` or `ADMINISTRATOR`.
- **Request Body** (all fields optional):
  ```json
  {
    "termId": "6abf8000c872370a0ea11700",
    "term": "Winter 2026",
    "dryRun": true
  }
  ```
- **Logic**:
  1. With a `termId` / `term` selector, resolves the term and evaluates it; otherwise sweeps every term whose advising deadline is within the reminder lead window.
  2. For every active advising student with an assigned schedule that remains open, checks whether the advising deadline is due (within the lead window and still ahead).
  3. Delivers the reminder per channel: email (`ADVISOR_DEADLINE_REMINDER` template via `emailService`) to the assigned advisor's GUC address, and in-app notification (`ADVISOR_DEADLINE_REMINDER` / `REMINDER`) via `notificationService.notifyAdvisor` (or `notifyCoordinators` when no advisor is assigned).
  4. Advances the per-term, per-channel pointers only after a successful send.

- **Response**: `200 OK` with the evaluation summary (`term`, `dryRun`, `evaluated`, `remindersDue`, `remindersSent`, `notificationsCreated`, `retryableFailures`, `permanentFailures`, `failures`, `students[]`).
- **Error Codes**: `400` for an invalid `termId`; `401` without a JWT; `403` for a role without coordinator/administrator rights; `404` when no term matches the selector.


### 9. `POST /swaps` (Req. 35)
A normal student asks to swap their whole schedule for the schedule of another group.
- **Auth**: `STUDENT` (normal students; others get `403`).
- **Body**: `{ "desiredGroups": ["2", "3"] }`.
- **Logic**: needs a `Processed` schedule whose term exists (no other term's deadline is ever used); the swap deadline of that term must not have passed; a student may have one open request. Only groups of the same term whose templates have exactly the same course-code set are kept; if none remain the request is refused. Creates an `Open` request with the student's current group, sets the workflow status `Swap Request Open` and notifies the student and students with a matching open request.
- **Response**: `201 Created` with the request.
- **Error Codes**: `400` no valid desired group, no processed schedule, the schedule's term not found, an open request already exists, or the deadline passed; `403` not a normal student.

**Swap expiry (Req. 6, 38)**: `services/swapExpiryService.js` sets every `Open` request whose term's swap deadline has passed to `Expired`. When the requester's workflow status is still `Swap Request Open` and they have no other open request, it becomes `Swap Expired`. It runs 15 seconds after the server starts and then every 15 minutes, and also before `GET /swaps/my` is read.

### 10. `GET /swaps/my` (Req. 38)
The student's own swap requests, newest first. Past-deadline `Open` requests are expired first (see Swap expiry). **Error Codes**: `403` not a normal student.

### 11. `GET /swaps/eligible` (Req. 36)
Open requests of the same term whose requester wants the viewer's group and has exactly the viewer's course set; the viewer needs no swap request of their own. The requester's identity is not returned. After the term's swap deadline the list is empty (no request can be completed) and the term's open requests are expired.
- **Response**: `200 OK` with `[{ _id, requesterGroup, desiredGroups, term, createdAt, requesterSchedule }]`.
- **Error Codes**: `400` the viewer has no processed schedule; `403` not a normal student.

### 12. `PATCH /swaps/:id/complete` (Req. 37)
The viewer accepts an eligible open request and both students exchange groups and schedules.
- **Logic**: the request must still be `Open`, not the viewer's own, in the same term, before the deadline, with the viewer's group among its desired groups and identical course sets. The request is claimed atomically (a second caller gets `409`); both schedules, groups and workflow statuses (`Swap Completed`) are updated and rolled back if a save fails; the other open requests of both students are closed; both students are notified.
- **Response**: `200 OK`. **Error Codes**: `400` any rule above; `403` not a normal student; `409` already completed by another student.

### 13. `PATCH /swaps/:id/withdraw` (Req. 39)
Withdraws the student's own `Open` request before the swap deadline; workflow status `Swap Withdrawn`.
- **Error Codes**: `400` not open or deadline passed; `403` not the owner; `404`.

### 14. `GET /slots/my` (Req. 41)
The student's slot-change requests with the replacement slot and the course name, newest first.

### 15. `POST /:studentId/accept` (Req. 80, 81)
An advising student accepts the schedule under review.
- **Auth**: `STUDENT`, only for their own student ID (`403` otherwise).
- **Logic**: refused while a slot-change request is pending; the schedule must be `Ready for Student Review`, and its term's advising deadline must not have passed (after it the schedule is hidden from the student, `400`). It becomes `Ready to Process` and the student's workflow status `Ready to Process` (blocking step `Ready for advisor/coordinator processing`).
- **Response**: `200 OK` with `{ schedule, workflowStatus }`. **Error Codes**: `400` pending requests, the schedule is not awaiting review, or the advising deadline passed; `403`; `404`.

---

## Scheduling preferences (`/api/preferences`, Req. 57)

### `POST /api/preferences/submit`
- **Auth**: any logged-in user with a student profile; only advising students may submit (`403` for normal students, `404` without a student profile).
- **Body** (all optional): `termId`, `preferredDaysOff`, `preferredDaysToAttend`, `avoidedDays`, `preferredTimeSlots`, `avoidedTimeRanges`, `preferredGroups`, `priorityOrder` (arrays), `notes`.
- **Logic**: the caller's own student record is always used. Preferences cannot be submitted from the advising deadline of the term onwards (`400`). A first submission creates the record, later ones replace it (status `SUBMITTED`). Preferences never change the schedule rules.
- **Response**: `200 OK` with the preference record.

### `GET /api/preferences/my`
The caller's latest preference record, or `null`.
