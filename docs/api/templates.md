# Schedule Templates API

Standard weekly schedules ("study groups") for Normal students, and the assignment of students to them. Requirements 28-30.

## General Information
- **Base URL**: `/api/templates`
- **Auth Header**: Required (JWT).
- **Roles**: `GET /` and `GET /:id` allow COORDINATOR and ADMINISTRATOR; every other route is **COORDINATOR only** (`403` otherwise).
- **Controller**: `templateController.js`; **Service**: `templateAssignmentService.js`; **Models**: `ScheduleTemplate.js`, `ProcessedSchedule.js`, `CourseSlot.js`.
- **Swap deadline (Req. 16, 17)**: `POST /:id/assign`, `POST /:id/unassign`, `POST /:id/move` and `DELETE /:id/students/:studentId` pass `swapDeadlineMiddleware.forTemplate`: once the swap deadline of the template's term has passed they answer `400` ("The swap deadline for <term> has passed. Students can no longer be assigned to or removed from groups."). Reading the roster stays open.
- A student is "on" a template when their `ProcessedSchedule` has the template's `term` and `studyGroup` and they match its `major` and `semester`; there is no separate link record.

## Template object
```json
{
  "_id": "665f...",
  "major": "CS",
  "semester": 3,
  "studyGroup": "1",
  "term": "Winter 2026",
  "slots": [
    { "slotId": "665a...", "courseCode": "CSEN 301", "componentType": "lecture", "groupNumber": "1",
      "day": "Sunday", "startTime": "08:15", "endTime": "09:45", "room": "H1" }
  ],
  "status": "ACTIVE",
  "assignedCount": 12
}
```
`major` is `CS` or `DMET`; `componentType` is `lecture`, `tutorial` or `lab`. `assignedCount` is added by the read endpoints. One template exists per `major + semester + studyGroup + term` (unique index).

## Endpoints

### 1. `POST /`
Creates a template (Req. 28).
- **Body**: `major`, `semester`, `studyGroup`, `term` (all required) and `slots`.
- **Logic**: refuses overlapping slots on the same day (`Timetable clash between X and Y on Day`); every slot with a `slotId` must belong to a **published** course offering; the template must hold **every published course offered to its major and semester in its term**, each with exactly the slots its credit hours need (a component the offering has fewer slots for is held to the slots it has): every 2 contact hours of a component is one slot, rounded up (a 4-hour lecture needs 2 lecture slots, a 3-hour one also 2, a 1- or 2-hour component 1), for example `Every course of the semester needs all its slots (every 2 credit hours is one slot). DE 101: lecture 1 of 2 slots; MATH 301: lecture 0 of 2 slots, tutorial 0 of 2 slots.`
- **Returns**: `201` with the template.
- **Errors**: `400` missing fields, a clash, a slot of an unpublished offering, or a course with too few or too many slots of a component; `409` a template for this major/semester/group/term already exists.

### 2. `PUT /:id`
Updates a template (Req. 29). Any template fields in the body; the same clash, published-offering and slots-per-component checks apply to `slots`.
- **Errors**: `404` unknown template; `409` when students are already assigned (`N students are assigned to this template, so it cannot be updated.`); `400` clash or unpublished slot.

### 3. `GET /`
Lists templates (newest first), filtered by any template field in the query string (for example `?term=Winter 2026&major=CS`). Each item carries `assignedCount`.

### 4. `GET /:id`
One template with `assignedCount`. **Errors**: `404`.

### 5. `GET /:id/students`
The roster of a template (Req. 30).
- **Returns**: `{ template: { _id, major, semester, studyGroup, term }, assignedCount, seatsLeft, capacity, assigned: [{ _id, studentId, fullName }], unassigned: [...], moveTargets: [{ _id, studyGroup, seatsLeft }] }`.
- `seatsLeft` is the tightest slot of the template (`maxCapacity - assignedCount`); `null` means no limit. `unassigned` are Normal students of the same major and semester with no schedule this term; `moveTargets` are the sibling templates of the same major, semester and term.

### 6. `POST /:id/assign`
Assigns students.
- **Body**: `studentIds` (specific students) or `count` (the next N unassigned students by student ID).
- **Logic**: seats are reserved in every slot of the template at once (all or none, atomic); then each student gets a `Processed` schedule copy of the slots, `studyGroup`, workflow status `Schedule Assigned` and an audit entry (`PROCESSED`).
- **Returns**: `200` `{ assigned: N }`.
- **Errors**: `400` neither a positive `count` nor non-empty `studentIds`; `404` unknown template; `409` not enough seats (`Only N seats left in this template`), not enough unassigned students, a student no longer available, or the template filled up while assigning (nothing is assigned).

### 7. `POST /:id/unassign`
Removes the first N assigned students (by student ID).
- **Body**: `{ "count": N }`. Deletes their schedules, frees their seats and resets their workflow status.
- **Returns**: `200` `{ removed: N }`. **Errors**: `400` invalid count; `404` unknown template; `409` fewer than N students assigned.

### 8. `POST /:id/move`
Moves one student to another template of the same major, semester and term.
- **Body**: `{ "studentId": "...", "toTemplateId": "..." }`.
- **Logic**: reserves the new seats first, then releases the old ones and writes the new schedule, so a full target never strands the student.
- **Errors**: `400` missing fields, the same template, or a different major/semester/term; `404` unknown template or student not on the source template; `409` target full (`Group N is full`).

### 9. `DELETE /:id/students/:studentId`
Takes one student off the template (frees the seats; the student returns to the unassigned pool).
- **Returns**: `200`. **Errors**: `404` unknown template or student not assigned to it.
