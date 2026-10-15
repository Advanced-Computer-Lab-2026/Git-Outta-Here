# Offerings API

Handles the specific delivery of courses within an academic term, including time slots and room assignments.

## General Information
- **Base URL**: `/api/offerings`
- **Auth Header**: Required (JWT)
- **Access Control**: **Administrator only**.

---

## Endpoints

### 1. `POST /`
Creates a new course offering.
- **Request Body**:
  ```json
  {
    "courseId": "COURSE_ID",
    "termId": "TERM_ID",
    "instructors": ["Dr. Smith", "Dr. Jones"],
    "eligibleGroups": [
      { "major": "CS", "semester": 5 },
      { "major": "DMET", "semester": 5 }
    ],
    "slots": [
      {
        "type": "lecture",
        "groupNumber": 1,
        "day": "Sunday",
        "startTime": "08:00",
        "endTime": "10:00",
        "room": "L101",
        "maxCapacity": 50
      }
    ]
  }
  ```
- **Response**: `201 Created` with the created offering and its slots.
- **Error Codes**:
  - `400 Bad Request`: Validation failed (e.g., invalid time format, missing instructor).
  - `404 Not Found`: Course or Term not found.
  - `409 Conflict`: Course already offered in this term, or room conflict detected.

### 2. `GET /`
Lists offerings for a term.
- **Query Parameters**:
  - `termId` (Required): The ID of the academic term.
  - `status` (`draft` | `published`): Filter by publication status.
- **Response**: `200 OK` with an array of offerings, each including a **capacity summary** (total capacity, assigned count, remaining).

### 3. `GET /:id`
Fetches details for a specific offering, including all its slots and a capacity summary.
- **Response**: `200 OK` or `404 Not Found`.

### 4. `GET /:id/slots`
Fetches only the time slots associated with an offering.
- **Response**: `200 OK` with an array of slots.

### 5. `POST /:id/slots`
Adds a new time slot to an existing offering.
- **Request Body**: Slot details (`type`, `groupNumber`, `day`, `startTime`, `endTime`, `room`, `maxCapacity`).
- **Error Codes**: `409 Conflict` if the group number is duplicated within the offering or if a room conflict is detected in the term.

### 6. `DELETE /:id`
Deletes an offering and all its slots.
- **Error Codes**: `409 Conflict` if any slot has assigned students.

### 7. `DELETE /:id/slots/:slotId`
Deletes a specific slot.
- **Error Codes**: `409 Conflict` if the slot has assigned students.

### 8. `PATCH /:id/publish` (or `/publication`)
Toggles the publication status between `draft` and `published`.
- **Request Body**: `{ "status": "published" }`
- **Error Codes**: `409 Conflict` if trying to unpublish an offering that has assigned students.

### 9. `PUT /:id`
Updates offering details (instructors, eligible groups, status).

### 10. `PUT /:id/slots/:slotId`
Updates a specific slot's time, room, or capacity.
- **Error Codes**: `409 Conflict` if the new capacity is less than the current `assignedCount`, or if a room conflict is detected.
