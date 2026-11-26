# Advisors and Advising Workflow API

Advisor management (Req. 11-14), the advisor's view of advising students (Req. 50-64) and the advising schedule workflow: build a draft, validate it, send it for student review, process it and reopen it (Req. 70-82, 123).

## General Information
- **Base URL**: `/api/advisors`
- **Auth Header**: Required (JWT).
- **Controller**: `advisorController.js` (HTTP handling); **Service**: `advisingService.js` (rules); **Models**: `Advisor`, `Student`, `DraftSchedule`, `ProcessedSchedule`, `CourseSlot`, `ExtraHoursRequest`, `MandatoryCourseRemovalRequest`, `ActivityLog`.
- `:studentIdentifier` accepts the student's Mongo `_id` or the student ID (for example `64-10001`). An unknown student is `404 Student not found`.
- `term` is a term name (`Winter 2026`) or a term `_id`; it comes from the body or the query string, as stated per route.
- **Draft write routes** (add/remove course, save, slot changes, ready, process, reopen) pass `assignedAdvisorMiddleware`: an ADVISOR may only edit students **assigned to them** (`403` otherwise); COORDINATORs may edit any advising student.
- **Advising deadline (Req. 16, 17)**: every schedule write route (create draft, add mandatory courses, add bachelor project, request / direct removal and restore of a mandatory course, bachelor decision, add/remove course, save, slot assign/change/remove/clear, ready for review, process, reopen) passes `advisingDeadlineMiddleware`. Once the advising deadline of the term has passed it answers `400` ("The advising deadline for <term> has passed. Advising schedules can no longer be changed."). The term is the request's body or query `term`, otherwise the `ACTIVE` term. Read routes (draft, validation, slots, candidates) stay open.
- **Locked schedule**: while a schedule is `Processed`, every draft edit answers `400` (`Schedule is processed and locked. Reopen the schedule with a reason before making edits.`). Editing a schedule that is `Ready for Student Review` or `Ready to Process` moves it back to `Draft`.
- The route list with roles is in [endpoint_index.md](endpoint_index.md).

---

## 1. Advisor accounts (Req. 11-14)

### `GET /`
All advisor profiles with their user. Any logged-in user.

### `GET /registered-staff`
COORDINATOR. Registered staff (`fullName`, `email`) who have no user account yet, so a coordinator can invite them.

### `GET /lookup?email=`
COORDINATOR. Name of a person by email: the user's name if an account exists, otherwise the name in the staff registry.
- **Errors**: `400` missing `email`; `404 User not found`.

### `POST /`
COORDINATOR. Invites a staff member as advisor (Req. 11, 13).
- **Body**: `{ "email": "first.last@guc.edu.eg" }`.
- **Logic**: the address must be a GUC staff address and exist in the staff registry. A new person receives an invitation email with a one-time setup link (valid 24 hours; the account is created when they choose a password). A removed advisor with that address is reactivated instead and notified.
- **Returns**: `201` `{ fullName }` (invitation) or `200` (reactivated).
- **Errors**: `400` missing/invalid address or an address that already belongs to an active user; `404` not in the registry; `502` the email could not be sent (the invitation is rolled back).

### `GET /:id`
Any logged-in user. One advisor with user. **Errors**: `404`.

### `PUT /:id`
COORDINATOR. Updates advisor fields from the body. **Returns**: `200` with the advisor.

### `DELETE /:id`
COORDINATOR. Removes an advisor (Req. 12, 13): every assigned student is unassigned and the assignment is closed in `advisorHistory`, the advisor becomes `REMOVED`, the linked user `INACTIVE` (so their token stops working), and an `ADVISOR_REMOVED` email is sent. **Returns**: `200` `{ id }`. **Errors**: `404`.

---

## 2. Advisor's view of students (Req. 50-60)

All below are ADVISOR-only unless noted.

