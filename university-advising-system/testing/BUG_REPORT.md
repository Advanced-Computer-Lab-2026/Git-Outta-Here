# Backend Bug Report (found while writing the tests)

Per the agreed approach these are **reported only**: no backend logic was changed to fix them. Each one has a test that documents it. The test is registered with `knownBug(...)` (`test.failing` in Jest): the suite stays green today, and the test fails loudly as soon as the bug is fixed, which is the signal to turn it into a normal test.

Run everything with `npm --prefix server run test` (in-memory MongoDB, nothing touches real data).

## Summary

| Severity | Count |
| :--- | :---: |
| Critical | 1 |
| High | 11 |
| Medium | 19 |
| Low | 6 |

## Bugs

| ID | Area | Req | Test case | What is wrong | Severity | Test file |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| BUG-001 | Authentication | 1, 10 | TC-350 | `authMiddleware` only verifies the JWT. A user who is deactivated after logging in keeps full access until the token expires (7 days). | High | `integration/auth/authentication.test.js` |
| BUG-002 | Authorization (RBAC) | 6-12, 14, 16-21, 62, 128, 122 | TC-355, 357, 358, 360, 366, 369, 462, 468, X-02 | Routes for students, users, advisors, terms and courses only use `auth` - no role check. Any logged-in student can list all students, deactivate users, add/remove advisors, create/delete terms and courses and import CSV files. See the table below. | Critical | `integration/security/rbac.test.js, integration/catalogue/courses.test.js, integration/history/activityAndDashboard.test.js` |
| BUG-003 | Advisors | 11 | TC-028 | `GET /api/advisors/lookup` only searches users, so the full name of a registered staff member who has no account yet is not shown. | Medium | `integration/users/studentsAndAccounts.test.js` |
| BUG-004 | Error handling | 7, 9, 14 | - | `studentController` calls `errorResponse(res, message, 'Bad Request', 400)` with the arguments in the wrong order, so the status code becomes a string and every validation/404 answer is a 500. | Medium | `integration/users/studentsAndAccounts.test.js` |
| BUG-005 | Advisors | 14 | TC-362 | An advisor can be assigned to a normal student (only advising students should have advisors). | Medium | `integration/users/studentsAndAccounts.test.js` |
| BUG-006 | Academic terms | 16 | TC-036, 363, 364 | Term dates are not validated for order (teaching end before start, deadlines outside the term are saved). An invalid term name answers 500 instead of 400. | Medium | `integration/users/studentsAndAccounts.test.js` |
| BUG-007 | Courses | 21 | TC-044 | A course that has offerings can be deleted. | Medium | `integration/catalogue/courses.test.js` |
| BUG-008 | CSV import | 128 | TC-345 | Duplicate course codes inside one CSV file are silently merged (the last row wins) instead of being reported as a row error. | Low | `integration/catalogue/courses.test.js` |
| BUG-009 | Templates | 28 | TC-237 | A template can contain slots of an unpublished offering. | Medium | `integration/catalogue/templates.test.js` |
| BUG-010 | Templates / groups | 30 | TC-063, 239 | Reassigning a normal student to another group does not release the seats of the old group. | High | `integration/catalogue/templates.test.js` |
| BUG-011 | Templates / groups | 30 | TC-240 | `assign-group` does not check seat capacity; a full group still accepts students. | High | `integration/catalogue/templates.test.js` |
| BUG-012 | Swaps | 36 | TC-076 | The eligible-swaps list is empty unless the viewer has their own open swap request that also targets the requester's group. Req 36 only asks for the group, course and term match. | Medium | `integration/schedules/schedulesAndSwaps.test.js` |
| BUG-013 | Slot changes | 40 | TC-389 | A slot-change request can name a course that is not in the student's schedule. | Medium | `integration/schedules/slotChanges.test.js` |
| BUG-014 | Slot changes | 43, 48 | TC-251, 393 | An advisor who is not assigned to the student can open and decide the request (list is scoped, details and decision are not). | High | `integration/schedules/slotChanges.test.js` |
| BUG-015 | Slot changes | 42 | TC-392 | Any student can withdraw another student's pending slot-change request. | High | `integration/schedules/slotChanges.test.js` |
| BUG-016 | Slot changes | 48 | TC-096 | Approving a request fills the new slot but does not release the seat of the slot the student leaves. | High | `integration/schedules/slotChanges.test.js` |
| BUG-017 | Bachelor project | 60 | TC-409 | The endpoint takes a term only; Winter/Spring is not chosen and a Summer term is accepted. | Low | `integration/advising/advisingStudents.test.js` |
| BUG-018 | Preferences | 57 | TC-401 | A normal student can submit scheduling preferences. | Low | `integration/advising/advisingStudents.test.js` |
| BUG-019 | Preferences | 57 | TC-110, 261 | Preferences can still be changed after the advising deadline. | Medium | `integration/advising/advisingStudents.test.js` |
| BUG-020 | Bachelor project | 60 | TC-267 | The core-course limit is never enforced: draft slots carry no `courseType`, so core courses are never counted. | Medium | `integration/advising/advisingStudents.test.js` |
| BUG-021 | Mandatory removal | 64 | TC-271, 417, 419 | The reason is free text. The valid cases (first/second makeup, deferral with more than 157 hours or a restricted pair) are not checked; the earlier validation function is commented out in `advisingService`. | High | `integration/advising/mandatoryRemoval.test.js` |
| BUG-022 | Mandatory removal | 69 | TC-423 | An approved or rejected request can be decided again. | Medium | `integration/advising/mandatoryRemoval.test.js` |
| BUG-023 | Extra hours | 83 | TC-151-153, 281-284 | The limit compares the hours of the request with the allowance instead of allowance + extra. A student with allowance 30 can request up to 33 extra hours; the 34-hour total is not enforced. | High | `integration/finance/extraHoursRules.test.js` |
| BUG-024 | Extra hours | 83 | TC-433 | Any advisor can request extra hours for any student. | Medium | `integration/finance/extraHoursRules.test.js` |
| BUG-025 | Extra hours | 87 | TC-436 | An approved or rejected request can be decided again. | Medium | `integration/finance/extraHoursRules.test.js` |
| BUG-026 | Extra hours | 102 | TC-102 | A paid request can be refunded without having been cancelled. | Medium | `integration/finance/extraHoursRules.test.js` |
| BUG-027 | Extra hours | 102 | TC-178, 307 | A refund credits the wallet but does not revoke the extra hours the payment had activated. | High | `integration/finance/extraHoursRules.test.js` |
| BUG-028 | Graduation plans | 103, 107 | TC-182, 316 | `submitPlan` skips the whole 'every remaining course is assigned' check when `NODE_ENV` is `test`. Production code should not branch on the test environment. The tests set `config.NODE_ENV` to `development` to exercise the real rule. | Medium | `integration/graduation/graduationPlanRules.test.js (documented, not a failing test)` |
| BUG-029 | Graduation plans | 103 | TC-446 | The per-term credit limit is 28 (24 from semester 8) for everyone; it ignores the Req 59 allowance by semester (34/30/28/24) and approved extra hours. | Medium | `integration/graduation/graduationPlanRules.test.js` |
| BUG-030 | Graduation plans | 103, 107 | TC-446 | Planned terms are not checked to be the next Winter/Spring/Summer terms; a past term is accepted. | Low | `integration/graduation/graduationPlanRules.test.js` |
| BUG-031 | Exit exams | 108 | TC-193, 448 | An exit exam can be requested for any course; the 'exactly one remaining failed course' rule is not checked. | High | `integration/graduation/graduationPlanRules.test.js` |
| BUG-032 | Exit exams | 109 | TC-451 | A decided exit-exam request can be decided again. | Medium | `integration/graduation/graduationPlanRules.test.js` |
| BUG-033 | Graduation plans | 104, 105 | TC-313, 314 | Another advisor can update or delete a draft plan they did not create (they cannot read it). | High | `integration/graduation/graduationPlanRules.test.js` |
| BUG-034 | Seed data | DB-07 | DB-07 | English (AS 102, SM 101, CPS 402, RPW 401) and German (DE 101-404) courses have no lecture hours and their prerequisite chains from the curriculum sheet are missing. | Medium | `integration/crosscutting/seedAndCrossCutting.test.js` |
| BUG-035 | Advisors | 14 | TC-227 | After a student is reassigned the previous advisor can still edit the draft (any advisor can). | Low | `integration/misc/remainingChecks.test.js` |
| BUG-036 | Bachelor project | 60 | TC-411 | Adding the project does not create or require an extra-hours request. | Medium | `integration/misc/remainingChecks.test.js` |
| BUG-037 | Extra hours | 93, 95 | TC-439 | A declined gateway payment answers 402 but the request never gets the `Failed` status. | Low | `integration/misc/remainingChecks.test.js` |

