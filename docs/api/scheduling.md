# Scheduling API

Handles the assignment, retrieval, and modification of student schedules.

## General Information
- **Base URL**: `/api/schedule`
- **Auth Header**: Required (JWT)

---

## Endpoints

### 1. `POST /assign-group`
Assigns a normal student to a standard schedule group based on a template.
- **Auth**: **Coordinator only**.
- **Request Body**:
  ```json
  {
    "studentId": "64-12345",
    "studyGroup": "1",
    "term": "TERM_ID"
  }
  ```
- **Response**: `200 OK` with the updated student record and the `ProcessedSchedule`.
- **Error Codes**: `404 Not Found` if the student or the corresponding template for their major/semester is not found.

### 2. `GET /:studentId/weekly`
Retrieves the processed weekly calendar for a student.
- **Auth**: Owner (Student) or Staff.
- **Status Gating**: 
  - `NORMAL` students only see schedules with status `Processed`.
  - `ADVISING` students see schedules with status `Ready for Student Review` or `Processed`.
- **Response**: `200 OK` with the `ProcessedSchedule` object.

### 3. `GET /:studentId/courses`
Returns the list of courses the student is registered for and the total credit hours.
- **Auth**: Owner (Student).
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "courses": [
        { "courseCode": "CSEN 101", "courseName": "...", "creditHours": 3 },
        ...
      ],
      "totalCreditHours": 15
    }
  }
  ```

### 4. `GET /:studentId/courses/:courseCode`
Fetches the specific time slots for a given course in a student's schedule.
- **Auth**: Owner (Student).
- **Response**: `200 OK` with a list of matching slots.

### 5. `GET /:studentId/swap-eligible-groups`
Identifies other study groups in the same term that have the exact same course set as the student.
- **Auth**: `NORMAL` students only.
- **Response**: `200 OK` with an array of eligible groups and their schedules.

### 6. Generic CRUD
- `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` (Standard management of schedule records).