| Route | Purpose | Input | Returns |
| :--- | :--- | :--- | :--- |
| `GET /advising-students` | All advising students (Req. 50) | none | `{ success, count, data: [{ studentID, studentName, gucEmail, major, advisor, advisorId, advisingReason, academicStanding, pendingRequestTypes, workflow, blocking, lastUpdate }] }` (`advisorId` is `null` and `advisor` is `Unassigned` when none; `pendingRequestTypes` lists the open request types of the student: `SLOT_CHANGE`, `EXTRA_HOURS`, `EXIT_EXAM`, `COURSE_REMOVAL`, so the Advisees page can filter by them; `workflow` defaults to `Not Started`) |
| `GET /advising-students/search?query=` | Search by student ID, name or email (Req. 51) | `query` required | same list shape; `400` when empty |
| `GET /advising-students/filter` | Filter (Req. 52) | any of `advisor` (`me` or an advisor id), `major`, `advisingReason`, `scheduleStatus` (workflow status), `pendingRequestType` | same list shape |
| `GET /advising-students/:id` | Details of one advising student (Req. 53) | id or student ID | `{ studentId, mongoId, fullName, gucEmail, accountStatus, faculty, major, currentSemester, studyGroup, gpa, academicStanding, enrollmentStatus, assignedAdvisor: { advisorId, name, email }, lastUpdated, createdAt }`; `404` when not an advising student |
| `GET /students/:studentIdentifier/profile` | Profile of an advising student (same payload as `GET /api/students/:id`) | identifier | `200`; `403` for a normal student; `404` |
| `GET /advisor-students`, `GET /advisees` | Students assigned to the logged-in advisor (a COORDINATOR gets every advising student) | none | array of students with user and advisor |

Deactivated accounts: `GET /advising-students`, `/search`, `/filter`, `/advisor-students` and `/advisees` list only students whose `enrollmentStatus` is `ACTIVE`. Deactivating a student on the administrator's Users page sets it to `INACTIVE` (see `PUT /api/users/status`), so the student disappears from these lists, and reactivating brings them back. `GET /advising-students/:id` still opens a deactivated student by direct link.
| `GET /academic-history/:studentIdentifier` | Academic history (ADVISOR, COORDINATOR, STUDENT) | identifier | see [students.md](students.md) |
| `GET /transcript/:studentIdentifier/:academicYear` and `/pdf` | Transcript of a year, JSON or PDF (ADVISOR, COORDINATOR, STUDENT) | identifier, year such as `2025-2026` | see [students.md](students.md) |
| `GET /scheduling-preferences/:studentIdentifier` | The student's latest scheduling preferences (ADVISOR, COORDINATOR) | identifier | `{ studentDetails, hasSubmittedPreferences, lastUpdated, preferences: { preferredDaysOff, preferredDaysToAttend, avoidedDays, preferredTimeSlots, avoidedTimeRanges, preferredGroups, priorityOrder, notes } }`; when none were submitted `hasSubmittedPreferences: false` and `preferences: null` |
| `GET /mandatory-candidates/:studentIdentifier` | Failed and unattended mandatory courses (ADVISOR, COORDINATOR). Failed courses of any type; unattended core and humanities courses up to the student's semester that are offered this term | identifier | `{ mandatoryCandidates: { failedCourses, unattendedCourses }, removedCourses, summary: { totalFailedCandidates, totalUnattendedCandidates, totalApprovedRemovalsCount } }`. Every listed course carries `removal`: its latest removal request `{ requestId, status, reason, responseNote, submittedAt, respondedAt, restoredAt }` or `null`; `status` is `PENDING`, `REJECTED` or `RESTORED` (an approved removal that was undone). `removedCourses` lists the courses whose approved removal still applies (`{ courseId, courseCode, courseName, creditHours, reason, removal }`, `removal.status` `APPROVED`); they are not in `mandatoryCandidates`. `failedCourseCodes` lists the code of every course the student failed.. Each course also carries `unmetPrerequisites` (codes the student has not completed); such a course cannot be taken yet, so the builder shows "Needs ..." without an add button and it is left out of the unresolved mandatory courses |
| `GET /students/:studentIdentifier/activity`, `/history` | Schedule processing and reopening history of the student (COORDINATOR only, Req. 123; advisors and students get `403`) | identifier | the activity-log entries, see [activities.md](activities.md) |

---

## 3. Building the draft (Req. 62-82)

Typical order: create the draft, add mandatory courses, add other courses, assign slots, validate, mark ready, then (after the student accepts) process.

