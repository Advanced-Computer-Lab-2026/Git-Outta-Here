# Graduation Tracking & Requests
This section covers the student's journey toward graduation, including requirements and final exam requests.

## Related Files

### 1. Services: `graduationService.js`, `exitExamService.js`, `mandatoryCourseService.js`
Abstraction over the graduation-related API endpoints.
- **`graduationService`**:
  - `getPlan()` $\rightarrow$ `GET /graduation/plan` (Fetches current progress and requirements)
  - `submitPlan(plan)` $\rightarrow$ `POST /graduation/plan` (Submits proposed plan for advisor review)
- **`exitExamService`**:
  - `register(data)` $\rightarrow$ `POST /exit-exams/register` (Applies for the final exam)
  - `getStatus()` $\rightarrow$ `GET /exit-exams/status` (Checks application approval status)
- **`mandatoryCourseService`**:
  - `requestRemoval(data)` $\rightarrow$ `POST /mandatory-courses/removal-request` (Requests a waiver for a required course)

### 2. Components & Pages
- **`GraduationPlan.jsx`**: Interface for visualizing required credits and plotting a multi-term plan.
- **`GraduationProgress.jsx`**: Displays the percentage of degree completion via progress bars.
- **`ExitExamRequest.jsx`**: Form for submitting exam registration details.

## Functionality
Monitors academic milestones:
- **Progress Visualization**: Using progress bars to show how close a student is to graduating.
- **Plan Review**: Allowing advisors to audit a student's long-term academic path.
- **Exit Exam Application**: Interface for students to apply for the final graduation exam.
- **Waiver Requests**: Requesting the removal of mandatory courses.