## BUG-002 detail: routes that let a role through that the requirements do not allow

`integration/security/rbac.test.js` sends each request with a token of every role. Allowed roles per route come from the requirements; the rows below currently answer something other than 401/403 for the listed roles.

| Route | Roles that get through but should not |
| :--- | :--- |
| `DELETE /api/advisors/:id` | ADMINISTRATOR, ADVISOR, STUDENT |
| `DELETE /api/courses/:id` | ADVISOR, COORDINATOR, STUDENT |
| `DELETE /api/terms/:id` | ADVISOR, COORDINATOR, STUDENT |
| `GET /api/students` | ADVISOR, STUDENT |
| `GET /api/students/:id` | ADVISOR, STUDENT |
| `GET /api/students/filter` | ADVISOR, STUDENT |
| `GET /api/students/search?query=Ahmed` | ADVISOR, STUDENT |
| `POST /api/advisors` | ADMINISTRATOR, ADVISOR, STUDENT |
| `POST /api/courses` | ADVISOR, COORDINATOR, STUDENT |
| `POST /api/courses/import-csv` | ADVISOR, COORDINATOR, STUDENT |
| `POST /api/terms` | ADVISOR, COORDINATOR, STUDENT |
| `PUT /api/courses/:id` | ADVISOR, COORDINATOR, STUDENT |
| `PUT /api/terms/:id` | ADVISOR, COORDINATOR, STUDENT |
| `PUT /api/users/status` | ADVISOR, COORDINATOR, STUDENT |

## Other observations (not failing tests)

- `POST /api/activity` lets staff create audit entries by hand; the model documents that entries are created only by the system.
- Student workflow status is no longer derived in several places: see `STATUS_CHANGE_LOG.md`.
- The credit-hour allowance table is written out separately in `extraHoursController`, `advisingService` and `graduationController`, with different rules (see BUG-023 and BUG-029). One shared function would remove the drift.