### `GET /students/:studentIdentifier/draft?term=&offerings=` (Req. 74)
ADVISOR, COORDINATOR. The student's draft for the term (an unsaved placeholder without `_id` when none exists), `studentDetails` (`studentId`, `studentName`, `workflowStatus`, `blockingStep`, `currentSemester`, `major`, `faculty`), `creditHoursSummary`, and `offeringsByCourse` (every published offering and slot of the term). `offerings=false` leaves `offeringsByCourse` empty, which makes the response much smaller and faster; the advising schedule builder's course pages use it.

### `POST /students/:studentIdentifier/draft/reopen` (Req. 82): a processed schedule without a draft
When the student has a processed schedule for the term but no draft document, the draft is rebuilt from the processed schedule (slots, and one course entry per course) before it is reopened. `404` only when there is neither.

### `POST /students/:studentIdentifier/create-draft-schedule` (Req. 62)
ADVISOR, COORDINATOR. Body `{ "term": "Winter 2026" }` (required, `400` otherwise).
- **Logic**: sets the student's workflow status to `Draft` (blocking step `Draft under revision by advisor`) and creates an empty draft for the term if none exists. Courses the student already paid for (or deferred) as extra hours for that term are put in the new draft (`fromExtraHours: true`).
- **Returns**: `200` `{ draft, studentDetails: { studentId, fullName, workflowStatus, blockingStep }, preferences }` where `preferences` shows the student's submitted preferences or `hasSubmittedPreferences: false`.

### `GET /students/:studentIdentifier/eligible-courses?term=` and `GET /eligible-courses/:studentIdentifier?term=` (Req. 70)
Courses the student may add as non-mandatory: not completed, prerequisites met, offered in the term's season, and not a mandatory candidate.
- **Returns**: `200` `{ studentDetails: { studentId, studentName, major, faculty, currentSemester }, eligibleCourses: [...], ... }`.

### `GET /students/:studentIdentifier/credit-hours?term=` and `GET /credit-hours/:studentIdentifier?term=` (Req. 73)
Live credit-hour summary.
- **Returns**: `{ allowedCreditHours, extraCreditHours, totalAllowedHours, selectedCreditHours, remainingCreditHours, isOverLimit, bachelorPlanned, plannedProjectHours, selectedCourses }`.
- Allowance by semester: 34 (semesters 1-4), 30 (5-6), 28 (7), 24 (8 and later), reduced by 25% rounded up on probation; `extraCreditHours` is the sum of the term's approved extra-hours requests that are **paid or deferred** (`settlementStatus` `Paid` or `Deferred to Next Installment`); an approved request awaiting payment adds nothing. The extra hours are only for those requests' courses: the other selected courses (plus a planned bachelor project) must fit within `allowedCreditHours`.
- Req. 60: when the draft's bachelor decision plans the project for this term (`bachelorPlanned: true`), `allowedCreditHours` is the project's hours (8, from the `BACH801` catalogue entry): the courses taken with it are extra hours, so the summary stays over the limit until their extra-hours request is approved. The planned project uses its hours at once: until `BACH801` is in the draft, its hours are added to `selectedCreditHours` (`plannedProjectHours`, 0 once it is in the draft, so it is counted once). `POST draft/courses` keeps the credit-hour ceiling for an advisor (allowance plus approved extra hours) and skips it for a coordinator, whose course goes on the automatic request. With the project planned, `POST draft/courses` and `draft/save` also refuse (`400`) a change that takes the courses with the project above four, two core (mandatory or catalogue core) or two humanities; a limit already exceeded only blocks changes that raise it further. Electives (catalogue type `elective`, neither mandatory nor humanities) cannot be taken with the project at all (`400 Electives cannot be taken with the bachelor project: only core and humanities courses can`).

### `POST /students/:studentIdentifier/add-mandatory-courses` (Req. 63)
Adds the slots of mandatory courses to the draft. **Body**: `term` and `slotIds` (array) or a single `slotId`.
- **Logic**: every slot must exist, belong to a **published** offering and have free capacity; a course with an approved removal request cannot be re-added; total credit hours must not exceed the allowance.
- **Returns**: `200` `{ draft, workflowStatus, remainingAllowance }`.
- **Errors**: `400` missing term/slots, unpublished offering, full slot, removed course, allowance exceeded; `404` slot or student not found.

