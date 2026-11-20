# Gap and Seed Report (review draft)

Scope: `test cases - ACL.xlsx` (349 test cases) against `requirements.xlsx` (128 requirements) and `server/seed/`. Nothing in the backend, seed or existing tests has been changed. Today's date for date-based findings: 2026-11-20.

## 1. Summary

| Item | Finding |
| :--- | :--- |
| Test cases in workbook | 349 (TC-001 to TC-349, no ID gaps), plus 12 NFR, 7 DB, 10 cross-cutting (X-01 to X-10) |
| Requirements with no test case | none (all 128 have at least one; the Coverage sheet is accurate) |
| Requirements with exactly one test case | 9, 19, 20, 41, 44, 45, 46, 50, 53, 62, 63, 65, 66, 67, 68, 71, 72, 75, 77, 78 |
| Missing test cases found (section 2) | 119 proposed, TC-350 to TC-468 |
| Existing test cases with an undefined or contradictory expected result | 12 (section 3) |
| Near-duplicate existing test cases | 7 pairs (section 3) |
| Not backend-testable (manual only) | all 12 NFR checks, plus UI-only parts of about 10 test cases (section 4) |
| Seeding sheet vs real seed | 2 mismatches: DB-01 (10 vs 14 advising students) and DB-04 (5 vs 6 advisors) |

## 2. Proposed new test cases

The audit read every requirement's "rules you MUST follow" text against the test cases for that requirement. The new cases fall in these groups:

- **Role restrictions (about 45 cases).** The workbook has only generic X-01/X-02 rows, so role limits stated by the requirements (for example "Coordinator only", "Advisor only") are mostly untested per requirement. I will also implement one route-by-role matrix test that covers X-01 and X-02 across every route.
- **Requirement 64 rules.** First makeup, second makeup (1-2 failed courses only), the "more than 157 hours" deferral with its exact-157 boundary, and restricted CS/Math/Physics pairs. Today only "reason required" and "non-makeup, non-deferral blocked" exist.
- **Requirement 59 allowance arithmetic.** TC-117 and TC-262 say "25% less, rounded up" but never give numbers. These add the four semester bands (34->26, 30->23, 28->21, 24->18) and the GPA 3.69 boundary.
- **Requirement 71 and 76 negative cases.** Unmet prerequisite, duplicate course, over the hour limit, unpublished offering.
- **Process, state and double-action guards.** Deciding a request twice, processing twice, reopening an unprocessed schedule, choosing a settlement twice.
- **Requirement 118 and 121 scheduler rules.** Non-consecutive probation, no second email for the same term, no reminder outside the lead window, no duplicate reminder.
- **Requirement 128 and 24 detail.** All invalid rows reported, empty file, drafts only after duplication.

