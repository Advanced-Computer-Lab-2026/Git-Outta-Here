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
  - Required columns: `courseCode`, `courseName`, `creditHours`, `courseType`, `offeringSeason`. Header names are case-sensitive; a UTF-8 BOM (added by Excel) is ignored.
  - `creditHours`: Whole number from 1 to 8
  - `courseType`: `core`, `elective`, or `huma` (any capitalization)
  - `recommendedSemesters`: Optional. Comma-separated numbers 1-10 (e.g., "5,6"). Calculated from the course code when empty. Winter-only courses need odd semesters, Spring-only courses even ones.
  - `offeringSeason`: `Winter`, `Spring`, or `Summer`, comma-separated (any capitalization)
  - `faculty`: Optional department name (defaults to `MET`)
  - `major`: Optional. `CS`, `DMET`, or `BOTH` (defaults to `BOTH`)
  - `prerequisites`: Comma-separated course codes (can be empty)
  - `lectureHours`, `tutorialHours`, `labHours`: Optional whole numbers. Their total cannot exceed `creditHours`. When all are empty or 0 they are calculated from `creditHours`.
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
  - `400 Bad Request`: Nothing is imported. `message` says what is wrong and how to fix it. File-level problems (no file, an Excel file instead of a CSV, missing header columns, no data rows) return only `message`. Row problems also return `errors`:
    ```json
    {
      "success": false,
      "message": "Nothing was imported.",
      "errors": [
        {
          "row": 4,
          "courseCode": "CSEN 401",
          "problems": ["Course type is \"mandatory\". Use core, elective or huma."]
        }
      ]
    }
    ```
    `row` is the line number in the file, with the header as row 1.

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

## Delete and CSV rules

- `DELETE /api/courses/:id` answers `409` when the course has offerings.
- `POST /api/courses/import-csv` reports a course code that appears twice in the file as a row error and imports nothing.
- Templates (`/api/templates`) accept only slots of published offerings (`400` otherwise); `assign-group` answers `409` when the group has no seats left and releases the old group's seats when a student is moved.
