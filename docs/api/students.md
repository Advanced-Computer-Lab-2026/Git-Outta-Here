# Students & Advisors API

Endpoints for managing academic profiles and advisor-student assignments.

## Student Management

### 1. `GET /api/students`
Fetches a list of students with their current workflow status and assigned advisor.
- **Response**: `200 OK` (List of students with `fullName`, `gucEmail`, `studentId`, `major`, `workflowStatus`, `advisor`).

### 2. `GET /api/students/search?query={query}`
Search for students by ID, Name, or Email.
- **Response**: `200 OK` (Filtered list of students).

### 3. `PATCH /api/students/:id/advisor` (Coordinator Only)
Assigns a new advisor to a student.
- **Request Body**: `{ "advisorId": "ADVISOR_ID" }`
- **Response**: `200 OK`
- **Possible Status Codes**: `400` (Inactive student/advisor), `404` (Not found).

---

## Advisor Management

### 1. `POST /api/advisors`
Invites a staff member to be an advisor.
- **Request Body**: `{ "email": "staff@guc.edu.eg" }`
- **Response**: `201 Created` (Triggers an invitation email with a setup token).
- **Possible Status Codes**: `400` (Invalid email), `404` (Not in university registry).

### 2. `DELETE /api/advisors/:id`
Removes an advisor (Soft delete).
- **Action**: Sets advisor to `REMOVED`, User to `INACTIVE`, and unassigns all students.
- **Status**: `200 OK`

### 3. `GET /api/advisors/advisingstudents` (Advisor Only)
Fetches the list of students currently assigned to the authenticated advisor.
- **Response**: `200 OK` (List of students including `blocking` status like PROBATION).