| ID | Req | Type | Preconditions | Steps | Expected | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| TC-350 | 1 | Security | Deactivated user holds a still-valid JWT | Call any protected endpoint with the old token | Rejected (401/403); token no longer works after deactivation | High |
| TC-351 | 2 | Validation | User holds a valid OTP | Set a new password that breaks the password rule (too short) | Rejected; password unchanged | Medium |
| TC-352 | 2 | Negative | — | Request a password reset for a non-GUC email | Rejected; no OTP created or sent | Medium |
| TC-353 | 5 | Security | User A and User B each have notifications | User A marks User B's notification as read | Denied/not found; B's notification unchanged | High |
| TC-354 | 5 | Positive | User has several unread notifications | Mark all as read | All read; unread count 0 | Medium |
| TC-355 | 6 | Security | Student / Advisor token | Open the all-students list | 403 (Coordinator/Administrator only) | High |
| TC-356 | 9 | Positive | Results include a normal and an advising student | Open details of each | Type-appropriate details shown for each | Medium |
| TC-357 | 10 | Security | Coordinator / Advisor / Student token | Deactivate a user account | 403 (Administrator only) | High |
| TC-358 | 11 | Security | Advisor / Student token | Add an advisor | 403 (Coordinator only) | High |
| TC-359 | 11 | Negative | Email already belongs to an advisor | Add the same advisor again | Rejected as duplicate | Medium |
| TC-360 | 12 | Security | Non-Coordinator token | Remove an advisor | 403 | High |
| TC-361 | 14 | Security | Advisor token | Reassign an advisor to a student | 403 (Coordinator only) | High |
| TC-362 | 14 | Negative | Normal student | Assign an advisor | Rejected (advising students only) | Medium |
| TC-363 | 16 | Negative | Admin | Create term with teaching end before teaching start | Rejected | High |
| TC-364 | 16 | Negative | Admin | Create term with swap deadline after term end | Rejected | Medium |
| TC-365 | 16 | Negative | Term 'Winter 2026' exists | Create another term with the same name | Rejected (409) | Medium |
| TC-366 | 16/17 | Security | Non-admin token | Create or update an academic term | 403 | High |
| TC-367 | 18 | Validation | Admin | Create course with invalid course type (not core/elective/huma) | Rejected | High |
| TC-368 | 18 | Validation | Admin | Create course with credit hours missing or <= 0 | Rejected | Medium |
| TC-369 | 18-21 | Security | Non-admin token | Create / update / delete a course | 403 | High |
| TC-370 | 22 | Security | Advisor token | Create an offering | 403 (Administrator only; read allowed) | High |
| TC-371 | 24 | Negative | Admin | Duplicate offerings into a target term that does not exist | Rejected | High |
| TC-372 | 24 | Negative | Admin | Duplicate with source term = target term | Rejected | Medium |
| TC-373 | 24 | Rule | Source term has published offerings | Duplicate, then inspect every copy | Every copy is an unpublished draft | High |
| TC-374 | 27 | Rule | Unpublished offering exists | Open schedule creation, graduation planning and slot-change alternatives | Offering is absent from all three | High |
| TC-375 | 25 | Boundary | Slot with 20 assigned, capacity 20 | Raise capacity to 25 | Allowed; remaining = 5 | Medium |
| TC-376 | 28 | Security | Student / Advisor token | Create a schedule template | 403 (Coordinator only) | High |
| TC-377 | 30 | Negative | Advising student | Assign to a standard schedule group | Rejected (normal students only) | Medium |
| TC-378 | 31 | Security | Normal student A | Request normal student B's weekly schedule by ID | 403 | High |
| TC-379 | 31 | Rule | Advising student whose processed schedule was reopened | View schedule | Hidden until Ready for Student Review again | High |
| TC-380 | 32 | Security | Student A | Request B's registered courses | 403 | High |
| TC-381 | 49 | Security | Student A | Download B's processed schedule | 403 | High |
| TC-382 | 34 | Rule | Normal student with no processed schedule | View swap destinations | Empty / blocked, no error | Medium |
| TC-383 | 35 | Negative | Normal student | Submit swap with a desired group not in the eligible list | Rejected | High |
| TC-384 | 35 | Negative | Normal student | Submit swap with no desired group selected | Rejected (at least one required) | High |
| TC-385 | 35 | Security | Advising student | Submit a swap request | Rejected (normal students only) | High |
| TC-386 | 36 | Negative | Requester or viewer schedule is not processed | View open requests | Request not visible | Medium |
| TC-387 | 37 | Security | Requester | Complete their own request | Blocked | High |
| TC-388 | 39 | Security | Student A | Withdraw student B's swap request | 403 | High |
| TC-389 | 40 | Negative | Advising student, Ready for Review | Request change for a slot that is not in their schedule | Rejected | High |
| TC-390 | 40/81 | Negative | Schedule already processed | Submit a slot-change request | Blocked (no new pre-processing requests) | High |
| TC-391 | 40 | Rule | Advising student, Ready for Review | Submit a request with no note | Accepted (note is optional) | Low |
| TC-392 | 42 | Security | Student A | Withdraw student B's slot-change request | 403 | High |
| TC-393 | 48 | Security | Advisor not assigned to the student | Approve or reject the request | Denied (Coordinator may decide any) | High |
| TC-394 | 48 | Negative | Request already decided | Decide it again | Blocked | High |
| TC-395 | 50-53 | Security | Student / normal-student token | List advising students | 403 (Advisor only) | High |
| TC-396 | 53 | Rule | Advisor A, student assigned to Advisor B | Open the student's advising details | Allowed (any Advisor may open) | Medium |
| TC-397 | 54 | Rule | Student with remaining courses | View academic history | Each remaining course shows credit hours, prerequisites and offering season | Medium |
| TC-398 | 55 | Boundary | Academic year with no records | Select that year | Empty transcript, no error | Low |
| TC-399 | 55 | Rule | Year containing first and second makeup results | View transcript | Makeup results listed | Medium |
| TC-400 | 57 | Rule | Advising student, before deadline | Submit preferred/avoided days and time ranges, groups, days off, note and priority | All fields persisted | Medium |
| TC-401 | 57 | Negative | Normal student | Submit preferences | Rejected | Medium |
| TC-402 | 57/58 | Rule | Student submits twice | Advisor views preferences | Only the latest set, with new priority order and last-updated time | Medium |
| TC-403 | 59 | Rule | Probation student, semester 3-4 (allowance 34) | View allowance | 26 (25.5 rounded up) | High |
| TC-404 | 59 | Rule | Probation student, semester 5-6 (allowance 30) | View allowance | 23 (22.5 rounded up) | High |
| TC-405 | 59 | Rule | Probation student, semester 7 (allowance 28) | View allowance | 21 | High |
| TC-406 | 59 | Rule | Probation student, semester 8+ (allowance 24) | View allowance | 18 | High |
| TC-407 | 59 | Boundary | Student with GPA 3.69 | View standing and allowance | Not probation; normal allowance | High |
| TC-408 | 59 | Rule | One student per reason: >2 failed in a season, unattended courses, undeclared major, transfer | View advising reason | Each reason displayed correctly | Medium |
| TC-409 | 60 | Negative | Eligible student | Choose Summer for the bachelor project | Rejected (Winter or Spring only) | Medium |
| TC-410 | 60 | Rule | Eligible student | Add German, Seminar, Introduction to Management, Project Management | Counted as humanities toward the 2-humanities limit | Medium |
| TC-411 | 60 | Rule | Bachelor project added | Check hours status | Treated as extra hours; needs approved extra-hours request | High |
| TC-412 | 62 | Security | Student token | Create a draft schedule | 403 | High |
| TC-413 | 63 | Negative | Mandatory courses consume all allowed hours | Add a non-mandatory course | Blocked | High |
| TC-414 | 63 | Positive | Same, with approved extra hours | Add a non-mandatory course | Allowed up to the approved extra hours | High |
| TC-415 | 64 | Positive | Student eligible for first makeup | Request removal with a first-makeup reason | Request created | High |
| TC-416 | 64 | Positive | Student with 1-2 failed courses | Request removal for second makeup | Request created | High |
| TC-417 | 64 | Negative | Student with 3+ failed courses | Request removal for second makeup | Blocked | High |
| TC-418 | 64 | Positive | Student with more than 157 completed hours | Request removal as deferral | Request created | High |
| TC-419 | 64 | Boundary | Student with exactly 157 completed hours | Request removal as deferral | Blocked (needs more than 157) | High |
| TC-420 | 64 | Positive | Draft would put a restricted CS/Math/Physics pair in the same term | Request removal as deferral | Request created | Medium |
| TC-421 | 64 | Security | Coordinator token | Request a mandatory removal | 403 (Advisor only) | Medium |
| TC-422 | 65-69 | Security | Advisor token | Open the removal-request list or respond to a request | 403 (Coordinator only) | High |
| TC-423 | 69 | Negative | Request already approved or rejected | Decide it again | Blocked | High |
| TC-424 | 71 | Negative | Course with unmet prerequisite | Add to draft | Blocked | High |
| TC-425 | 71 | Negative | Course already in draft | Add again | Blocked | Medium |
| TC-426 | 71 | Negative | Course that would exceed allowed hours with no extra hours | Add to draft | Blocked | High |
| TC-427 | 71 | Negative | Course whose offering is unpublished | Add to draft | Blocked | High |
| TC-428 | 72 | Negative | Mandatory course in draft | Remove via the non-mandatory removal action | Blocked | High |
| TC-429 | 76-78 | Security | Student token | Assign / change / remove a slot | 403 | High |
| TC-430 | 76 | Negative | Slot belongs to another course or an unpublished offering | Assign it | Blocked | High |
| TC-431 | 81 | Rule | Schedule already processed | Process again (double click) | Blocked or idempotent; no duplicate history entry | High |
| TC-432 | 82 | Negative | Schedule is not processed | Reopen | Blocked | Medium |
| TC-433 | 83 | Negative | Advisor not assigned to the student | Request extra hours | Denied | High |
| TC-434 | 83 | Negative | Advisor | Request zero, negative or non-integer hours | Rejected | Medium |
| TC-435 | 87 | Security | Advisor / Student token | Approve or reject an extra-hours request | 403 (Coordinator only) | High |
| TC-436 | 87 | Negative | Request already decided | Decide it again | Blocked | High |
| TC-437 | 90-92 | Negative | Request not yet approved | Choose a settlement option | Blocked | High |
| TC-438 | 90 | Negative | Settlement already confirmed | Choose again | Blocked | High |
| TC-439 | 91 | Negative | Gateway payment fails | Inspect request state | Hours and courses NOT applied; status Failed | High |
| TC-440 | 91 | Security | Student B | Pay student A's request | 403 | High |
| TC-441 | 96 | Security | Advisor B | Withdraw advisor A's request | 403 | High |
| TC-442 | 102 | Security | Advisor / Student token | Refund or cancel a financial record | 403 | High |
| TC-443 | 102 | Rule | Paid request refunded | View wallet history | Reversal credit listed with the related request | Medium |
| TC-444 | 103 | Negative | Plan puts more hours in a term than the limit | Submit | Blocked | High |
| TC-445 | 103 | Rule | Plan with a separately approved higher limit | Submit | Allowed up to the approved limit | Medium |
| TC-446 | 103 | Negative | Course assigned to a term that is not the next Winter/Spring/Summer | Submit | Blocked | High |
| TC-447 | 107 | Negative | Exit-exam request was rejected, course left unassigned | Submit plan | Blocked | High |
| TC-448 | 108 | Negative | Student with zero failed courses | Request exit exam | Blocked | Medium |
| TC-449 | 108 | Security | Coordinator / Student token | Create an exit-exam request | 403 (Advisor only) | High |
| TC-450 | 109 | Security | Advisor token | Decide an exit-exam request | 403 (Coordinator only) | High |
| TC-451 | 109 | Negative | Request already decided | Decide again | Blocked | Medium |
| TC-452 | 113 | Security | Advisor token | Accept or reject a plan | 403 (Coordinator only) | High |
| TC-453 | 113 | Negative | Plan is a draft | Decide | Blocked | High |
| TC-454 | 116 | Rule | Calendar disconnected | Sync | Blocked; stored tokens removed | Medium |
| TC-455 | 116 | Rule | Sync run twice | Compare events | No duplicate events | Medium |
| TC-456 | 118 | Negative | Probation, good standing, probation | Evaluate | No warning email (not consecutive) | High |
| TC-457 | 118 | Rule | Third consecutive probation semester, scheduler re-run | Evaluate twice | No second email for the same term | High |
| TC-458 | 118 | Negative | Normal student on probation | Evaluate | No warning email | Medium |
| TC-459 | 119 | Positive | Coordinator assigns an advising student to an advisor | Check notifications | Advisor notified of the assignment | Medium |
| TC-460 | 121 | Negative | Advising deadline outside the lead window | Evaluate reminders | No reminder sent | Medium |
| TC-461 | 121 | Rule | Reminder already sent for the term | Evaluate again | No duplicate reminder | Medium |
| TC-462 | 122 | Security | Advisor / Student token | Open the pending-work dashboard | 403 (Coordinator only) | High |
| TC-463 | 123 | Security | Advisor / Student token | Open the global activity history | 403 (Coordinator/Administrator only) | High |
| TC-464 | 123 | Rule | Schedule is processed | Inspect activity history | Entry auto-created with the next schedule version | High |
| TC-465 | 128 | Negative | Admin | Import CSV with an invalid course type | No rows imported; error names the row and field | High |
| TC-466 | 128 | Negative | Admin | Import an empty or non-CSV file | Rejected with a clear message | Medium |
| TC-467 | 128 | Rule | CSV with 3 invalid rows | Import | All 3 reported, not just the first | High |
| TC-468 | 128 | Security | Non-admin token | Import a CSV | 403 | High |

