# Backend Bug Report (found while writing the tests, all fixed)

The tests found 38 backend bugs. Each was first registered as a known failing test; every one is now fixed, its test is a normal passing test, and `npm --prefix server run test` is green (845 tests, in-memory MongoDB, nothing touches real data). BUG-039 to BUG-042 were found later during manual review of the seed data and the Advising Schedules page.

## Summary

| Severity | Count | Fixed |
| :--- | :---: | :---: |
| Critical | 1 | 1 |
| High | 11 | 11 |
| Medium | 23 | 23 |
| Low | 7 | 7 |

## Bugs and fixes

| ID | Area | Req | Test case | What was wrong | Severity | Fix |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| BUG-001 | Authentication | 1, 10 | TC-350 | `authMiddleware` only verified the JWT, so a user deactivated after login kept access for 7 days. | High | `authMiddleware` now loads the user and answers 401 when the account is missing or not `ACTIVE`. |
| BUG-002 | Authorization (RBAC) | 6-12, 14, 16-21, 62, 128, 122 | TC-355, 357, 358, 360, 366, 369, 462, 468, X-02 | Student, user, advisor, term and course routes had no role check. | Critical | `roleMiddleware` guards added: users/terms/courses = ADMINISTRATOR, advisors = COORDINATOR, students = COORDINATOR/ADMINISTRATOR. `knownGaps.json` is now empty. |
| BUG-003 | Advisors | 11 | TC-028 | `GET /api/advisors/lookup` ignored registered staff without an account. | Medium | `advisorController.lookup` falls back to `RegisteredStaff`. |
| BUG-004 | Error handling | 7, 9, 14 | - | `studentController` called `errorResponse(res, msg, 'Bad Request', 400)`; the status became a string and every 400/404 was a 500. | Medium | The stray text argument was removed from all 9 calls. |
| BUG-005 | Advisors | 14 | TC-362 | An advisor could be assigned to a normal student. | Medium | `assignAdvisor` refuses students that are not `ADVISING`. |
| BUG-006 | Academic terms | 16 | TC-036, 363, 364 | Dates were not validated; a bad name answered 500. | Medium | `termController` validates date order and that the deadlines and teaching dates fall inside the term (create and update); validation errors answer 400. |
| BUG-007 | Courses | 21 | TC-044 | A course with offerings could be deleted. | Medium | `courseController.remove` answers 409 when offerings exist. |
| BUG-008 | CSV import | 128 | TC-345 | Duplicate course codes in one file were merged silently. | Low | Duplicates are reported as a row error and nothing is imported. |
| BUG-009 | Templates | 28 | TC-237 | A template could use slots of an unpublished offering. | Medium | `templateController` create/update reject slots whose offering is not `published`. |
| BUG-010 | Templates / groups | 30 | TC-063, 239 | Reassigning a student did not release the old group's seats. | High | `scheduleController.assignGroup` now uses `templateAssignmentService` (`assignStudents` / `move`), which releases the old seats. |
| BUG-011 | Templates / groups | 30 | TC-240 | `assign-group` ignored seat capacity. | High | Same change: seats are reserved atomically; a full group answers 409. |
| BUG-012 | Swaps | 36 | TC-076 | The eligible list was empty unless the viewer had their own open swap. | Medium | `getEligibleOpenSwaps` shows open requests of the same term and course set whose requester wants the viewer's group. |
| BUG-013 | Slot changes | 40 | TC-389 | A request could name a course not in the schedule. | Medium | `submitSlotChange` checks the course (and component / group when given) against the schedule. |
| BUG-014 | Slot changes | 43, 48 | TC-251, 393 | An unassigned advisor could open and decide a request. | High | `slotChangeService` checks the advisor is assigned to the student (403) for details and decision. |
| BUG-015 | Slot changes | 42 | TC-392 | Any student could withdraw another student's request. | High | `withdrawSlotRequest` requires the request to belong to the caller (403). |
| BUG-016 | Slot changes | 48 | TC-096 | Approval did not release the seat of the slot left. Root cause: advising students work on drafts, whose slot entries have no `slotId`, so the old slot was never found. | High | `decideRequest` finds the old slot through offering + component + group and releases its seat. |
| BUG-017 | Bachelor project | 60 | TC-409 | A Summer term was accepted. | Low | `addBachelorProject` accepts Winter or Spring terms only. |
| BUG-018 | Preferences | 57 | TC-401 | A normal student could submit preferences. | Low | `submitPreferences` answers 403 for non-advising students. The old "first student in the database" fallback and the `studentId` body override were removed. |
| BUG-019 | Preferences | 57 | TC-110, 261 | Preferences could change after the advising deadline. | Medium | Blocked from the advising deadline of the term onwards (400). |
| BUG-020 | Bachelor project | 60 | TC-267 | Core courses were never counted (draft slots have no `courseType`). | Medium | `validateBachelorProjectConstraints` is async, takes the type from the catalogue and counts each course once. |
| BUG-021 | Mandatory removal | 64 | TC-271, 417, 419 | The reason was free text. | High | `advisingService.validateRemovalReason`: first makeup, second makeup (one or two failed courses), or deferral (more than 157 completed hours, or a restricted pair); anything else is a 400. |
| BUG-022 | Mandatory removal | 69 | TC-423 | A decided request could be decided again. | Medium | `processRemovalRequest` answers 400 unless the request is `PENDING`. |
| BUG-023 | Extra hours | 83 | TC-151-153, 281-284 | The limit compared the request with the allowance instead of allowance + extra. | High | Extra hours may be 3 above the allowance, or up to 34 total for semesters 9-10, using the shared `calculateCreditHourAllowance`. |
| BUG-024 | Extra hours | 83 | TC-433 | Any advisor could request for any student. | Medium | Only the student's assigned advisor (403 otherwise). |
| BUG-025 | Extra hours | 87 | TC-436 | A decided request could be decided again. | Medium | Only `PENDING` requests can be decided. |
| BUG-026 | Extra hours | 102 | TC-102 | A paid request could be refunded without being cancelled. | Medium | `refundOrCancel` requires the request to be `CANCELLED`. |
| BUG-027 | Extra hours | 102 | TC-178, 307 | A refund did not revoke the activated hours. | High | The refund subtracts the hours from `approvedExtraHours` and clears `isApplied`. |
| BUG-028 | Graduation plans | 103, 107 | TC-182, 316 | `submitPlan` skipped the remaining-courses check when `NODE_ENV` was `test`. | Medium | The environment branch was removed; the check always runs. Tests now prepare students with real academic records. |
| BUG-029 | Graduation plans | 103 | TC-446 | The per-term limit was a fixed 28/24. | Medium | Limit = Req 59 allowance for the semester + approved extra hours (max 34). |
| BUG-030 | Graduation plans | 103, 107 | TC-446 | Past or invalid terms were accepted. | Low | Planned terms must be real Winter/Spring/Summer terms, match their season, and not be before the current term. |
| BUG-031 | Exit exams | 108 | TC-193, 448 | An exit exam could be requested for any course. | High | Only for a student with exactly one failed course, and only for that course. |
| BUG-032 | Exit exams | 109 | TC-451 | A decided request could be decided again. | Medium | Only `PENDING` requests can be decided. |
| BUG-033 | Graduation plans | 104, 105 | TC-313, 314 | Another advisor could update or delete a draft. | High | Update, delete and submit require the creating advisor (404 otherwise). |
| BUG-034 | Seed data | DB-07 | DB-07 | English and German courses had no lecture hours; the curriculum data lacked their prerequisite chains. | Medium | `seed/data/course.json` gives them lecture hours; `testing/data/curriculum.json` lists the chains. |
| BUG-035 | Advisors | 14 | TC-227 | After reassignment the previous advisor could still edit the draft. | Low | New `assignedAdvisorMiddleware` on the draft write routes: an advisor edits only their own students' drafts (coordinators unaffected). |
| BUG-036 | Bachelor project | 60 | TC-411 | The project did not go through the extra-hours flow. | Medium | Adding it raises a `PENDING` extra-hours request for BACH801 (6 hours at EGP 800), once per term. |
| BUG-037 | Extra hours | 93, 95 | TC-439 | A declined payment never became `Failed`. | Low | A declined card sets `settlementStatus` to `Failed` and records `PAYMENT_FAILED`; the student can retry or defer (`Failed` still counts as awaiting payment in the workflow status). |
| BUG-038 | Mandatory removal | 64 | TC-469 | An advisor could send any number of `PENDING` requests for the same course, and could request the removal of a course that was already removed. | Medium | `requestMandatoryCourseRemoval` answers 409 while a request for the course is `PENDING` or its approved removal still applies; a new request after a rejection is still allowed (TC-470). |
| BUG-039 | Seed data | 81 | — | Ahmed Ali's processed schedule had two classes in Sunday slot 2 (10:00–11:30): `EDPT 201` lecture G1 and `MATH 301` tutorial G1. | Medium | `studentSchedules.json` moves his `MATH 301` tutorial to G3 (Wednesday 10:00, `C5.203`); `courseSlot.json` seat counts follow (G1 2→1, G3 0→1). No seeded schedule has a time overlap now. |
| BUG-040 | Seed data | DB-07 | — | In every transcript the humanities chain `AS 102` → `SM 101` → `CPS 402` → `RPW 401` was recorded in one term, so each course was taken alongside its own prerequisite. | Medium | `transcripts.json` puts each humanities course in the next term the student attended (`AS 102` first, then `SM 101`, `CPS 402`, `RPW 401`); grades are unchanged. Every humanities record now follows a passed prerequisite from an earlier term. |
| BUG-041 | Advising Schedules (client) | 81 | — | Back from a processed schedule opened Eligible courses instead of the advisee list. | Low | A processed schedule uses `&page=processed`; `scheduleBuilderBack.js` sends Back from it to the advisee list. |
| BUG-042 | Advising seats | 76-78 | TC-482 | Changing or removing a draft slot gave a seat back even when the entry never took one (a slot saved without a `slotId`, as in Sara Hassan's seeded draft), and only the approved-removal path stopped the count at zero, so a group's assigned count could drop too low or below zero. | Medium | `findDraftSlotIndex` reports whether the entry took a seat; `changeAssignedSlot` and `removeAssignedSlot` give one back only then. Every advising release goes through `releaseSeat`, which never goes below zero. |
| BUG-043 | Bachelor project hours | 60, 73, 83 | TC-484 to 489 | The bachelor project itself was billed as extra hours (a pending 6-hour request) while the courses taken with it used the normal allowance, the reverse of Req. 60; the project's term could be any Winter or Spring of the year instead of the active or the next term. | High | `BACH801` has 8 hours; with the project planned for the draft's term the allowance is the project's hours and the advisor requests the other courses' extra hours (exempt from the 3-hour cap, held to four courses, two core and two humanities, which the server now also enforces on draft changes), and `syncBachelorExtraHours` raises the request automatically when a coordinator adds them; the project is not billed; `saveBachelorDecision` accepts only the draft's term or the next one. |

## Access-control hardening done afterwards

While documenting every route, endpoints that were unused by the client and open to any logged-in user were removed or restricted:

- Removed `POST /api/wallet` (anyone could create a wallet with any balance), `GET /api/wallet` and `GET /api/wallet/:id`, `GET /api/payments` and `GET /api/payments/:id` (listed every wallet and payment), `POST /api/deferred-charges` (anyone could defer anyone's approved request; deferral is done by `POST /api/extra-hours/:id/settlement-choice`), `GET /api/swaps` (listed every open swap with requester names), `PUT /api/mandatory-courses/:id/respond` (any user could decide a removal request; the coordinator route is `PATCH /requests/:id/respond`), `POST /api/schedules/bulk-assign` (assigned students without reserving seats) and `GET /api/schedules/normal-students`, and the placeholder create/update/delete endpoints that returned success without doing anything.
- Restricted `GET /api/users` to ADMINISTRATOR and `GET /api/slot-changes` to COORDINATOR; `PUT /api/users/status` now answers `404` for an unknown user.

## Behaviour changes to be aware of

- Tokens of deactivated or deleted users are refused immediately (BUG-001).
- A payment decline leaves the request in settlement status `Failed` instead of `Awaiting Payment Choice` (BUG-037).
- Extra-hours refunds need a prior cancel (BUG-026); the client flow that cancels first is unchanged.
- `scripts/migrateStatuses.js` (stored statuses -> requirement values) has still not been run against any real database.
- A second removal request for a course that already has a `PENDING` request answers 409 (BUG-038).
- Validation no longer reports mandatory courses left out of the draft (`MISSING_MANDATORY_COURSE` is gone): the advisor chooses how many credit hours the student takes, so they do not block Send for review (TC-480). Adding eligible courses still waits until every mandatory course is added or removed.
- Changing or removing a draft slot that was saved without its `slotId` (seeded drafts) now works: the entry is matched by course, component and group (TC-479).
- Reopening a processed schedule that has no draft rebuilds the draft from the processed schedule instead of answering 404 (TC-478).
- Unattended humanities courses are now mandatory like unattended core courses (TC-477); before, only core courses could be unattended mandatory courses.
- `GET /api/advisors/mandatory-candidates/:id` now also returns `removal` on every listed course and a `removedCourses` list; the existing fields are unchanged.

## Other observations (not changed)

- Unattended mandatory courses ignore prerequisites (`advisingService.getUnresolvedMandatoryCourses`): every `core`/`huma` course whose `recommendedSemester` is at or below the student's semester is listed, so a semester 5 student with no German (Salma Ahmed, `64-10003`) gets `DE 101` and `DE 303` together although `DE 303` needs `DE 101` and `DE 202`. Not changed yet: a backend fix needs approval.
- Seeded schedules of normal students without transcripts (`omar.reda`, `rana.abdelrazek`, `ali.youssef`) contain courses whose prerequisites those students have no record of.
- `POST /api/activity` lets staff create audit entries by hand; the model documents that entries are created only by the system.
- The credit-hour allowance table now exists once (`advisingService.calculateCreditHourAllowance`); the extra-hours and graduation controllers use it.
