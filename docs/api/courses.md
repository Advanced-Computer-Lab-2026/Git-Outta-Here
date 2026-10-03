# Courses & Offerings API

Endpoints for managing the master course catalog and term-specific offerings.

## Course Catalog Endpoints

### 1. `GET /api/courses`
Fetches all active courses in the master catalog.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `Array<Course>`
    ```json
    [
      {
        "courseCode": "CSEN 901",
        "courseName": "Course Name",
        "creditHours": 3,
        "courseType": "core | elective | huma",
        "faculty": "MET",
        "major": "CS | DMET | BOTH",
        "recommendedSemesters": [1, 2]
      }
    ]
    ```

### 2. `POST /api/courses`
Creates a new course in the catalog.
- **Request Body**: `{ "courseCode": "...", "courseName": "...", "creditHours": 3, "courseType": "..." }`
- **Status**: `201 Created`
- **Possible Status Codes**: `400` (Missing fields), `409` (Duplicate code).

### 3. `POST /api/courses/import`
Bulk upload courses via CSV.
- **Request Body**: `multipart/form-data` (File)
- **Status**: `200 OK`

---

## Course Offering Endpoints (Admin Only)

### 1. `POST /api/offerings`
Creates a specific offering for a course in a given term.
- **Request Body**:
  ```json
  {
    "courseId": "ID",
    "termId": "ID",
    "instructors": ["Name 1", "Name 2"],
    "eligibleGroups": [{ "major": "CS", "semester": 1 }],
    "slots": [
      { "type": "lecture", "groupNumber": 1, "day": "Sunday", "startTime": "08:00", "endTime": "10:00", "room": "R101", "maxCapacity": 40 }
    ]
  }
  ```
- **Response**: `201 Created` (Returns offering details + slot summary)
- **Possible Status Codes**: `400` (Validation failed), `404` (Course/Term not found), `409` (Room conflict or duplicate offering).

### 2. `GET /api/offerings?termId={termId}`
List all offerings for a term.
- **Response**: `200 OK` (List of offerings with populated course data and capacity summaries).

### 3. `PATCH /api/offerings/:id/publish`
Toggles visibility of an offering.
- **Request Body**: `{ "status": "draft | published" }`
- **Status**: `200 OK`
- **Possible Status Codes**: `409` (Cannot unpublish if students are already assigned).

### 4. `PUT /api/offerings/:id/slots/:slotId`
Update a specific time slot.
- **Request Body**: `{ "room": "...", "startTime": "...", "endTime": "...", "maxCapacity": ... }`
- **Status**: `200 OK`
- **Possible Status Codes**: `409` (Room conflict or capacity reduction below current assignments).