The same list is saved as `testing/data/proposed_test_cases.json` and will become a sheet in the master workbook.

## 3. Problems in the existing test cases

**Undefined or contradictory expected results (need your decision before I automate them)**

| ID | Req | Problem | Suggested resolution |
| :--- | :--- | :--- | :--- |
| TC-044 | 21 | "Blocked or handled per integrity rule (define expected)" | Block deletion of a course referenced by an offering |
| TC-238 | 29 | "Blocked or warning (define expected)" | Block |
| TC-261 | 57 | "Accept (inclusive) or reject (exclusive) - define and test both" | Test the current backend behavior and record it as the rule |
| TC-276 | 74 | "Last-write-wins OR optimistic lock - define" | Test current behavior; report if silent corruption occurs |
| TC-102 | 51 | Rejects `6412345`, but the requirement only defines the XX-XXXX format and never says malformed IDs are rejected | Treat as "no match / validation hint", not an error |
| TC-229, TC-230, TC-232, TC-233 | 22, 25 | Rules not in the requirements (publish needs a slot, capacity > 0, start before end, room validation). Rooms are free text in the data model | Keep 230 and 232 (sensible validation); drop 229 and 233 unless you confirm them |
| TC-243 | 32 | "Tamper client total" is a UI action | Re-scope to: the server computes the total |
| TC-251 | 43 | "Denied for detail view (list may be visible per spec)" is hedged | Detail view denied for an unassigned Advisor |
| TC-227 | 14 | "Advisor A loses edit access" is not in the requirement | Keep, but confirm |

