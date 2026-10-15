# Academic Records & Graduation Frontend

This section describes the frontend implementation of academic history, transcript viewing, and graduation tracking.

## Related Files

### 1. Pages
#### Student Views
- **`TranscriptPage.jsx`**: Interface for viewing and downloading the academic transcript.
- **`GraduationPage.jsx`**: View for tracking graduation progress and submitting exit exam requests.
- **`CoursesPage.jsx`**: View for registered courses and credit hour tracking.

#### Advisor Views
- **`GraduationPlansPage.jsx`**: Interface for reviewing and approving student graduation paths.

### 2. Components
#### `components/graduation/`
- **`GraduationProgress.jsx`**: Visual progress bars and milestones.
- **`GraduationPlan.jsx`**: A detailed list of required vs completed courses.
- **`ExitExamRequest.jsx`**: Form for applying for the senior exit exam.

#### `components/student/`
- **`TranscriptView.jsx`**: The rendered transcript document.
- **`CourseList.jsx`**: List of courses with credit details.

### 3. Services
- **`graduationService.js`**: API calls for graduation plans and exit exams.
- **`mandatoryCourseService.js`**: API calls for requesting course removals/waivers.
- **`studentService.js`**: API calls for academic history and profile records.

### 4. Utils
- **`formatUtils.js`**: Helper for formatting GPA, credit hours, and transcript dates.

## Functionality
The frontend manages the "Proof of Progress" for students:
1.  **Transcript Rendering**: Transforming the backend's seasonal transcript data into a readable table view and triggering the PDF download.
2.  **Degree Audit**: Visualizing the gap between the student's current `AcademicRecord` and the requirements for their major.
3.  **Graduation Pipeline**: Providing a structured flow for the final steps of the degree (Exit Exam $\rightarrow$ Graduation Plan Approval).
