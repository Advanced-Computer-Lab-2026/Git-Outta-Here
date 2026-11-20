# Academic Records & Graduation Frontend

Transcript and academic history, graduation plans, exit exam requests and mandatory course removals. Flows are traced Page → Component → Service → API endpoint. Request and response bodies are in `docs/api/students.md` and `docs/api/probation.md`; the graduation endpoints are listed under `graduationService` in `docs/frontend/page_map.md`.

## 1. Student

| Route | Page | What it does | Service |
| :--- | :--- | :--- | :--- |
| `/student/transcript` | `pages/student/TranscriptPage.jsx` | Renders the seasonal transcript as a table and downloads it as a PDF (Req 56). Calls the API with the stored token. | – |
| `/student/academic-records` | `pages/advisor/StudentAcademicRecordsPage.jsx` (with `studentId="me"`) | Academic records with the shared `Table`, tabs and a PDF download; the same page serves advisors and coordinators for a chosen student. | – |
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
| `/coordinator/requests/mandatory-removal` (and `/:requestId`) | `pages/coordinator/MandatoryRemovalRequestsPage.jsx` | `components/common/MandatoryRemoval/MandatoryRemovalRequestDetails.jsx`, `MandatoryRemovalStatus.jsx`, shared filter bar and `Table` | `mandatoryCourseService`: `GET /mandatory-courses/requests`, `GET /mandatory-courses/requests/:id`, `PATCH /mandatory-courses/requests/:id/respond` |

Mandatory removal requests are created from the advising schedule builder through `advisorService.requestMandatoryCourseRemoval` (Req 64; see `scheduling_planning.md`).

## Functionality

1. **Transcript rendering**: the backend's seasonal transcript data becomes a readable table with a PDF download.
2. **Degree audit**: the gap between the student's academic record and the requirements of the major is shown as completed, current and remaining courses.
3. **Graduation pipeline**: advisor builds and submits a plan, coordinator decides (Req 113), the student sees the status; exit exam requests follow the same advisor-then-coordinator route.

## Unused files in this area

`components/graduation/GraduationPlan.jsx`, `GraduationProgress.jsx`, `ExitExamRequest.jsx`, `components/advisor/GraduationPlan.jsx`, `components/student/TranscriptView.jsx` and `components/student/CourseList.jsx` have no importer; the pages above replaced them.