**Near-duplicates** (will be implemented once and linked to both IDs): TC-016/348, TC-183/311, TC-184/312, TC-206/331, TC-209/334, TC-196/319, TC-197/320.

## 4. Not backend-testable (manual only)

- NFR-01 to NFR-12 (layout, feedback, navigation, learnability, visibility, efficiency, error design, satisfaction).
- UI-only parts: redirects and dashboards after login (TC-001, TC-002), browser back (TC-012), logout redirect (TC-011), weekly grid layout (TC-241), PDF matches screen (TC-255).
- The backend half of these is still automated (for example login returns a token and the correct role).
- X-06 (session expiry mid-form) is automated at API level as "expired token is rejected"; the re-auth UX is manual.

## 5. Seed scan

**What the seed already provides (usable as is)**

| Need | Seed data |
| :--- | :--- |
| Accounts | 1 administrator, 1 coordinator, 6 advisors, 14 advising students, 14 normal students; passwords in `docs/testing/SEED_DATA_SUMMARY.md` |
| Exactly 1 failed course | Ahmed Ali (64-10001), Youssef Ayman (64-10005) |
| Exactly 2 failed courses | Sara Hassan, Salma Ahmed, Nour Essam, Hazem Magdy, Layla Fouad, Adham Ehab |
| 3 failed courses | Fares Medhat (64-10101) |
| No history | Mariam Alaa (64-10006) |
| Exactly 157 completed hours | Nour Essam (64-10004); more than 157: Youssef, Hesham, Dina, Marwan, Seif, Fares, Adham |
| Probation allowance bands | Sem 3: Sara/Hazem; sem 5: Salma (GPA exactly 3.70); sem 9: Youssef |
| Eligible and ineligible for bachelor project | Both present (see seed summary section 4) |
| Add-advisor flow | `severus.snape` and `dimitri.blaiddyd` are registered staff but not advisors |
| Swap pairs | CS semester 1 normal students in groups 1, 2 and 3 (Nadia, Ziad, Mona, Kareem) |
| Course data | All 65 courses in the curriculum sheet are in the seed with matching lecture/tutorial/lab hours; 10 electives; 77 total (12 extra are electives, BACH801 and SEM 1000) |
| Extra hours | One approved request deferred to the installment (Ahmed Ali) |

