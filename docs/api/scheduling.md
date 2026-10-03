# Scheduling API

Endpoints for managing student schedules, assignments, and slot modifications.

## Schedule Management

### 1. `POST /api/schedules/assign-group` (Coordinator Only)
Assigns a student to a standard schedule group based on a template.
- **Request Body**:
  ```json
  {
    "studentId": "STUDENT_ID",
    "studyGroup": 1,
    "term": "TERM_ID"
  }
  ```
- **Response**: `200 OK`
- **Possible Status Codes**: `404` (Student not found or Template not found).

### 2. `GET /api/schedules/:studentId/weekly`
Fetches the most recent processed schedule for a student.
- **Response**:
  - **Status**: `200 OK`
  - **Body**:
    ```json
    {
      "student": "ID",
      "term": "ID",
      "slots": [
        { "courseCode": "CSEN 101", "day": "Sunday", "startTime": "08:00", "endTime": "10:00", "room": "R1" }
      ],
      "scheduleStatus": "Processed | Ready for Student Review"
    }
    ```
- **Possible Status Codes**: `403` (Forbidden if not owner/staff or if status is not yet available for review).

### 3. `GET /api/schedules/:studentId/courses`
Fetches a list of registered courses and total credit hours.
- **Response**: `{ "courses": [...], "totalCreditHours": 15 }`

### 4. `GET /api/schedules/:studentId/swap-eligible-groups` (Student Only)
Returns other study groups that have the exact same course set.
- **Response**: `Array<{ groupNumber: number, schedule: Array<Slot> }>`

---

## Slot Modification & Swaps

### 1. `POST /api/slot-changes`
Submit a request to change a course time slot.
- **Request Body**: `{ "studentId": "...", "courseCode": "...", "newSlot": { ... } }`
- **Status**: `201 Created`

### 2. `POST /api/swaps`
Initiate a slot swap request with another student.
- **Request Body**: `{ "studentId": "...", "targetStudentId": "...", "courseCode": "..." }`
- **Status**: `201 Created`