### `POST /students/:studentIdentifier/add-bachelor-project` (Req. 60)
**Body**: `{ "term": "Winter 2026" }`.
- **Rules**: the term must be a Winter or Spring term; the student must be eligible (all English courses done, all semester 1-6 core courses attempted, at most two failed, project not already completed); the draft may hold at most four courses including the project, at most two core and at most two humanities courses (DE 101/202/303/404, HUMA 1001, MNGT 601 and seminars); the project is added once.
- **Effect**: adds `BACH801` (8 credit hours) to the draft. The project is not billed: it is the student's normal load (see `credit-hours`). The courses taken with it are extra hours, kept on an automatic extra-hours request (see `bachelor-decision`).
- **Errors**: `400` term missing or not Winter/Spring, limits exceeded, already added; `403` student not eligible; `404` no draft for the term.

### `GET /students/:studentIdentifier/bachelor-eligibility` (Req. 59, 60)
ADVISOR, COORDINATOR. Same rules as the eligibility check of `add-bachelor-project`, with the reasons.
- **Returns**: `200` `{ "eligible": true, "reasons": [] }`, or `{ "eligible": false, "reasons": ["English courses not completed: RPW 401", ...] }`. Possible reasons: English courses not completed, semester 1-6 courses not taken, more than two failed semester 1-6 courses, project already completed.
- **Errors**: `404` student.

### `PUT /students/:studentIdentifier/draft/bachelor-decision` (Req. 60)
ADVISOR (assigned advisor only), COORDINATOR. Saves whether the bachelor project is planned for the draft, before courses are chosen. It does not add `BACH801`; `add-bachelor-project` does.
- **Body**: `{ "term": "Winter 2026", "takeProject": true, "projectTerm": "Spring 2027" }`. `term` is the draft's term; `projectTerm` is required when `takeProject` is `true` and must be the draft's term or the term after it (Winter Y is followed by Spring Y+1, Spring Y by Winter Y), Winter or Spring only.
- **Effect**: sets `draft.bachelorDecision = { takeProject, projectTerm, decidedAt, decidedBy }`; `projectTerm` is `null` when `takeProject` is `false`. When the project is planned for the draft's own term, `BACH801` (8 hours, `isMandatory: true`) and its no-time slot entry are put in the draft (`advisingService.placeBachelorProjectInDraft`); when it is dropped or moved to the next term they are taken out, and the workflow status is recalculated. Refused (`400`) on a processed schedule. Then syncs the automatic bachelor extra-hours request (`advisingService.syncBachelorExtraHours`). With the project planned for the draft's own term, the courses other than `BACH801` are extra hours. **An advisor requests them** on the Extra Hours page (`POST /api/extra-hours`) before adding them. **A coordinator cannot request extra hours** (Req. 83), so when a coordinator makes the change, every course in the draft that no approved request and no pending advisor request covers is listed on one `PENDING` `ExtraHoursRequest` with `bachelorCourses: true`, in the assigned advisor's name (EGP 800 per hour, 1000 for a course the student failed before), and the student's workflow status becomes Pending Approval. The sync runs after every change to the draft's courses (`draft/save`, `draft/courses` add and remove, an approved mandatory-course removal, `add-bachelor-project`). Only a coordinator's change adds courses to the automatic request; anyone's change takes removed courses off it, and it is withdrawn (`WITHDRAWN`) when empty or when the project is dropped or moved to the next term. Requests the advisor sent and approved requests are not changed.
- **Returns**: `200` the saved `bachelorDecision`.
- **Errors**: `400` term missing, `takeProject` not a boolean, or `projectTerm` not the draft's term or the next one; `403` student not eligible (the message lists the reasons) or not assigned to the advisor; `404` student or no draft for the term.

### `POST /students/:studentIdentifier/request-mandatory-course-removal` (Req. 64)
ADVISOR only. **Body**: `{ "courseId": "...", "reason": "First makeup eligibility" }`.
- **Rules**: the reason must be a first makeup, a second makeup (the student has one or two failed courses) or a deferral (more than 157 completed credit hours, or a restricted pair). Anything else is refused.
- **Rules**: one open request per course: a second request while one is `PENDING`, or for a course whose approved removal still applies, is refused. After a rejection the course is mandatory again and a new request may be sent.
- **Returns**: `200` the new request (`PENDING`); coordinators are notified.
- **Errors**: `400` missing fields, invalid course ID or invalid reason; `403` no advisor profile; `404` student; `409` a request for the course is already pending, or the course is already removed.

