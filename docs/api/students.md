# Students & Academic Records API

Handles student profiles, academic history, and the generation of transcripts.

## General Information
- **Base URL**: `/api/students`
- **Auth Header**: Required (JWT)

---

## Endpoints

### 1. `GET /academic-history/:studentIdentifier`
Returns a detailed audit of a student's academic progress.
- **Auth**: Student (self only), Advisor, or Coordinator.
- **Requirements**: Target student MUST be an `ADVISING` student.
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "summary": {
        "studentId": "...",
        "completedHours": 45,
        "currentSemester": 5,
        ...
      },
      "completedCourses": [ { "courseCode": "...", "grade": "A", ... }, ... ],
      "currentCourses": [ ... ],
      "remainingCourses": [ { "courseCode": "...", "prerequisites": [...], ... }, ... ]
    }
  }
  ```

### 2. `GET /transcript/:studentIdentifier/:academicYear`
Retrieves the academic transcript for a specific year, broken down by season.
- **Auth**: Student (self only), Advisor, Coordinator, or Administrator.
- **Response**: `200 OK` with the aggregated transcript data.

### 3. `GET /transcript/:studentIdentifier/:academicYear/pdf`
Streams a formal PDF version of the transcript.
- **Auth**: Same as `/transcript`.
- **Response**: `application/pdf` attachment.

### 4. `GET /filter`
Advanced search for students using criteria.
- **Query Parameters**: `studentType`, `assignedAdvisor`, `major`, `currentSemester`, `studyGroup`, `academicStanding`, `workflowStatus`, `blockingStep`, `accountStatus`.
- **Response**: `200 OK` with a list of students including their `workflowStatus`. For a Normal Student with a processed schedule the status is the stored one when a swap set it (`Swap Request Open`, `Swap Completed`, `Swap Withdrawn`, `Swap Expired`), otherwise `Schedule Assigned` (Req. 6). The same rule applies to the `workflowStatus` filter and to `GET /students/:id`.

### 5. `GET /search`
Quick search by Student ID, Full Name, or Email.
- **Query Parameters**: `query` (Required).

### 6. `GET /:id`
Fetches a comprehensive student profile, including advisor history.
- **Response**: `200 OK` with details including `advisorHistory`.

### 7. `PATCH /:id/advisor`
Assigns a new advisor to a student.
- **Auth**: **Coordinator only**.
- **Request Body**: `{ "advisorId": "ADVISOR_ID" }`
- **Logic**: Updates the student record, creates a `ScheduleActivity` audit log, and sends the newly assigned advisor an `ADVISOR_ASSIGNED / ASSIGNED` notification (Req. 119).
- **Response**: `200 OK` with `{ "studentId": "...", "advisorId": "..." }`. If the advisor is already assigned, the response is idempotent and no new notification is created.


### 8. `GET /advising-details/:id`
Advising summary of one student (Req. 53, 59).
- **Auth**: ADVISOR, COORDINATOR or ADMINISTRATOR. `:id` is a Mongo id or student ID.
- **Response**: `200 OK` `{ studentId, advisingReason, creditHourAllowance, scheduleStatus, bachelorProjectEligibility }` (`scheduleStatus` is the workflow status, `Not Started` when none; the allowance follows the semester table with the probation reduction).
- **Error Codes**: `404` student not found.

## Access rules and validation

- `GET /api/students`, `/filter`, `/search` and `/:id`: COORDINATOR or ADMINISTRATOR only (advisors use `GET /api/advisors/students/:id/profile` for advising students). `PUT /api/users/status`, terms and courses writes: ADMINISTRATOR only. Advisor add/remove/lookup: COORDINATOR only.
- `PATCH /api/students/:id/advisor`: `400` for a missing/invalid id, an inactive student or advisor, or a student that is not an `ADVISING` student; `404` for unknown ids.
- `GET /api/advisors/lookup?email=`: also returns the registry name of staff who have no account yet; `404` otherwise.
- Terms: `400` when the term ends before it starts, teaching dates leave the term, a deadline is outside the term, or the name is not `Winter|Spring|Summer YYYY`.
