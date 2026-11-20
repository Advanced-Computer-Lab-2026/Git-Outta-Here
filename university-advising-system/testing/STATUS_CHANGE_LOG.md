# Status Change Log

Applies the approved decisions D1-D7 from `STATUS_MAPPING.md`. Status values now come from `server/constants/statuses.js` (copied verbatim from `requirements.xlsx`). `Student.workflowStatus` is written only through `server/utils/workflowStatus.js` (`setWorkflowStatus`), which rejects any value outside the Req 6 lists.

## Value changes

| Field | Old | New | Decision |
| :--- | :--- | :--- | :--- |
| `Student.workflowStatus` (normal) | `Not Assigned` | `null` (clients show "—") | D1 |
| `Student.workflowStatus` (advising) | `Not Opened` | `Not Started` | D1 |
| `Student.workflowStatus` on reopen | `Draft` | `Reopened` (becomes `Draft` on the first edit) | D2 |
| `SlotChangeRequest.status` | `Expired` | `Rejected`, `advisorResponse` = "Expired: advising deadline passed" | D5 |
| `ExtraHoursRequest.settlementStatus` | `UNSETTLED`, `AWAITING_PAYMENT`, `PAID`, `DEFERRED`, `REFUNDED`, `CANCELLED` | `null` before approval; then `Awaiting Payment Choice`, `Paid`, `Deferred to Next Installment`, `Failed`, `Cancelled`, `Refunded` | D6 |
| `DraftSchedule.status` | `ACTIVE`, `READY_FOR_REVIEW`, `FINALIZED` (free text) | enum `Draft`, `Ready for Student Review`, `Processed` | D6 |
| `ProcessedSchedule.scheduleStatus` | free text | enum `Draft`, `Ready for Student Review`, `Ready to Process`, `Processed`, `Reopened` | D6 |
| `AcademicTerm.status`, `Wallet.status` | free text | enum `ACTIVE`, `INACTIVE` | row 15 |

## Behavior changes

- **One derivation.** `advisingService.calculateScheduleStatus` implements the precedence from `STATUS_MAPPING.md` section 3 (Processed, Change Request Pending, Pending Approval, Awaiting Payment Choice, Ready to Process, Ready for Student Review, Deferred to Next Installment, Reopened, Draft, Not Started). `refreshWorkflowStatus` persists it. It runs after extra-hours create/approve/reject/withdraw/cancel/refund/settle/pay, mandatory-removal create/decide, slot-change expiry, and every draft edit. **Deviation from the table:** `Deferred to Next Installment` ranks below `Ready for Student Review`/`Ready to Process` so Req 40 (slot-change requests while Ready for Student Review) keeps working.
- **Lists read the stored status.** The advisor list endpoints and the advising-details endpoint no longer recompute it. The schedule-status filter (Req 52) filters on the stored `workflowStatus`.
- **Fixed derivation bugs.** An open swap no longer yields `Pending Approval`; a pending slot-change request yields `Change Request Pending`. Pending extra-hours or removal requests yield `Pending Approval`.
- **Advisor list "blocking" column** now returns the stored blocking step (Req 50) instead of `PROBATION`/`None`.
- **Extra-hours approval** sets `settlementStatus` to `Awaiting Payment Choice`. The settlement-status filter accepts the labels case-insensitively. The settlement history reports a withdrawn request as `Cancelled`.
- **Expired slot-change requests** are rejected with a note, and the affected students' status is refreshed.
- **Profile "schedule status"** now returns the stored workflow status (was the latest `ProcessedSchedule.scheduleStatus`, or `Not Assigned`).

## Pre-existing failures this fixed

With an in-memory database, the original code failed 4 tests (330 of 334 passed): Phase 3 tests 12 and 15, the Req 92 deferral test, and the Req 93 retry test. All four expected a workflow status that was never written. After the change all 334 pass (run in band).

## Existing tests that were adapted (premise changed, not weakened)

- Value renames in `req89_97_*`, `extraHours_settlement`, `advisingSchedulePhase3`, `slotChangeRequestExpiration`.
- `advisingSchedulePhase1`: picks a student with no extra-hours requests (status is derived from them).
- `extraHours_settlement` (Req 90, 93) and `req89_97_integration` (Req 92, 96): clear the student's other requests and set the schedule stage first, because the status is derived from those.
- Phase 3 test 15 expects `Reopened`.

## Not done

- `scripts/migrateStatuses.js` is written but NOT run (it updates existing databases; `--dry-run` first).
- The advisor-name placeholder `Not Assigned` is a label for a missing advisor, not a status, and is unchanged.
- Extra-hours request decision labels such as `Pending Review` are display text for the Coordinator decision, unchanged.