**Gaps in the seed**

| # | Gap | Needed for | Proposed fix |
| :--- | :--- | :--- | :--- |
| S1 | The active term's advising deadline (2026-11-18) has already passed, so every deadline-dependent action is blocked today for manual testers | Reqs 16, 17, 35, 40, 57 | Make seed term dates relative to the seed run date. Automated tests use a fixed clock and do not depend on this |
| S2 | No deactivated account | TC-005, TC-026, TC-350 | Add one inactive student and one inactive advisor |
| S3 | Advising reasons are only `Overload` and `Probation`. The requirement lists probation, more than two failed, unattended, undeclared major, transfer. "Overload" is not one of them | Req 59 | Rename reasons to match the requirement; add one undeclared-major student and one transfer student |
| S4 | No student with GPA just under probation (3.69) | TC-408 | Add one advising student, semester 4, GPA 3.69 |
| S5 | No advising probation student in semester 7 (allowance 28 to 21) | TC-406 | Add one advising student, semester 7, GPA 3.80 |
| S6 | Advising workflow states seeded: only Processed, Draft, Not Started | Reqs 6, 40-48, 80-92 | Create the other states in test setup helpers, not in the seed |
| S7 | No pending slot-change, swap, removal, graduation-plan or exit-exam records; no failed/cancelled payments; every wallet is exactly 5,000 EGP | Reqs 36-48, 64-69, 91-93, 103-115 | Create in test setup helpers (each test builds the exact state it needs) |
| S8 | No offering slot with one seat left | TC-079, TC-097, TC-138 (concurrency) | Test setup helper |
| S9 | `graduationPlans.json` and `exitExamRequests.json` are empty by design | Reqs 103-115 | Keep empty; tests create plans |

