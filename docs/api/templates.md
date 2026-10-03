# Schedule Templates API

Endpoints for creating and managing standard schedule templates used by coordinators to assign students to study groups.

## Endpoints

### 1. `POST /api/templates`
Creates a new standard schedule template.
- **Request Body**:
  ```json
  {
    "major": "CS",
    "semester": 4,
    "studyGroup": 1,
    "term": "TERM_ID",
    "slots": [
      { "courseCode": "CSEN 101", "day": "Sunday", "startTime": "08:00", "endTime": "10:00" },
      ...
    ]
  }
  ```
- **Logic**: Validates for timetable clashes (overlapping slots on the same day).
- **Response**:
  - **Status**: `201 Created`
  - **Body**: `{ "success": true, "data": { ...template }, "message": "Template created" }`
- **Possible Status Codes**:
  - `400 Bad Request`: Missing required fields or timetable clash detected.
  - `409 Conflict`: Template already exists for the given major/semester/group/term.

### 2. `PUT /api/templates/:id`
Updates an existing schedule template.
- **Request Body**: Partial template object (e.g., updated `slots`).
- **Logic**: Validates for timetable clashes in the new slot set.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...updatedTemplate }, "message": "Template updated" }`
- **Possible Status Codes**:
  - `400 Bad Request`: Timetable clash detected.
  - `404 Not Found`: Template not found.

### 3. `GET /api/templates`
Lists all schedule templates, sorted by creation date (descending).
- **Query Params**: Supports Mongoose-style filters (e.g., `?major=CS`).
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": [ ...templates ], "message": "Fetched templates" }`

### 4. `GET /api/templates/:id`
Fetches a specific template by ID.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...template }, "message": "Fetched template" }`
- **Possible Status Codes**: `404 Not Found`

### 5. `DELETE /api/templates/:id`
Deletes a schedule template.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": null, "message": "Template deleted" }`