### `POST /students/:studentIdentifier/remove-mandatory-course` (Req. 69)
COORDINATOR only. Removes a mandatory course directly, without an advisor request. **Body**: `{ "courseId": "...", "note": "optional" }`.
- **Logic**: stored as a `MandatoryCourseRemovalRequest` decided by the coordinator (`respondedBy`, `respondedAt`, `responseNote` = the note or "Removed directly by the coordinator"). If the advisor already has a `PENDING` request for the course, that request is approved instead of creating a second one; otherwise a new request is created with `metadata.source: "COORDINATOR_DIRECT"` and approved. Approval works as in `PATCH /api/mandatory-courses/requests/:id/respond`: the course and its slots leave every draft and their seats are released.
- **Returns**: `200` the approved request.
- **Errors**: `400` missing or invalid course ID; `403` not a coordinator; `404` student or course; `409` the course is already removed.

### `POST /students/:studentIdentifier/restore-mandatory-course` (Req. 63, 69)
ADVISOR (assigned advisor only), COORDINATOR. Puts a removed course back on the mandatory list. **Body**: `{ "courseId": "..." }`.
- **Logic**: the approved request keeps `status: "APPROVED"` for the history; `restoredAt` and `restoredBy` are set, so the removal no longer applies. The course becomes an unresolved mandatory course again (it is not added to the draft) and appears in `mandatory-candidates` with `removal.status: "RESTORED"`. The workflow status is recalculated.
- **Returns**: `200` the updated request.
- **Errors**: `400` missing or invalid course ID; `403` not assigned to the advisor; `404` student, or no approved removal to undo.

### `POST /students/:studentIdentifier/draft/courses` and `/draft-courses` (Req. 71)
**Body**: `{ "courseId" | "courseCode", "term" }`. Adds an eligible non-mandatory course to the draft.
- **Returns**: `201`. **Errors**: `400` course already in the draft, not eligible for the term, credit limit exceeded (`Allowed: X, Requested: Y`), or a course not paid for as extra hours that does not fit in the normal allowance (`<code> needs N credit hours; M left in the normal allowance. The extra hours are only for the courses paid for with them.`; skipped for a coordinator with the bachelor project planned); `404` course.

### `DELETE /students/:studentIdentifier/draft/courses/:courseIdentifier` and `/draft-courses/:courseIdentifier` (Req. 72)
`term` in the query string or body. Removes a non-mandatory course and releases the seats of its slots.
- **Errors**: `400` the course is mandatory (use a removal request), the course was paid for as extra hours (`<code> was paid for with extra hours. Cancel and refund the extra-hours request to remove it.`), or the term is missing; `404` draft or course not in the draft.

### `GET /students/:studentIdentifier/draft?term=` (Req. 74)
Returns the draft (an unsaved empty draft shape when none exists yet).

