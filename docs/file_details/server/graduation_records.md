# Student Progress & Records

This section covers the academic lifecycle of a student, including their academic history, graduation tracking, exit exams, and transcript generation.

## Related Files

### 1. Routes
#### `studentRoutes.js`
Handles student-specific academic records and transcript generation.
- `GET /academic-history/:studentIdentifier` $\rightarrow$ `studentController.getStudentAcademicHistory` (Returns a summary of completed, current, and remaining courses).
- `GET /transcript/:studentIdentifier/:academicYear` $\rightarrow$ `studentController.getStudentTranscriptByYear` (Returns seasonal transcript data for a specific year).
- `GET /transcript/:studentIdentifier/:academicYear/pdf` $\rightarrow$ `studentController.downloadStudentTranscriptPDF` (Streams a PDF transcript).
- `GET /filter` $\rightarrow$ `studentController.filter` (Advanced student search by major, semester, advisor, etc.).
- `GET /search` $\rightarrow$ `studentController.search` (Search by student ID, name, or email).
- `GET /:id` → `studentController.getById` (COORDINATOR, ADMINISTRATOR: detailed student profile including advisor history).
- `GET /advising-details/:id` → `studentController.getAdvisingDetails` (ADVISOR, COORDINATOR, ADMINISTRATOR: allowance, schedule status, bachelor-project eligibility).
- `PATCH /:id/advisor` $\rightarrow$ `studentController.assignAdvisor` (Coordinator only: assigns an advisor to a student).

#### `advisorRoutes.js` (Student-related endpoints)
Provides advisor-specific views of student data.
- `GET /advising-students` $\rightarrow$ `advisorController.getAllAdvising` (Lists all advising students with workflow status).
- `GET /advising-students/search` $\rightarrow$ `advisorController.searchAdvisingStudents`.
- `GET /advising-students/filter` $\rightarrow$ `advisorController.filterAdvisingStudents`.
- `GET /advising-students/:id` $\rightarrow$ `advisorController.getAdvisingStudentDetails`.
- `GET /scheduling-preferences/:studentIdentifier` $\rightarrow$ `advisorController.getStudentSchedulingPreferences` (Fetches latest submitted preference record).
- `GET /mandatory-candidates/:studentIdentifier` $\rightarrow$ `advisorController.getMandatoryCourseCandidates` (Identifies failed or unattended mandatory courses).
- `GET /students/:studentIdentifier/profile` → `studentController.getAdvisingStudentProfile` (ADVISOR: profile of an advising student). The drafting routes are documented in `advising_workflow.md`.

