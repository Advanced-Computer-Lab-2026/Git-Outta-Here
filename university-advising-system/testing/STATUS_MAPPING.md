# Status Mapping (for approval)

Source of truth: `requirements.xlsx`. Nothing in the backend has been changed. This document lists every status field, what the spec allows, what the code does today, and the proposed change. Counts are file references found by search (server code / seed JSON / existing tests / client).

## 1. Statuses the requirements specify

| Req | Entity | Allowed values |
| :--- | :--- | :--- |
| 6 | Normal-student workflow | Schedule Assigned, Swap Request Open, Swap Completed, Swap Withdrawn, Swap Expired |
| 6 | Advising-student workflow | Not Started, Draft, Ready for Student Review, Change Request Pending, Pending Approval, Awaiting Payment Choice, Deferred to Next Installment, Ready to Process, Processed, Reopened |
| 38 | Whole-schedule swap request | Open, Completed, Withdrawn, Expired |
| 41 | Slot-change request | Pending, Approved, Rejected, Withdrawn |
| 95 | Extra-hours settlement history | Awaiting Payment Choice, Paid, Deferred to Next Installment, Failed, Cancelled, Refunded (plus the Coordinator decision: approved / rejected) |
| 8, 10 | Account | active / inactive |
| 27, 24 | Course offering | published / unpublished draft |
| 87, 109, 69, 113 | Decisions | approve / reject (graduation plan: accept / reject; rejected plan returns to private draft) |

## 2. Field-by-field mapping

"OK" means the field already matches the spec and only gets tests.

| # | Field | Current values | Spec | Proposed change | Refs (server / seed / tests / client) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `Student.workflowStatus` (normal) | adds `Not Assigned` (default) | no such status | **D1**: remove; unassigned normal students have no status (`null`, shown as "-") | 14 / 7 / 0 / 8 |
| 2 | `Student.workflowStatus` (advising) | adds `Not Opened` | no such status | Merge into `Not Started` | 5 / 0 / 0 / 1 |
| 3 | `Student.workflowStatus` | `Reopened` is in the enum but never set; reopen sets `Draft` | Req 6 lists `Reopened`; Req 82 says "returns to Draft" | **D2**: set `Reopened` on reopen; it behaves exactly like `Draft` for editing and becomes `Draft` on the first edit | 2 / 0 / 1 / 7 |
| 4 | `Student.workflowStatus` | `Awaiting Payment Choice` and `Deferred to Next Installment` are never written or derived for the student | Req 6, 59, 81, 122 require them | **D3**: derive them from the student's approved extra-hours requests (see section 3) | 0 / 0 / 0 / - |
| 5 | `Student.workflowStatus` | `Pending Approval` is returned when there is a pending slot change **or an open swap** | Pending slot change = `Change Request Pending`; swaps belong to normal students only | **D3**: fix the derivation (section 3) | 1 / 0 / 0 / - |
| 6 | Workflow source of truth | Stored on `Student` and recomputed by `calculateScheduleStatus` (advisor lists) and a separate pipeline in `studentController` | one calculated value (Req 6, 59, 122) | **D4**: one validated setter writes the stored value on every transition; all lists read it | - |
| 7 | `Student.blockingStep` | Advisor list returns `PROBATION`/`None` instead of the stored blocking step | Req 50: show blocking step | Read the stored `blockingStep` | `advisorController` |
| 8 | `SlotChangeRequest.status` | adds `Expired` (set by a scheduler) | Pending, Approved, Rejected, Withdrawn | **D5**: scheduler sets `Rejected` with response note "Expired: advising deadline passed"; remove `Expired` | 4 / 0 / 2 / 6 |
| 9 | `SwapRequest.status` | Open, Completed, Withdrawn, Expired | same | OK | - |
| 10 | `ExtraHoursRequest.settlementStatus` | UNSETTLED, AWAITING_PAYMENT, PAID, DEFERRED, REFUNDED, CANCELLED; code also checks `FAILED` which the enum rejects | Awaiting Payment Choice, Paid, Deferred to Next Installment, Failed, Cancelled, Refunded | **D6**: store the spec labels verbatim, add `Failed`, remove `UNSETTLED` (no settlement status until the request is approved) | 8+4+22 / 0 / 22+13+19 / 3+33 |
| 11 | `ExtraHoursRequest.status` | PENDING, APPROVED, REJECTED, WITHDRAWN, CANCELLED | decision approve / reject, withdraw (Req 96), cancel (Req 102) | OK (no spec list to contradict); documented mapping only | - |
| 12 | `ExtraHoursRequest.settlementOption` | WALLET, GATEWAY, INSTALLMENT, PENDING | Req 90-92 options | OK | - |
| 13 | `DraftSchedule.status` | free text, default `ACTIVE`; code writes `READY_FOR_REVIEW`, `FINALIZED` | not specified; duplicates workflow states | **D6**: enum `Draft`, `Ready for Student Review`, `Processed` (was ACTIVE, READY_FOR_REVIEW, FINALIZED) | 8 / 0 / 3+2 / 0 |
| 14 | `ProcessedSchedule.scheduleStatus` | free text; code writes `Processed`, `Draft`, `Ready for Student Review`, `Ready to Process` | advising workflow states | Constrain to those four (plus `Reopened` if D2) | 11+ / 0 / - / - |
| 15 | `ProcessedSchedule.status`, `Wallet.status`, `AcademicTerm.status`, `Course.status` | free text / ACTIVE-INACTIVE | not specified | Add an enum matching the values already used; no behavior change | - |
| 16 | `CourseOffering.publicationStatus` | `draft`, `published` | published / unpublished draft | OK ("draft" = unpublished) | - |
| 17 | `ExitExamRequest.status`, `MandatoryCourseRemovalRequest.status` | PENDING, APPROVED, REJECTED | approve / reject | OK | - |
| 18 | `GraduationPlan.status` | DRAFT, SUBMITTED, ACCEPTED, REJECTED | Req 106, 107, 113 | OK; tests check that a rejected plan returns to DRAFT | - |
| 19 | `Payment.status`, `DeferredCharge.status` | PENDING/COMPLETED/FAILED/REFUNDED; OUTSTANDING/PAID/CANCELLED | Req 92-95 | OK; mapping to Req 95 labels documented | - |
| 20 | `User.status`, `Student.enrollmentStatus`, `Advisor.status` | ACTIVE/INACTIVE; Advisor adds `REMOVED` | active / inactive; Req 12 removes an advisor | OK (`REMOVED` is the Req 12 soft delete) | - |
| 21 | Extra-hours timeline step labels | `Submitted`, `Active` | not statuses (display steps) | OK; timeline `currentStatus` must use only Req 95 labels | - |
| 22 | `Student.currentSemester` | enum 1,3,5,7,9 | Req 59 allowance "from semester 8 onward" | Left as is (seed only uses odd semesters); test uses semester 9 for the 24-hour band | - |