Recommendation: change the seed only for S1-S5 (small, useful for manual testers too). Everything stateful goes into per-test helpers, so tests stay independent of each other and of seed order. S3 renames existing reasons, so I will check which backend code reads `advisingReason` before changing it.

## 6. How tests will use the seed

`server/seed/seed.js` runs on require and calls `process.exit`, so tests cannot import it. The plan is to start `mongodb-memory-server` once per Jest run, run `node seed/seed.js` as a child process pointed at it (no change to the script), then reset that database to the seeded snapshot between suites. The seed script itself stays untouched apart from S1-S5.

## 7. Seeding sheet reconciliation (edit the workbook, as decided)

| ID | Workbook says | Real seed | New wording |
| :--- | :--- | :--- | :--- |
| DB-01 | 10 advising students | 14 (up to 17 if S3-S5 are approved) | State the actual count |
| DB-04 | Exactly 5 advisors | 6 | 6 |
| DB-02, DB-03, DB-05, DB-06, DB-07 | as written | match | no change (DB-07 verified by script against the curriculum sheet) |

## 8. Decisions I need from you before the next step

1. Approve the 119 proposed test cases (or strike some).
2. Resolve the existing-test ambiguities in section 3 (my suggested resolutions are in the table).
3. Approve seed changes S1-S5, or tell me to leave the seed completely untouched (then S2-S5 become test-helper data and S1 is only a documented caveat).
