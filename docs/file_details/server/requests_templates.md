# Requests and Schedule Templates

Trace for the decision side of slot-change requests, mandatory-course removal requests, and the standard schedule templates. HTTP contract: [`requests.md`](../../api/requests.md) and [`templates.md`](../../api/templates.md).

## 1. Slot-change requests

### Routes: `routes/slotChangeRoutes.js` (`/api/slot-changes`)
- `GET /advising-requests` (ADVISOR, COORDINATOR) -> `slotChangeController.listAdvisingRequests`
- `GET /advising-requests/:id` (ADVISOR, COORDINATOR) -> `slotChangeService.getRequestDetails(id, req.user)`
- `POST /advising-requests/:id/decision` (ADVISOR, COORDINATOR) -> `slotChangeService.decideRequest(id, decision, note, replacementSlotId, req.user)`
- `GET /` (COORDINATOR) -> `slotChangeController.getAll` (pending requests)

### Controller and service
- `listAdvisingRequests`: scopes the visible students (an advisor: assigned students only), builds the filters (`query`, `status`, `advisor`, `course`, `date`), expires past-deadline requests first.
- `slotChangeService.getRequestDetails`: loads the request, checks `assertActorMayAccess` (an advisor must be assigned to the student, else `403`), finds the student's schedule (draft first, then processed), the slot being left and the alternative slots of the same course and component with remaining capacity and timetable clash.
- `slotChangeService.decideRequest`: rejects or approves. Approval validates the replacement (same component type, published offering, no clash), finds the slot being left (through its `slotId`, or through offering, component and group for draft entries that carry no `slotId`), reserves the new seat with a conditional update (`409` when full), releases the old seat, rewrites the schedule slot, records `previousSlot` and `replacementSlot`, re-synchronizes draft and processed copies, recalculates the student's workflow status and notifies the student.
- `expirePastDeadlineRequests`, `startExpirationScheduler`, `stopExpirationScheduler`: pending requests whose term's advising deadline has passed become `Rejected` with an expiry note as `advisorResponse`, and the affected students' workflow status is recalculated; the scheduler runs every 15 minutes (not in tests).

### Student side
`swapController.submitSlotChange`, `getMySlotRequests`, `withdrawSlotRequest` (routes in `scheduleRoutes.js`, see `scheduling_planning.md`).

### Models
`SlotChangeRequest.js` (`student`, `courseCode`, `componentType`, `currentGroup`, `term`, `status`, `advisorResponse`, `replacementSlot`, `previousSlot`), `ProcessedSchedule.js`, `DraftSchedule.js`, `CourseSlot.js`.

## 2. Mandatory-course removal requests

### Routes: `routes/mandatoryCourseRoutes.js` (`/api/mandatory-courses`, COORDINATOR)
- `GET /requests` -> `mandatoryCourseController.listRequests`
- `GET /requests/:id` -> `getRequestById`
- `PATCH /requests/:id/respond` -> `respondToRequest`

### Controller and service
- `listRequests`: search (`q` over student, advisor, course), filters (`advisorId`, `status` including `EXPIRED`, `date`, `from`, `to`) and paging.
- `listRequests`, `getRequestById` and `respondToRequest` first run `removalRequestExpiryService.expirePastDeadlineRemovalRequests` (Req. 16, 17): every `PENDING` request submitted before the latest advising deadline that has passed becomes `EXPIRED`, so an expired request can no longer be decided. The service also runs on a 15-minute scheduler started in `server.js`.
- `getRequestById`: one request with student, course and advisor.
- `respondToRequest`: validates status and the required note, then `advisingService.processRemovalRequest`, which answers `400` for a request that is not `PENDING`, stores the decision, recalculates the student's workflow status and, on approval, removes the course and releases the seats of its slots from every draft. Requests are created by `advisorController.requestMandatoryCourseRemoval` (see `advising_workflow.md`).

### Model
`MandatoryCourseRemovalRequest.js` (`student`, `course`, `advisor`, `reason`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `EXPIRED`), `responseNote`, `respondedAt`, `respondedBy`, `submittedAt`).

## 3. Standard schedule templates

### Routes: `routes/templateRoutes.js` (`/api/templates`)
Every route is COORDINATOR only except `GET /` and `GET /:id`, which also allow ADMINISTRATOR. Handlers in `templateController.js`: `create`, `update`, `getAll`, `getById`, `getStudents`, `assignStudents`, `unassignStudents`, `moveStudent`, `removeStudent`.

### Controller
- `create` / `update`: detect timetable clashes inside the template (`detectConflict`) refuse slots of unpublished offerings (`unpublishedSlotMessage`) and refuse a template that does not hold every course offered to its major and semester with all its slots (`slotCountMessage`, which reads the term's published offerings through `offeringService.listOfferings`; a course left out counts as 0 slots): every 2 contact hours of a component is one slot, rounded up, through `utils/slotRequirements.js`, the same rule as the advising schedule validation); `update` also refuses a template that has assigned students (`409`).
- `getAll`, `getById`: add `assignedCount` (students whose `ProcessedSchedule` has the template's term and group and who match its major and semester).
- `getStudents`, `assignStudents`, `unassignStudents`, `moveStudent`, `removeStudent`: delegate to `templateAssignmentService`. The four write routes first pass `middleware/swapDeadlineMiddleware.js` (`forTemplate`), which answers `400` once the swap deadline of the template's term has passed (Req. 16, 17).

### Service: `services/templateAssignmentService.js`
- `seatsLeft`, `seatsLeftMany`: the tightest slot of a template (`maxCapacity - assignedCount`); `Infinity` when the template has no linked slots.
- `roster`: assigned and unassigned students of a template.
- `assignStudents(tpl, students, staffUserId)`: `reserveSeats` (all or none, conditional `$inc`), then `writeSchedules` (student group and workflow status, `ProcessedSchedule` upsert, `PROCESSED` audit entries).
- `unassignMany`: deletes the schedules of the group, releases their seats, resets the students.
- `move`: reserves the new group's seats first, then releases the old ones and writes the new schedule.

### Models
`ScheduleTemplate.js` (unique per major, semester, study group and term), `ProcessedSchedule.js`, `CourseSlot.js`, `Student.js`, `ActivityLog.js`.
