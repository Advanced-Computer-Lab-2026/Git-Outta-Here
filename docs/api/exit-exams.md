# Exit Exams API

Endpoints for managing senior exit exam registrations and results.

## Endpoints

### 1. `GET /api/exit-exams`
Fetches all exit exam registrations.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": [], "message": "Fetched successfully" }`

### 2. `GET /api/exit-exams/:id`
Fetches a specific exit exam record.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { "id": "..." }, "message": "Fetched record" }`

### 3. `POST /api/exit-exams`
Creates a new registration for an exit exam.
- **Request Body**: Registration details (Student, Exam Date, etc.).
- **Response**:
  - **Status**: `201 Created`
  - **Body**: `{ "success": true, "data": { ...exam }, "message": "Created successfully" }`

### 4. `PUT /api/exit-exams/:id`
Updates an exit exam record (e.g., updating the score).
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...updatedExam }, "message": "Updated successfully" }`

### 5. `DELETE /api/exit-exams/:id`
Removes an exit exam record.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { "id": "..." }, "message": "Removed successfully" }`
