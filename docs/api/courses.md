# Courses API

Handles the global course catalog and bulk imports.

## General Information
- **Base URL**: `/api/courses`
- **Auth Header**: Required (JWT)

---

## Endpoints

### 1. `POST /import-csv`
Imports multiple courses from a CSV file.
- **Request Body**: `multipart/form-data`
  - `file`: CSV file
- **CSV Column Requirements**:
  - `courseCode`: Unique identifier (e.g., "CSEN 901")
  - `courseName`: Full name of the course
  - `creditHours`: Valid number
  - `courseType`: `core`, `elective`, or `huma`
  - `recommendedSemesters`: Comma-separated numbers 1-10 (e.g., "5,6")
  - `offeringSeason`: `Winter`, `Spring`, or `Summer` (comma-separated)
  - `faculty`: Department name
  - `major`: `CS`, `DMET`, or `BOTH`
  - `prerequisites`: Comma-separated course codes (can be empty)
- **Response**:
  - **Status**: `201 Created`
  - **Body**:
    ```json
    {
      "success": true,
      "data": {
        "matched": 10,
        "inserted": 5,
        "modified": 5
      },
      "message": "Successfully imported X courses!"
    }
    ```
- **Error Codes**:
  - `400 Bad Request`: No file uploaded, or CSV validation failed. Returns an `errors` array detailing problematic rows.

### 2. `GET /`
Fetches all active courses.
- **Query Parameters**:
  - `includeInactive` (`true` | `false`): If true, returns all courses regardless of status.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": [ { "courseCode": "...", ... }, ... ], "message": "Fetched successfully" }`

### 3. `GET /:id`
Fetches a single course by its MongoDB ID.
- **Response**: `200 OK` or `404 Not Found`.

### 4. `POST /`
Creates a new course.
- **Request Body**: `{ "courseCode": "...", "courseName": "...", "creditHours": 3, "courseType": "core" }`
- **Error Codes**: `409 Conflict` if `courseCode` already exists.

### 5. `PUT /:id`
Updates course details.
- **Request Body**: Partial course object.
- **Error Codes**: `409 Conflict` if the new `courseCode` is already used by another course.

### 6. `DELETE /:id`
Removes a course from the catalog.
- **Response**: `200 OK` or `404 Not Found`.
