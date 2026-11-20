# Scheduling API

Handles the assignment, retrieval, and modification of student schedules.

## General Information
- **Base URL**: `/api/schedules`
- **Auth Header**: Required (JWT)

---

## Endpoints

### 1. `POST /assign-group`
Assigns a normal student to a standard schedule group based on a template.
- **Auth**: **Coordinator only**.
- **Request Body**:
  ```json
  {
    "studentId": "64-12345",
    "studyGroup": "1",
    "term": "TERM_ID"
  }
  ```
- **Response**: `200 OK` with the updated student record and the `ProcessedSchedule`.
- **Error Codes**: `404 Not Found` if the student or the corresponding template for their major/semester is not found.

### 2. `GET /:studentId/weekly`
Retrieves the processed weekly calendar for a student.
- **Auth**: Owner (Student) or Staff.
- **Status Gating**: 
  - `NORMAL` students only see schedules with status `Processed`.
  - `ADVISING` students see schedules with status `Ready for Student Review` or `Processed`.
- **Response**: `200 OK` with the `ProcessedSchedule` object.

### 3. `GET /:studentId/courses`
Returns the list of courses the student is registered for and the total credit hours.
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
      "totalCreditHours": 15
    }
  }
  ```

### 4. `GET /:studentId/courses/:courseCode`
Fetches the specific time slots for a given course in a student's schedule.
- **Auth**: Owner (Student).
- **Response**: `200 OK` with a list of matching slots.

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
- **Logic**: Requires a `ProcessedSchedule` with `scheduleStatus = "Ready for Student Review"` and a term whose `advisingDeadline` has not passed. Creates a `Pending` `SlotChangeRequest`, sets the student's workflow to `Change Request Pending`, and sends the assigned advisor a `SLOT_CHANGE / SUBMITTED` notification (Req. 119).
- **Response**: `201 Created` with the request document. A student with no assigned advisor still gets a successful request; only the advisor notification is skipped.
- **Error Codes**: `400` outside the review phase or after the advising deadline; `404` if the student record is missing.

### 7. `PATCH /slots/:id/withdraw`
Withdraws the student's own pending slot-change request.
- **Auth**: `STUDENT` (advising student).
- **Logic**: Only a `Pending` request may be withdrawn. Sets the status to `Withdrawn`, restores the student's workflow to `Ready for Student Review`, and sends the assigned advisor a `SLOT_CHANGE / WITHDRAWN` notification (Req. 119).
- **Response**: `200 OK` with an empty data object.
- **Error Codes**: `400` when the request is missing or not `Pending`.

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

### 9. Generic CRUD
- `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` (Standard management of schedule records).

## Swap and slot-change rules

- `GET /api/schedules/swaps/eligible`: open requests of the same term and course set whose requester wants the viewer's group (the viewer needs no swap request of their own).
- `POST /api/schedules/slots/request`: `400` when the course/component/group is not in the student's schedule.
- `PATCH /api/schedules/slots/:id/withdraw`: `403` for another student's request.
- `GET/POST /api/slot-changes/advising-requests/:id[/decision]`: `403` for an advisor who is not assigned to the student; approval releases the seat of the slot the student leaves.
- `POST /api/preferences/submit`: `403` for normal students; `400` from the advising deadline onwards.
- Bachelor project (`add-bachelor-project`): Winter/Spring terms only; core and humanities limits are enforced; a pending extra-hours request for BACH801 is raised.
- Mandatory removal: the reason must be first makeup, second makeup (1-2 failed courses) or deferral (>157 completed hours or a restricted pair); a decided request cannot be decided again (`400`).
