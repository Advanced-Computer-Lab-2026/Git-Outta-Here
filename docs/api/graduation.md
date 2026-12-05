# Graduation Plans and Exit Exams API

Requirements 103-115. An Advisor drafts a graduation plan for a student, submits it, the Coordinator accepts or rejects it, and an accepted plan becomes visible to the student. Exit-exam requests let one remaining failed course be replaced by an exit exam.

## General Information
- **Base URLs**: `/api/graduation` and `/api/exit-exams`
- **Auth Header**: Required (JWT).
- **Controllers**: `graduationController.js`, `exitExamController.js`; **Service**: `graduationPlanQueryService.js` (visibility, filters, search); **Models**: `GraduationPlan`, `ExitExamRequest`, `AcademicRecord`.
- Routes with roles: [endpoint_index.md](endpoint_index.md).
- **Advising deadline (Req. 16, 17)**: a plan spans several future terms, so the deadline is the `ACTIVE` term's. Once it has passed, `POST /`, `PUT /:id`, `DELETE /:id` and `POST /:id/submit` of `/api/graduation` (`graduationPlanOpen`) and `POST /api/exit-exams` (`exitExamRequestOpen`, both in `middleware/advisingDeadlineMiddleware.js`) answer `400`. Reading plans and requests, and the coordinator's decisions, stay open.