#### `graduationRoutes.js`, `exitExamRoutes.js`, `mandatoryCourseRoutes.js`
Handle the specialized requests associated with graduation.
- `graduationRoutes.js` $\rightarrow$ `graduationController` (Degree audit, draft plans and `POST /:id/submit`; submitting a plan notifies every active coordinator). Create, update, delete and submit pass `graduationPlanOpen` (`400` after the `ACTIVE` term's advising deadline, Req. 16, 17).
- `exitExamRoutes.js` $\rightarrow$ `exitExamController` (Senior exit exam registration; creating a request notifies every active coordinator). Creating passes `exitExamRequestOpen` (`400` after the `ACTIVE` term's advising deadline).
- `mandatoryCourseRoutes.js` $\rightarrow$ `mandatoryCourseController` (Petitions to drop/replace mandatory courses). Creation is performed by `advisorController.requestMandatoryCourseRemoval`, which notifies every active coordinator.

### 2. Controllers
#### `studentController.js`
The primary handler for academic records and student management.
- `getStudentAcademicHistory(req, res, next)`
  - **Logic**: 
    1. Identifies the student via ID or `me` keyword.
    2. Enforces authorization: Students only see their own history; Advisors/Coordinators see any `ADVISING` student.
    3. **Analysis**:
       - `completedCourses`: Fetches `AcademicRecord` where status is `COMPLETED` and grade is not `F/FF`.
       - `currentCourses`: Fetches `AcademicRecord` where status is `CURRENT`, or the courses of the latest `ProcessedSchedule`. For a student viewer, a schedule not processed by its term's advising deadline gives no current courses (Req. 16, 17; same in `advisorController.getStudentAcademicHistory`).
       - `remainingCourses`: Finds all active courses for the student's major/faculty that are not in the `completedCourses` list.
- `getStudentTranscriptByYear(req, res, next)`
  - **Logic**: Calls `buildTranscriptData` utility to aggregate seasonal data for the requested year.
- `downloadStudentTranscriptPDF(req, res, next)`
  - **Logic**: Calls `buildTranscriptData` and pipes the result to `createTranscriptPDF` for a direct PDF stream download (black, red and gold stripe across the top and the university logo at the top right of the first page, via `utils/pdfLogo.js`).
- `assignAdvisor(req, res, next)`
  - **Logic**: 
    1. Validates that the student is `ACTIVE` and an `ADVISING` student and that the advisor, its user and its staff registration are `ACTIVE`.
    2. Updates `student.advisor`.
    3. Updates `student.advisorHistory` to track the transition.
    4. Creates a `ScheduleActivity` audit log entry.
    5. Req. 119 — dispatches an `ADVISOR_ASSIGNED / ASSIGNED` notification to the newly assigned advisor through `notificationService.notifyAdvisor`. On reassignment only the new advisor is notified; the previous advisor's history entry is still closed.
- `getAll` / `search` / `filter`
  - **Logic**: Uses MongoDB `aggregate` pipelines to join `User`, `Advisor`, and `ProcessedSchedule` collections to provide a "Workflow List" with real-time `workflowStatus`.

#### `advisorController.js` (Student-related endpoints)
- `getStudentSchedulingPreferences(req, res, next)`
  - **Logic**: Fetches the most recently updated `SchedulingPreference` for a student.
- `getMandatoryCourseCandidates(req, res, next)`
  - **Logic**: 
    1. Identifies failed courses (status `FAILED` or grade `F/FF`) that haven't been waived via an approved `MandatoryCourseRemovalRequest`.
    2. Identifies unattended mandatory courses (required courses for the major that have never been attempted).
    3. Attaches `removal` (the latest removal request of the course, from `advisingService.getRemovalStatusByCourse`) to every listed course, and returns `removedCourses` for the courses whose approved removal still applies (approvals with `restoredAt` set no longer count) and `failedCourseCodes`. The student and the active term are read together, and the removal history and the removed courses' details (populated on the removals) come in the same parallel batch as the records, curriculum and offerings.
- `requestMandatoryCourseRemoval(req, res, next)`
  - **Logic**: Resolves the advisor and student from the route identifier, checks the reason with `advisingService.validateRemovalReason`, refuses with `409` when the course already has a `PENDING` request or an approved removal that still applies, creates a `PENDING` `MandatoryCourseRemovalRequest`, then sends `MANDATORY_REMOVAL / SUBMITTED` to every active coordinator (Req. 120).
  - **Returns**: `200 OK` with the created request.

#### `graduationController.js` (Req. 103-107, 110-114, 120)
Contract: [`docs/api/graduation.md`](../../api/graduation.md).
- `createDraftPlan`, `updateDraftPlan` (Req. 103, 104): run `validatePlannedTerms` (valid and non-past Winter/Spring/Summer terms, a plannable offering of each course in its term via `plannableCoursesByTerm`: published, or on the voting list of a Summer term, offering season, prerequisites in an earlier planned term, per-term credits within `getCreditLimit` = semester allowance + approved extra hours, at most 34) and store the plan as a private `DRAFT`.
- `deleteDraftPlan`, `updateDraftPlan`, `submitPlan` (Req. 104, 105, 107): only the creating advisor (`isCreatingAdvisor`; others get `404`) and only a draft. `submitPlan` always checks that every remaining core course (not passed, and not a current course of the student's latest processed schedule, read by `currentCourseCodes`) is assigned or covered by an approved exit-exam request, sets `SUBMITTED` and sends `GRADUATION_PLAN / SUBMITTED` to every active coordinator.
- `getPlannableOfferings` (Req. 103, 133): the same offerings for the plan builder.
- `decidePlan` (Req. 113): coordinator decision with a required note (at most 1000 characters); `ACCEPTED` publishes the plan to the student, `REJECTED` returns it to its advisor as a private draft; the decision is kept in `decisionHistory`; the student is notified.
- `getRejectedRecords` / `getRejectedRecord`: a rejection also saves a frozen `snapshot` of the submitted plan inside its `decisionHistory` entry; these Coordinator-only endpoints turn each `REJECTED` entry into a read-only record (`<planId>-r<index>`) shaped like a plan, so the Coordinator keeps a record of what was rejected while the plan itself stays the advisor's private draft.
- `getAll`, `getSubmitted`, `getById`, `getMyPlan` (Req. 106, 110-112, 114): visibility, filters and search through `graduationPlanQueryService.js` (`buildListFilter`, `findPlans`, `countByStatus`, `denyPlanAccess`).

#### `exitExamController.js` (Req. 108, 109, 115, 120)
- `createExitExamRequest`: only for a student with exactly one failed course and only for that course; creates a `PENDING` request and sends `EXIT_EXAM / SUBMITTED` to every active coordinator.
- `updateExitExamDecision`: coordinator decision; only a `PENDING` request; notifies the student.
- `getAllExitExamRequests` (advisors see their own), `getMyExitExamRequests` (student).

### 4. Models
- **`Student.js`**: The student profile.
  - **Fields**: `studentId` (unique), `studentType` (`NORMAL` | `ADVISING`), `major` (CS/DMET), `currentSemester`, `academicStanding`, `enrollmentStatus`, `advisor` (ref), `advisorHistory` (array).
- **`AcademicRecord.js`**: A specific course attempt.
  - **Fields**: `student` (ref), `course` (ref), `grade`, `status` (`COMPLETED` | `CURRENT` | `FAILED`), `semester`, `academicYear`, `termSeason`.
- **`GraduationPlan.js`**: Tracks a student's path to graduation.
- **`ExitExamRequest.js`**: Registration for the senior exit exam.
- **`MandatoryCourseRemovalRequest.js`**: Petitions for course waivers.

### 5. Utils
- **`transcriptData.js`**: (`buildTranscriptData`) aggregates academic records into seasonal buckets for the transcript view.
- **`transcriptPdf.js`**: (`createTranscriptPDF`) uses a PDF library to render the aggregated transcript data. Every GPA in the PDF (cumulative, term/year and the per-term footer) goes through its `formatGpa`: at least one decimal (4 and 4.00 show as 4.0, 3.7 as 3.7) and a second decimal only when it is not zero (1.92).

## Functionality Summary
This system handles a complex academic record-keeping process:
1.  **Degree Auditing**: By comparing `AcademicRecord` (what was completed) against the `Course` catalog (what is required for the major), the system identifies `remainingCourses`.
2.  **Transcript Lifecycle**: Supports both a JSON-based view for the frontend and a formal PDF download for official use.
3.  **Advisor Lifecycle**: Maintains a history of all advisors assigned to a student, ensuring a paper trail of academic guidance.
4.  **Graduation Pipeline**: Integrates exit exams and mandatory course removals as prerequisites for final graduation.
