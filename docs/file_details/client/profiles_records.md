# User Profiles & Academic Records
This section covers the management of student and advisor identities, including transcripts and personal details.

## Related Files

### 1. Services: `studentService.js` & `userService.js`
Handles the retrieval and update of user and academic profiles.
- **`studentService`**:
  - `getProfile()` $\rightarrow$ `GET /students/profile` (Fetches current student's data)
  - `getTranscript()` $\rightarrow$ `GET /students/transcript` (Fetches completed course history)
  - `getAdviseeList(advisorId)` $\rightarrow$ `GET /students/advisees/:id` (Fetches roster for advisor)
- **`userService`**:
  - `getAll(params)` $\rightarrow$ `GET /users` (General user list)
  - `getById(id)` $\rightarrow$ `GET /users/:id`
  - `create(data)`, `update(id, data)`, `delete(id)` $\rightarrow$ Standard CRUD for user accounts.

### 2. Components & Pages
- **`StudentProfile.jsx`**: Form for updating personal information.
- **`TranscriptView.jsx`**: Read-only display of grades and earned credits.
- **`AdviseeList.jsx`**: The advisor's dashboard showing their assigned students.
- **`StudentDetails.jsx`**: A consolidated view of a student's status, advisor, and current schedule.

## Functionality
Handles personal and academic data:
- **Profile Management**: Allowing users to update their contact information.
- **Transcript Viewing**: Visualizing completed courses and grades.
- **Advisor Dashboard**: Allowing advisors to browse their list of assigned students.
- **Detail Views**: Consolidating all info about a student (schedule, GPA, advisor) into one view.
