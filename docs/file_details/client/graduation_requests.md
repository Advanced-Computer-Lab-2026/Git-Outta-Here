# Academic Records & Graduation Frontend

Transcript and academic history, graduation plans, exit exam requests and mandatory course removals. Flows are traced Page → Component → Service → API endpoint. Request and response bodies are in `docs/api/students.md` and `docs/api/probation.md`; the graduation endpoints are listed under `graduationService` in `docs/frontend/page_map.md`.

## 1. Student

| Route | Page | What it does | Service |
| :--- | :--- | :--- | :--- |
| `/student/transcript` | `pages/student/TranscriptPage.jsx` | Renders the seasonal transcript as a table and downloads it as a PDF (Req 56). Calls the API with the stored token. | – |
| `/student/academic-records` | `pages/advisor/StudentAcademicRecordsPage.jsx` (with `studentId="me"`) | Academic records with the shared `Table`, tabs and a PDF download; the same page serves students, advisors and coordinators. There is no details card, summary row or page heading: the chips (Completed, Current, Remaining) with the year select and, to its right, the bordered download icon, then the course tables. Like the downloaded transcript, each completed-term table has the columns Course code, Course name, Credit hours and Grade, and ends with a row (in the header band) holding that term's credit hours and GPA. The top bar reads "Academic Records · <student name> (Cumulative GPA: n)" for staff, and "Academic Records · Cumulative GPA: n" for a student. | – |
| `/student/courses` | `pages/student/CoursesPage.jsx` | Own academic history in *Completed*, *Current* and *Remaining* tabs. | – |
| `/student/graduation` | `pages/student/GraduationPage.jsx` | Graduation plan status and exit exam requests (`utils/graduationFormat.js` supplies labels and dates). | `graduationService.getMyPlan()` → `GET /graduation/my-plan`; `getMyExitExamRequests()` → `GET /exit-exams/mine` |

## 2. Advisor

| Route | Page | Components | Services |
| :--- | :--- | :--- | :--- |
| `/advisor/graduation-plans` | `pages/advisor/GraduationPlansPage.jsx` | A roster of advisees with plan status, a roadmap builder (terms and courses), and *Submitted plans* through `components/graduation/SubmittedPlansView.jsx`, `PlanDetailsDrawer.jsx` and `FilterDrawer` | `advisorService`: `getAdvisees`, `getCourses`, `getAcademicTerms`, `getStudentTranscript`, `getGraduationPlans`, `createGraduationPlan`, `updateGraduationPlan`, `submitGraduationPlan`, `deleteGraduationPlan`, `getExitExamRequests` |
| `/advisor/requests/exit-exams` | `pages/advisor/ExitExamRequestsPage.jsx` | List of requests with the shared filter bar, and a creation workspace (only students with a graduation plan are offered) | `advisorService`: `getExitExamRequests`, `createExitExamRequest`, `getAdvisees`, `getGraduationPlans`, `getCourses`, `getStudentTranscript` |

A plan is editable only while its status is `DRAFT`; any other status opens it read-only with the status shown.

## 3. Coordinator

| Route | Page | Components | Services |
| :--- | :--- | :--- | :--- |
| `/coordinator/graduation-plans` | `pages/coordinator/GraduationPlansPage.jsx` | `SubmittedPlansView`, `PlanDetailsDrawer` (the coordinator's decision, Req 113), `FilterDrawer` | `graduationService`: `GET /graduation/submitted`, `GET /graduation/:id`, `decidePlan` → `PUT /graduation/:id/decision` |
| `/coordinator/requests/exit-exams` | `pages/coordinator/ExitExamRequestsPage.jsx` | Review dialog (Req 109), shared filter bar and `FilterDrawer` | `coordinatorService`: `getExitExamRequests`, `updateExitExamDecision` |
| `/coordinator/requests/mandatory-removal` | `pages/coordinator/MandatoryRemovalRequestsPage.jsx` | `MandatoryRemovalStatus.jsx`, admin-style filter bar (`SearchBar` in `admin-students__search`), `FilterDrawer`, `Table`. The top bar title is Course Removal Requests (`roles/coordinator.js`); the page has no heading of its own. Clicking a row opens the details page | `mandatoryCourseService`: `GET /mandatory-courses/requests` |
| `/coordinator/requests/mandatory-removal/:requestId` | `pages/coordinator/MandatoryRemovalRequestDetailsPage.jsx` | Laid out like the Extra Hours Financials details page: one `acct-card` (`ProfileView/AccountProfileView.css`) with the student's initials, a single selected tab (**Request details**, as on the slot change request details), name, status on the right and email; then the shared 3-column `acct-grid` laid out so every row is full: Student ID, Course (code only) and Credit hours; Advisor, Submitted and Reason (the accepted reason only, matched against `courseRules.REMOVAL_REASONS`, with no explanation line); the advisor's details across the full width when given; then the decision under a rule (a response note, still required by the check but without an asterisk on its label, Reject white with a black stroke, Approve in the olive of Apply Filters, both 40px with 6px corners), or the response note (2 columns) and the decided date once decided. Approve and Reject update the page at once (status, decided date, response note) and send `PATCH .../respond` behind it; a success message shows in the shell's message slot, and if the server refuses, the request returns to pending with the note kept and the error above it. Top bar: Course Removal Request Details (no student name); Back returns to the list | `mandatoryCourseService`: `GET /mandatory-courses/requests/:id`, `PATCH /mandatory-courses/requests/:id/respond` |

Mandatory removal requests are created from the advising schedule builder through `advisorService.requestMandatoryCourseRemoval` (Req 64; see `scheduling_planning.md`).

## Functionality

1. **Transcript rendering**: the backend's seasonal transcript data becomes a readable table with a PDF download.
2. **Degree audit**: the gap between the student's academic record and the requirements of the major is shown as completed, current and remaining courses.
3. **Graduation pipeline**: advisor builds and submits a plan, coordinator decides (Req 113), the student sees the status; exit exam requests follow the same advisor-then-coordinator route.