## Plan object
```json
{
  "_id": "665f...",
  "student": "665a...",
  "advisor": "665b...",
  "status": "DRAFT",
  "plannedTerms": [
    {
      "termName": "Winter 2026",
      "termSeason": "WINTER",
      "academicYear": "2025-2026",
      "courses": [{ "course": "665c...", "courseCode": "CSEN 701", "creditHours": 6, "isExitExam": false }],
      "totalCredits": 6
    }
  ],
  "totalRemainingCredits": 6,
  "submittedAt": null,
  "decidedAt": null,
  "coordinatorResponse": null,
  "decisionHistory": []
}
```
`status` is `DRAFT` (private to the creating advisor), `SUBMITTED`, `ACCEPTED` or `REJECTED`. A rejected plan is stored as `DRAFT` again (the rejection stays in `decisionHistory` with its note). A `REJECTED` entry of `decisionHistory` also carries a `snapshot`: a frozen copy of the plan as it was submitted (`submittedAt`, `totalRemainingCredits`, and `plannedTerms` with each course's `courseCode`, `creditHours`, `isExitExam` and `course.courseName`). The snapshot is what the Coordinator's *rejected* records show; rejections made before snapshots existed have none.

## Visibility rules (Req. 106, 110, 114)
- An **advisor** sees the plans of the advising students **currently assigned** to them (`403` for any other student's plan, `403` when the account has no advisor profile). After a reassignment the new advisor sees the student's submitted plans and the previous advisor no longer does.
- A **DRAFT** is visible only to the advisor who created it, and only while the student is still assigned to them. Anyone else gets `404 Graduation plan not found`. Creating a plan, and editing, deleting or submitting a draft, also require the student to be assigned to the advisor (`403`).
- A **Coordinator** sees submitted plans only, never drafts.
- A **student** sees only their own **accepted** plan.

---

## Plan endpoints (`/api/graduation`)

### `POST /` (ADVISOR, Req. 103, 106)
Creates (or overwrites the same advisor's existing draft for the student) a private draft.
- **Body**: `{ "studentId": "<student _id>", "plannedTerms": [{ "termName", "termSeason", "academicYear", "courses": [{ "courseId", "isExitExam" }] }] }`.
- **Validation** (`validatePlannedTerms`):
  1. `termName` is `Winter|Spring|Summer YYYY`, matches `termSeason`, and is not before the current term.
  2. Each course has a **published** course offering in that exact term, or, for a Summer term, an offering on its voting list (draft; never cancelled). The offering's term must have the planned term's name. Otherwise, including a draft offering outside Summer, it fails with `Course <code> has no published offering in <term>.`
  3. Each course is offered in the term's season (`offeringSeason`).
  4. Each prerequisite is passed already or scheduled in an **earlier** planned term.
  5. The credits of a term do not exceed the student's limit: the allowance of their semester (34/30/28/24, 25% less on probation) plus approved extra hours, at most 34.
- **Returns**: `201` with the plan. **Errors**: `400` missing fields or a failed rule (the message names it); `403` no advisor profile; `404` student or course not found.

### `PUT /:id` (ADVISOR, Req. 104)
Replaces `plannedTerms` of a draft with the same validation. **Errors**: `400` the plan is not a draft (`A submitted or finalized plan cannot be updated.`) or a failed rule; `404` not found or not created by this advisor.

### `DELETE /:id` (ADVISOR, Req. 105)
Deletes a draft. **Returns**: `200` `{ id }`. **Errors**: `400` not a draft; `404` not found or not created by this advisor.

### `POST /:id/submit` (ADVISOR, Req. 107)
Submits a draft to the coordinator.
- **Rules**: every remaining core course of the student's major (not passed, and not in the student's latest processed schedule, which means it is in progress) must be assigned to a planned term, or covered by an **approved** exit-exam request; a course marked `isExitExam` needs an approved request.
- **Effect**: status `SUBMITTED`, `submittedAt` set, previous coordinator note cleared, coordinators notified.
- **Errors**: `400` not a draft or a rule above is broken (`Submission blocked: ...`); `404` not found or not created by this advisor.

### `PUT /:id/decision` (COORDINATOR, Req. 113)
- **Body**: `{ "decision": "ACCEPTED" | "REJECTED", "note": "text" }` (`status` and `coordinatorResponse` are accepted as alternative field names; case-insensitive).
- **Rules**: the note is required and at most 1000 characters; only a `SUBMITTED` plan can be decided.
- **Effect**: `ACCEPTED` stores the decision and makes the plan visible to the student; `REJECTED` returns the plan to its advisor as a private `DRAFT`. The decision is appended to `decisionHistory` and the student is notified.
- **Errors**: `400` invalid decision, missing or too long note; `404` unknown, malformed id or a private draft; `409` already decided.

### `GET /` (ADVISOR, COORDINATOR, Req. 110-112)
The plans the caller may see (advisor: the plans of their currently assigned students, with drafts only their own; coordinator: every submitted plan). Optional filters: `status`, `advisorId`, `from`, `to` (submission date, inclusive), `q` (student ID, advisor full name or advisor GUC email, case-insensitive partial), `studentId`.

### `GET /submitted` (ADVISOR, COORDINATOR)
Same filters with paging: `page` (default 1) and `limit` (default 25, max 100).
- **Returns**: `{ items, total, page, limit, totalPages, counts, advisors }` where `counts` is the number of plans per status and `advisors` (coordinators only) lists the advisors who have plans. An advisor sees drafts only with `includeDrafts=true`, `scope=mine` or `status=DRAFT`.

### `GET /rejected` (COORDINATOR)
Every rejection as a read-only record of the plan as it was rejected, newest first: `{ items, total }`. A record is shaped like a plan (`student`, `advisor`, `plannedTerms` from the snapshot, `totalRemainingCredits`, `submittedAt`, `coordinatorResponse` = the note, `decidedAt`) plus `status: "REJECTED"`, `isDecisionRecord: true`, `planId`, `hasSnapshot`, and an `_id` of the form `<planId>-r<index of the decision in decisionHistory>`. The plan itself is the advisor's private draft again and stays hidden from the Coordinator (Req. 106, 113); if the advisor resubmits it, it appears as a new `SUBMITTED` plan beside the record. A record without a snapshot has empty terms and `null` credits and submission date.

### `GET /rejected/:id` (COORDINATOR)
One rejection record by its `<planId>-r<n>` id. **Errors**: `404` malformed id, unknown plan, or an entry that is not a rejection.

### `GET /plannable-offerings` (ADVISOR, Req. 103, 133)
- The offerings the plan builder may use: every published one, and the draft ones of Summer terms. Each has `course`, `term.name` and `publicationStatus`. **Returns**: `200` with the list.

### `GET /my-plan` (STUDENT, Req. 114)
The student's latest accepted plan (without `decisionHistory`), or `null` with the message `No accepted graduation plan yet`. **Errors**: `403` no student profile.

### `GET /:id`
One plan with its courses, subject to the visibility rules. **Errors**: `403`/`404` as described.

---

## Exit-exam endpoints (`/api/exit-exams`)

### `POST /` (ADVISOR, Req. 108)
- **Body**: `{ "studentId": "<student _id>", "courseId": "...", "reason": "text" }` (all required).
- **Rules**: the student must have **exactly one** failed course (failed and never passed afterwards) and `courseId` must be that course.
- **Returns**: `201` the request (`PENDING`); coordinators are notified.
- **Errors**: `400` missing fields, not exactly one failed course, or another course; `403` no advisor profile, or the student is not assigned to this advisor; `404` student or course.

### `GET /` (ADVISOR, COORDINATOR, Req. 109)
Requests with student and advisor names, newest first. An advisor sees only the requests of the advising students currently assigned to them (`403` when the account has no advisor profile); a coordinator sees all.

### `GET /mine` (STUDENT, Req. 115)
The student's own requests with course and advisor. **Errors**: `403` no student profile.

### `PUT /:id/decision` (COORDINATOR, Req. 109)
- **Body**: `{ "status": "APPROVED" | "REJECTED", "coordinatorResponse": "optional note" }`.
- **Rules**: only a `PENDING` request can be decided. The student is notified.
- **Errors**: `400` invalid status or already decided; `404`.
