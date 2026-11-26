# Slot-Change and Mandatory-Removal Requests API

The decision side of two request types: single-slot change requests (Req. 40-48) and mandatory-course removal requests (Req. 64-69). Students create slot-change requests through `/api/schedules/slots/...` (see [scheduling.md](scheduling.md)); advisors create removal requests through `POST /api/advisors/students/:studentIdentifier/request-mandatory-course-removal` (see [advisors.md](advisors.md)).

## General Information
- **Base URLs**: `/api/slot-changes` and `/api/mandatory-courses`
- **Auth Header**: Required (JWT).
- **Controllers**: `slotChangeController.js`, `mandatoryCourseController.js`; **Services**: `slotChangeService.js`, `advisingService.js` (`processRemovalRequest`); **Models**: `SlotChangeRequest`, `MandatoryCourseRemovalRequest`.
- Routes with roles: [endpoint_index.md](endpoint_index.md).

---

## Slot-change requests (`/api/slot-changes`)

Statuses: `Pending`, `Approved`, `Rejected`, `Withdrawn`. A pending request is rejected automatically (with an expiry note in `advisorResponse`) once its term's advising deadline has passed; this is checked when requests are listed, opened or decided, and by a scheduler every 15 minutes.

### `GET /advising-requests` (ADVISOR, COORDINATOR, Req. 43-45)
Requests of **advising** students. An advisor sees only their assigned students; a coordinator sees all.
- **Query** (all optional, combinable): `query` (student ID, student name or course code), `status`, `advisor` (an advisor id or `me`), `course` (course code, exact), `date` (submission day, `YYYY-MM-DD`). Search text and course are matched literally (special characters have no pattern meaning); an invalid advisor id returns an empty list.
- **Performance**: the rows come from one aggregation query (request, student, advisor and names). The advising-deadline check (expiring pending requests) does not delay the list: it is started in the background at most once a minute, besides the scheduler that runs it every 15 minutes, so a request may still show `Pending` for a few seconds right after a deadline. Opening or deciding a request runs the check first and waits for it.
- **Returns**: `200` array of `{ _id, studentId, studentName, advisorName, courseCode, componentType, currentGroup, preferenceNote, status, advisorResponse, submittedAt }`, newest first.

### `GET /advising-requests/:id` (ADVISOR, COORDINATOR, Req. 46)
Details of one request with the student's current slot and the alternative slots of the same course and component.
- **Returns**: `{ request, schedule: { kind, term, slots }, currentSlot, alternatives: [{ slotId, groupNumber, day, startTime, endTime, room, maxCapacity, assignedCount, remainingCapacity, isAvailable, hasClash, clashWith }] }`. `isAvailable` is false when no seat is left; `hasClash` marks a timetable clash with the rest of the schedule.
- **Errors**: `403` an advisor who is not assigned to the student; `404` request not found.

### `POST /advising-requests/:id/decision` (ADVISOR, COORDINATOR, Req. 47-48)
- **Body**: `{ "decision": "approve" | "reject", "responseNote": "optional", "replacementSlotId": "required to approve" }`.
- **Reject**: status `Rejected`, the note is stored, the schedule is unchanged. If it was the student's last pending request, the workflow status returns to `Ready for Student Review`.
- **Approve**: the replacement slot must be of the same component type, belong to a published offering, have a free seat and not clash with the schedule. The seat of the new slot is reserved atomically, the seat of the slot being left is released, the schedule (draft or processed) is updated and the previous slot is recorded. The student is notified either way. In the request details, `currentSlot` of an approved request is that previous slot: its group, day, time and room are the recorded ones, while `maxCapacity`, `assignedCount` and `remainingCapacity` are read from the slot as it is now (the recorded numbers are used only if the slot has since been deleted).
- **Errors**: `400` invalid decision, missing replacement, wrong type, unpublished offering, clash, or the request is not pending; `403` advisor not assigned to the student; `404` request, schedule or slot not found; `409` the replacement slot is full.

### `GET /` (COORDINATOR)
Pending slot-change requests with the student's name (used by the coordinator's Pending Work page).

---

## Mandatory-course removal requests (`/api/mandatory-courses`)

Statuses: `PENDING`, `APPROVED`, `REJECTED`, `EXPIRED`. All routes are COORDINATOR only. **Expiry (Req. 16, 17)**: a request does not name a term, so every `PENDING` request submitted before the latest advising deadline that has passed becomes `EXPIRED` (response note "Expired: advising deadline passed") and the student's workflow status is recalculated (`services/removalRequestExpiryService.js`; 15 seconds after start and every 15 minutes, and before the list, the details, a decision and the advisor's mandatory candidates are read). The course stays mandatory. An approved removal that was undone (`POST /api/advisors/students/:studentIdentifier/restore-mandatory-course`, see [advisors.md](advisors.md)) keeps `APPROVED` and has `restoredAt`/`restoredBy` set; it no longer removes the course. A coordinator can also remove a course directly with `POST /api/advisors/students/:studentIdentifier/remove-mandatory-course`; that removal is stored here as an approved request (`metadata.source: "COORDINATOR_DIRECT"` when no advisor request existed).

### `GET /requests` (Req. 65-67)
List with search and filters.
- **Query**: `q` (student ID, student or advisor name or email, course code or name), `advisorId`, `status`, `date` (`YYYY-MM-DD`) or `from`/`to` (submission range), `page` (default 1), `limit` (default 100, max 500).
- **Returns**: `{ items: [{ id, status, reason, submittedAt, responseNote, respondedAt, student, course, advisor }], total, page, pageSize, totalPages }`.

### `GET /requests/:id` (Req. 68)
One request with the student (`studentId`, `fullName`, `gucEmail`, `faculty`, `major`, `currentSemester`, `gpa`, `academicStanding`), the course (with `prerequisites`) and the advisor. It also returns `respondedAt`, the decision date (`null` while the request is pending). **Errors**: `400` invalid id; `404`.

### `PATCH /requests/:id/respond` (Req. 69)
- **Body**: `{ "status": "APPROVED" | "REJECTED", "note": "required" }`.
- **Rules**: the note is required; only a `PENDING` request can be decided (an expired one answers `400`).
- **Effect**: the decision, note, time and coordinator are stored and the student's workflow status is recalculated. On approval the course is removed from every draft of the student, the seats of its slots are released, and the course cannot be re-added to a schedule unless the removal is undone.
- **Errors**: `400` invalid status, missing note or already decided; `404` request not found.