### `POST /students/:studentIdentifier/draft/save` and `PUT /students/:studentIdentifier/draft` (Req. 74)
**Body**: `{ "term", "draftData": { ... }, "saveCopy"? }` (or the draft fields directly). Saves an incomplete draft without full validation. With `saveCopy: true` (sent only by the builder's Save draft button) the draft as saved also becomes `draft.savedCopy` (`courses`, `slots`, `savedAt`, `savedBy`), the version the administrator's read-only view shows; builder edits save without it and leave the saved copy unchanged. A course paid for as extra hours stays in `courses` (marked `fromExtraHours`) even when the list sent leaves it out. Marking the draft ready for review and processing it update `savedCopy` too. **Returns**: `200` with the saved draft.
- **Prerequisites**: a course added to the draft with this call (one not already in it) must have every prerequisite completed in the student's academic record; a prerequisite taken or planned in the same term does not count. Otherwise `400 "<code> cannot be added: its prerequisite <codes> has not been completed."` and nothing is saved.

### `GET /students/:studentIdentifier/draft/courses/:courseIdentifier/available-slots?term=`, `GET /courses/:courseIdentifier/available-slots` and `/slots` (Req. 75)
Lecture, tutorial and lab slots of a course with remaining capacity. With a student the course must already be in the student's draft.
- **Errors**: `400` course not selected in the draft; `404` course, or no published offering in the term.

### `POST /students/:studentIdentifier/draft/slots` and `/draft/courses/:courseIdentifier/slots` (Req. 76)
**Body**: `{ "term", "slotIds": ["..."] }` (non-empty). Assigns slots to the draft.
- **Logic**: all slots must belong to one published course that is already in the draft (add it first); no timetable clash among the requested slots or with the rest of the draft; a slot already in the draft is refused; each seat is reserved atomically (`assignedCount + 1` only while below `maxCapacity`) and rolled back if any fails.
- **Returns**: `201`. **Errors**: `400` unpublished, clash, full, duplicate or mixed courses; `404` slot not found.

### `PUT /students/:studentIdentifier/draft/slots` (Req. 77)
**Body**: `{ "oldSlotId", "newSlotId", "term", "allowCrossCourse"? }`. Moves a draft slot to another group of the same component type, transferring the seat atomically and re-checking clashes. The new group takes a seat; the old group gives one back only if that entry took one (an entry saved without a `slotId` did not), and never below zero.
- **Errors**: `400` same slot, different component type, target full, unpublished offering; `404` draft, slot not assigned, target not found.

### `DELETE /students/:studentIdentifier/draft/slots/:slotId` and `/draft/slots` (Req. 78)
`slotId` in the path, query or body; `term` optional. Removes the slot and releases its seat, only if the entry took one (an entry saved without a `slotId` did not); the count never goes below zero. **Errors**: `400` missing `slotId`; `404` draft or slot not assigned.

### `DELETE /students/:studentIdentifier/draft/all-slots` (Clear all)
`term` optional (query). Removes every slot of the draft in one call and releases each seat it took (never below zero); the courses stay in the draft and the status goes back to Draft. Used by the trash icon of the Schedule card on the Slots page. **Errors**: `400` schedule processed and locked; `404` student or draft not found.

### `GET /students/:studentIdentifier/draft/validate?term=` (Req. 79)
Runs every check and returns the issues without changing anything. Issue types: `NO_DRAFT`, `EMPTY_SCHEDULE`, `MISSING_REQUIRED_SLOT`, `TOO_MANY_SLOTS`, `UNMET_PREREQUISITE`, `UNPUBLISHED_OFFERING`, `CAPACITY_EXCEEDED`, `TIMETABLE_CLASH`, `CREDIT_HOURS_EXCEEDED`, `EXTRA_HOURS_NOT_FOR_COURSE` (the courses not paid for as extra hours take more than the normal allowance; not raised with the bachelor project planned), `PENDING_EXTRA_HOURS`.

### `POST /students/:studentIdentifier/draft/ready-for-review` and `/draft/mark-ready` (Req. 80)
**Body**: `{ "term" }`. Marks the draft `Ready for Student Review`.
- **Effect**: workflow status `Ready for Student Review` (blocking step `Waiting on student review`), a read-only `ProcessedSchedule` copy for the student, and a notification to the student.
- **Errors**: `400` blocking validation issues (the issues are returned in `errors.validationIssues`); `404` no draft.

### `POST /students/:studentIdentifier/draft/process` (Req. 81, 123)
**Body**: `{ "term" }`. Finalizes the schedule.
- **Rules**: re-validates; blocked while the student has a pending slot-change request or an unresolved extra-hours approval/payment choice.
- **Effect**: draft and `ProcessedSchedule` become `Processed`, workflow status `Processed` (blocking step `None`), a `PROCESSED` audit entry is written and the student is notified.
- **Errors**: `400` with `errors.validationIssues`, `errors.pendingSlotChanges` or `errors.unresolvedExtraHours`; `404` no draft.

### `POST /students/:studentIdentifier/draft/reopen` (Req. 82, 123)
**Body**: `{ "reason": "text", "term" }`. The reason is mandatory.
- **Rules**: only a `Processed`, `Ready for Student Review` or `Ready to Process` schedule can be reopened.
- **Effect**: version number +1, draft back to `Draft`, workflow status `Reopened`, the student no longer sees the schedule, a `REOPENED` audit entry with the reason is written and the student is notified.
- **Errors**: `400` missing reason, not reopenable, or the term's advising deadline passed; `404` no draft.
