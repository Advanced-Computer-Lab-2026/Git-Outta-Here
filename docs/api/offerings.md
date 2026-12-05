# Offerings API

Handles the specific delivery of courses within an academic term, including time slots and room assignments.

## General Information
- **Base URL**: `/api/offerings`
- **Auth Header**: Required (JWT)
- **Access Control**: `GET /`, `GET /:id` and `GET /:id/slots` are open to ADMINISTRATOR, COORDINATOR and ADVISOR (advisors browse published offerings while building schedules); every route that changes data is **ADMINISTRATOR only**.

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
- **Error Codes**: `400 Bad Request` if the course has no hours of that type. `409 Conflict` if the group already has all the slots of that type it needs (one per 2 contact hours, e.g. 2 tutorials for German), or if a room or instructor conflict is detected in the term. Editing a slot into a full group is also a `409`.

### 6. `DELETE /:id`
Deletes an offering and all its slots.
- **Error Codes**: `409 Conflict` if any slot has assigned students.

### 7. `DELETE /:id/slots/:slotId`
Deletes a specific slot.
- **Error Codes**: `409 Conflict` if the slot has assigned students.

### 8. `PATCH /:id/publish` (or `/publication`)
Toggles the publication status between `draft` and `published`.
- **Request Body**: `{ "status": "published" }`
- **Error Codes**: `409 Conflict` if trying to unpublish an offering that has assigned students, or whose slots are still listed in a draft schedule (Draft, Ready for Student Review, Ready to Process, Reopened) or a processed schedule (Req. 27). The `details` array names what blocks it. Unpublishing an offering that is already a draft is a no-op. The same check applies to `PUT /:id` with `publicationStatus: "draft"`.
- **Publishing needs complete groups**: `400 Bad Request` when a draft offering is published while it has no slots, or while any group that has a slot is missing slots of a component the course has (each group needs one slot per 2 contact hours of every component, the same `slotsPerGroup` rule as `POST /:id/slots`). The message names each incomplete group, for example `Cannot publish CSEN 401: every group needs all its slots. Group 3: lecture 0 of 1.`, and `details` lists them. The same check applies to `PUT /:id` with `publicationStatus: "published"`. Offerings that are already published are not re-checked.

### 9. `PUT /:id`
Updates offering details (instructors, eligible groups, status).

### 10. `PUT /:id/slots/:slotId`
Updates a specific slot's time, room, or capacity.
- **Error Codes**: `409 Conflict` if the new capacity is less than the current `assignedCount`, or if a room conflict is detected.

### Summer term offerings (Req. 130, 133)
The offerings of a Summer term (a term with Summer settings) are its voting list.
- **Voting-list lock**: once voting starts, `POST /`, `DELETE /:id` and `POST /duplicate` into that term answer `409`.
- **Publishing** (`PATCH /:id/publish` or `PUT /:id`, with `minEnrollment` in the body): only after the voting deadline and before the registration deadline and finalization, only with at least `summer.minVotes` votes (`409 Ineligible to Offer: ...`), and with a whole `minEnrollment` of at least 1 that the groups can hold (`400`). The first publication of the term notifies the advising students that registration is open (Req. 146).
- **Registered students**: while anyone holds a seat or waits, the offering cannot be unpublished, cancelled, deleted or have its slot times changed (`409`).
- **Cancelled**: `publicationStatus: "cancelled"` is set by finalization (Req. 135). A cancelled offering cannot be reopened, and its slots no longer count in room and instructor conflicts.
- Vote totals and enrolment per offering come from `GET /api/summer/terms/:termId/results` ([summer.md](summer.md)).

### 11. `POST /duplicate`
Copies the offerings of one term into another (Req. 24).
- **Body**: `{ "targetTermId": "...", "sourceTermId": "..." }` or `{ "targetTermId": "...", "sourceYear": 2026, "sourceSeason": "Winter" }`.
- **Logic**: for every source offering whose course has no offering in the target term yet, creates a **draft** offering (same instructors and eligible groups) and copies its slots with `assignedCount` reset to 0. Courses that already have an offering in the target term are skipped. If anything fails the partly created offering is removed. Afterwards the new slots are checked for schedule conflicts in the target term.
- **Returns**: `200 OK` `{ created: [courseCodes], skipped: [courseCodes], conflicts: [...], message? }`.
- **Error Codes**: `400` missing `targetTermId`, missing source selector, or source and target are the same term; `404` source or target term not found.
