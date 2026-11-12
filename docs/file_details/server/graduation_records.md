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
- `GET /:id` $\rightarrow$ `studentController.getById` (Fetches detailed student profile including advisor history).
- `PATCH /:id/advisor` $\rightarrow$ `studentController.assignAdvisor` (Coordinator only: assigns an advisor to a student).
- **Generic CRUD**: `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`.

#### `advisorRoutes.js` (Student-related endpoints)
Provides advisor-specific views of student data.
- `GET /advising-students` $\rightarrow$ `advisorController.getAllAdvising` (Lists all advising students with workflow status).
- `GET /advising-students/search` $\rightarrow$ `advisorController.searchAdvisingStudents`.
- `GET /advising-students/filter` $\rightarrow$ `advisorController.filterAdvisingStudents`.
- `GET /advising-students/:id` $\rightarrow$ `advisorController.getAdvisingStudentDetails`.
- `GET /scheduling-preferences/:studentIdentifier` $\rightarrow$ `advisorController.getStudentSchedulingPreferences` (Fetches latest submitted preference record).
- `GET /mandatory-candidates/:studentIdentifier` $\rightarrow$ `advisorController.getMandatoryCourseCandidates` (Identifies failed or unattended mandatory courses).

#### `graduationRoutes.js`, `exitExamRoutes.js`, `mandatoryCourseRoutes.js`
Handle the specialized requests associated with graduation.
- `graduationRoutes.js` $\rightarrow$ `graduationController` (Degree audit, draft plans and `POST /:id/submit`; submitting a plan notifies every active coordinator).
- `exitExamRoutes.js` $\rightarrow$ `exitExamController` (Senior exit exam registration; creating a request notifies every active coordinator).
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
       - `currentCourses`: Fetches `AcademicRecord` where status is `CURRENT`.
       - `remainingCourses`: Finds all active courses for the student's major/faculty that are not in the `completedCourses` list.
- `getStudentTranscriptByYear(req, res, next)`
  - **Logic**: Calls `buildTranscriptData` utility to aggregate seasonal data for the requested year.
- `downloadStudentTranscriptPDF(req, res, next)`
  - **Logic**: Calls `buildTranscriptData` and pipes the result to `createTranscriptPDF` for a direct PDF stream download.
- `assignAdvisor(req, res, next)`
  - **Logic**: 
    1. Validates that both student and advisor are `ACTIVE`.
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
- `requestMandatoryCourseRemoval(req, res, next)`
  - **Logic**: Resolves the advisor and student from the route identifier, creates a `PENDING` `MandatoryCourseRemovalRequest`, then sends `MANDATORY_REMOVAL / SUBMITTED` to every active coordinator (Req. 120).
  - **Returns**: `200 OK` with the created request.

#### `graduationController.js` (Req. 120)
- `submitPlan(req, res, next)`: validates that every remaining course is assigned or covered by an approved exit exam, sets the plan to `SUBMITTED`, saves it, then sends `GRADUATION_PLAN / SUBMITTED` to every active coordinator.

#### `exitExamController.js` (Req. 120)
- `createExitExamRequest(req, res, next)`: creates a `PENDING` exit-exam request, then sends `EXIT_EXAM / SUBMITTED` to every active coordinator.

### 3. Services
#### `graduationService.js`
Contains the business rules for calculating graduation progress and degree audits.

### 4. Models
- **`Student.js`**: The student profile.
  - **Fields**: `studentId` (unique), `studentType` (`NORMAL` | `ADVISING`), `major` (CS/DMET), `currentSemester`, `academicStanding`, `enrollmentStatus`, `advisor` (ref), `advisorHistory` (array).
- **`AcademicRecord.js`**: A specific course attempt.
  - **Fields**: `student` (ref), `course` (ref), `grade`, `status` (`COMPLETED` | `CURRENT` | `FAILED`), `semester`, `academicYear`, `termSeason`.
- **`GraduationPlan.js`**: Tracks a student's path to graduation.
- **`ExitExamRequest.js`**: Registration for the senior exit exam.
- **`MandatoryCourseRemovalRequest.js`**: Petitions for course waivers.

### 5. Utils
- **`transcriptHelper.js`**: (`buildTranscriptData`) aggregates academic records into seasonal buckets for the transcript view.
- **`transcriptPDF.js`**: (`createTranscriptPDF`) uses a PDF library to render the aggregated transcript data.
- **`pdfGenerator.js`**: General utility for creating PDF documents (receipts, etc.).

## Functionality Summary
This system handles a complex academic record-keeping process:
1.  **Degree Auditing**: By comparing `AcademicRecord` (what was completed) against the `Course` catalog (what is required for the major), the system identifies `remainingCourses`.
2.  **Transcript Lifecycle**: Supports both a JSON-based view for the frontend and a formal PDF download for official use.
3.  **Advisor Lifecycle**: Maintains a history of all advisors assigned to a student, ensuring a paper trail of academic guidance.
4.  **Graduation Pipeline**: Integrates exit exams and mandatory course removals as prerequisites for final graduation.