## 3. Derivation rules I will implement and test (D3, D4)

For an advising student, in this precedence (first match wins):

1. Schedule `Processed` -> `Processed`
2. Pending slot-change request -> `Change Request Pending`
3. Pending extra-hours request awaiting the Coordinator, or pending mandatory-removal request -> `Pending Approval`
4. Approved extra-hours request, settlement not chosen -> `Awaiting Payment Choice`
5. Approved extra-hours request settled by installment, schedule not yet processed -> `Deferred to Next Installment`
6. Student accepted the schedule -> `Ready to Process`
7. Draft marked ready -> `Ready for Student Review`
8. Draft exists, or schedule was reopened and edited -> `Draft`; reopened and not yet edited -> `Reopened`
9. Otherwise -> `Not Started`

Normal students: `Schedule Assigned` on assignment, then `Swap Request Open`, `Swap Completed`, `Swap Withdrawn`, `Swap Expired` exactly as the swap lifecycle moves. No derived status for a student with no group.

One validated helper (`setWorkflowStatus`) will be the only place that writes `workflowStatus`, and it rejects any value outside the Req 6 lists.

## 4. Bugs already visible from reading the code

These will get failing-then-fixed tests:

- `calculateScheduleStatus` returns `Pending Approval` for an open swap (swaps are for normal students).
- `settlementStatus === 'FAILED'` is checked but `FAILED` is not in the enum, so a failed settlement can never be saved.
- `Awaiting Payment Choice` and `Deferred to Next Installment` never appear in the student's workflow status or the Coordinator dashboard (Req 122).
- Advisor list "blocking" column shows `PROBATION`/`None`, not the blocking step (Req 50).
- Reopen sets `Draft`, so `Reopened` is dead.
- `Not Opened` is treated as a second "not started" in `calculateScheduleStatus`.

## 5. Decisions

| # | Question | Recommendation |
| :--- | :--- | :--- |
| D1 | Normal student with no group: no status (`null`) or keep `Not Assigned` as a documented extra? | `null` |
| D2 | Reopen: set `Reopened` (acts as Draft) or keep `Draft` and drop `Reopened`? | Set `Reopened` |
| D3 | Approve the derivation rules in section 3 (including what `Pending Approval` means: pending extra-hours or removal request) | Approve |
| D4 | One stored status written by one validated helper (lists stop recomputing) or keep both paths? | One stored status |
| D5 | Expired slot-change requests: auto-`Rejected` with a note, or leave `Pending`? | `Rejected` with note |
| D6 | Store spec labels verbatim in the database (Title Case), or keep upper-case codes plus a label map? | Verbatim |
| D7 | Update the client strings that compare against changed values (about 60 places), and add a one-off migration script `server/scripts/migrateStatuses.js` for existing databases; seed JSON and seed.js updated too | Yes |

## 6. How the fix would proceed after approval

1. Add the status constants (one file, e.g. `server/constants/statuses.js`) holding the spec lists; models import enums from it.
2. Change models, controllers and services per section 2; add `setWorkflowStatus`.
3. Update `seed.js` / seed JSON, then the client strings (D7), then the migration script.
4. Re-run the module-export and route-table snapshot and the existing test suites; every change is tested with `TC-xxx` tests that assert the spec values.
5. Any change that alters behavior is listed in a change log with the old and new value.
