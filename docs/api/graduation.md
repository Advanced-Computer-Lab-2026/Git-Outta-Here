# Graduation & Requirements API

Endpoints for tracking degree progress and handling graduation-related requests.

## Endpoints

### 1. `GET /api/graduation/plan`
Retrieves the current graduation plan and progress for the student.
- **Response**: `200 OK` (Plan details and percentage completion).

### 2. `POST /api/graduation/plan`
Submits a proposed graduation plan for advisor approval.
- **Request Body**: `{ "termPlans": [...] }`
- **Status**: `201 Created`

### 3. `POST /api/mandatory-courses/removal-request`
Requests a waiver for a mandatory course.
- **Request Body**: `{ "courseCode": "...", "reason": "...", "evidenceUrl": "..." }`
- **Status**: `201 Created`

### 4. `POST /api/exit-exams/register`
Applies for the final graduation exit exam.
- **Request Body**: `{ "studentId": "...", "examDate": "..." }`
- **Status**: `201 Created`

### 5. `GET /api/exit-exams/status`
Checks the status of the exit exam application.
- **Response**: `200 OK` (Status: Pending | Approved | Rejected).
