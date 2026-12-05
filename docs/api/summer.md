# Summer Term API

Voting, registration, seat payment, "add summer course" requests, finalization and Summer schedules (Req. 129-148). The requirements and the shared rules are in [../extra features/summer_term.md](../extra%20features/summer_term.md). Term settings are part of the [Academic Terms API](terms.md); voting-list courses and publication are part of the [Offerings API](offerings.md); the coordinator's decision on a forwarded request is `PUT /api/extra-hours/:id` ([payments.md](payments.md)).

## General Information
- **Base URL**: `/api/summer`
- **Auth Header**: Required (JWT).
- **Controller**: `summerController.js`; **Models**: `SummerVote`, `SummerRegistration`, `AcademicTerm.summer`, `CourseOffering`, `ExtraHoursRequest` (`isSummer`), `Payment`, `Wallet`, `ProcessedSchedule`.
- **Responses**: `{ "success": true, "data": ... }`. A refused action returns `{ "success": false, "message": "...", "details": [] }`; registration refusals put a code in `details`: `NOT_ELIGIBLE`, `CREDIT_LIMIT`, `CLASH` or `FULL`.
- **Current Summer term**: the earliest term with Summer settings whose `termEnd` has not passed.
- **Student routes** are for active **Advising** students: `403` for a Normal student or an inactive enrolment, `404` without a student profile.

## Rules shared by the endpoints
- **May vote for or register in a course**: the course is of the student's major (or `BOTH`), its prerequisites are passed, it was not passed already, and it is not the bachelor project. The recommended semester is not a restriction.
- **Price**: EGP 800 per credit hour, EGP 1,000 when the student failed the course before. Fixed at registration and used for refunds.
- **Credit limit**: held and paid seats count against the term's `maxSummerCreditHours`; courses with an approved add summer course request do not.
- **Groups**: students choose courses only. The system picks a group without a time clash and with free seats, moving another Summer seat to a different group if that is the only way (never one whose schedule is finalized).
- **Seat hold**: a new seat is `Pending_Payment` until `now + seatHoldMinutes`, never past the registration deadline.
- **Registration statuses**: `Waitlisted`, `Pending_Payment`, `Paid`, `Expired`, `Cancelled`, `Refunded`.

---

## Staff endpoints

### 1. `GET /terms/current` (ADMINISTRATOR, COORDINATOR, ADVISOR, Req. 129, 132)
- **Returns**: `200` the current Summer term summary `{ id, name, votingStart, votingEnd, votingState, minVotes, registrationDeadline, registrationClosed, seatHoldMinutes, maxSummerCreditHours, finalizedAt }`, or `null`. `votingState` is `UPCOMING`, `OPEN` or `CLOSED`.

### 2. `GET /terms/:termId/results` (ADMINISTRATOR, COORDINATOR, Req. 132)
- **Returns**: `200` `{ term, offerings: [{ id, course, publicationStatus, minEnrollment, capacity, votes, eligibleToOffer, paid, pending, waitlisted, refunded }] }`. `votes` and `eligibleToOffer` are `null` until voting closes. Only totals are returned, never who voted.
- **Errors**: `400` invalid id or a term without Summer settings; `404` term not found.

### 3. `POST /terms/:termId/finalize` (COORDINATOR, Req. 135, 148)
- **Logic**:
  1. Closes unpaid seats and waiting lists (`Expired`) and expires undecided add summer course requests.
  2. A published offering with at least `minEnrollment` paid students is confirmed.
  3. Any other published offering is cancelled in one transaction: every paid registration is refunded to the wallet (`Refunded`, its `Payment` marked `REFUNDED`), seat counts are reset, and the course is removed from processed schedules of the term. Affected students are notified in-app and by email.
  4. Stamps `summer.finalizedAt`.
- **Returns**: `200` `{ term, confirmed: [{ courseCode, paid, minEnrollment }], cancelled: [{ courseCode, paid, minEnrollment, refunded }] }`.
- **Errors**: `409` before the registration deadline or when already finalized; `400`/`404` as above.

## Student endpoints

### 4. `GET /voting` (Req. 136)
- **Returns**: `200` `{ term, courses: [{ id, courseCode, courseName, creditHours }], selected: [courseId] }`: the voting-list courses the student may take and their own vote. `term` is `null` when there is no Summer term.

### 5. `PUT /voting` (Req. 136)
- **Body**: `{ "courseIds": ["..."] }`. Replaces the vote; an empty list withdraws it.
- **Returns**: `200` `{ selected }`.
- **Errors**: `400` not a list of ids, or a course that is not on the list or not allowed; `404` no Summer term; `409` voting not started or closed.

### 6. `GET /courses` (Req. 137, 141, 142-144)
- **Returns**: `200` `{ term, onProbation, registeredHours, countedHours, offerings, registrations, requests }`.
  - `offerings`: published offerings the student may take (none until voting closes), each `{ id, course, amount, isRepeated, seatsLeft, state, message, requestStatus }`; `state` is `AVAILABLE`, `REGISTERED`, `WAITLISTED`, `CLOSED`, `OVER_LIMIT`, `CLASH` or `FULL`.
  - `registrations`: `{ id, offeringId, course, status, amount, isRepeated, paymentDeadline, waitlistPosition, paidAt, paymentMethod, refundedAt, closeReason, scheduleFinalized, slots }` (the slots carry the course times).
  - `requests`: the student's add summer course requests `{ id, offeringId, courses, status, response, createdAt }`.

### 7. `POST /registrations` (Req. 137, 138)
- **Body**: `{ "offeringId": "...", "waitlist": false }`. `waitlist: true` joins the waiting list when no seat is free.
- **Logic**: runs in a transaction serialized per student: eligibility, credit limit, group choice, seat count, then the registration.
- **Returns**: `201` `{ registration, courseCode, moved: [{ courseCode, from, to }] }`.
- **Errors**: `400` invalid id; `404` offering or course; `409` not published or voting not closed, deadline passed or term finalized, `NOT_ELIGIBLE`, already registered or waiting, `CREDIT_LIMIT`, `CLASH` (names the clashing courses), `FULL`, or no slots.

### 8. `DELETE /registrations/:registrationId` (Req. 137, 138)
Gives up an unpaid seat or leaves a waiting list; the freed seat goes to the first waiting student who can take it.
- **Returns**: `200` the closed registration.
- **Errors**: `400` invalid id; `404` not the student's registration; `409` paid, or already closed.

### 9. `GET /payments` (Req. 139)
- **Returns**: `200` `{ walletBalance, pending: [{ id, term, course, creditHours, amount, isRepeated, paymentDeadline }], cardPayments: [{ id, date, amount, courseCode, term }] }`. `pending` holds only seats whose hold has not ended.

### 10. `POST /registrations/:registrationId/pay` (Req. 139)
Pays a held seat from the wallet: balance debit, `WalletTransaction`, `Payment` (`WALLET`) and `Paid`, in one transaction.
- **Returns**: `200` `{ registration, payment, walletBalance }`.
- **Errors**: `400` invalid id or balance too low; `404`; `409` already paid, no seat held, or the hold ended.

### 11. `POST /registrations/:registrationId/checkout` (Req. 139)
Creates a Stripe Checkout session (test mode), the same flow as extra hours (Req. 91). Stripe returns the student to `/student/transactions?summer_session=...` or `?summer_cancelled=1`.
- **Returns**: `200` `{ url, sessionId }`.
- **Errors**: `503` no `STRIPE_SECRET_KEY`; otherwise as for wallet payment.

### 12. `GET /checkout/:sessionId/confirm` (Req. 139)
- **Logic**: a paid session pays the seat if it is still held. If the seat was released or cancelled meanwhile, the payment is stored as `REFUNDED` and the amount goes to the wallet. Calling it again returns the stored payment.
- **Returns**: `200` `{ payment, creditedToWallet }`.
- **Errors**: `400` a session of another kind; `402` not paid; `403` another student's payment; `404`; `503` gateway not configured.

### 13. `POST /requests` (Req. 142)
"Add summer course request": asks to take one published course above the credit limit. No seat is held and nothing is charged for the request.
- **Body**: `{ "offeringId": "...", "reason": "optional" }`.
- **Returns**: `201` an `ExtraHoursRequest` with `isSummer: true`, `summerOffering`, status `AWAITING_ADVISOR`; the advisor is notified.
- **Errors**: `400` invalid id; `403` probation; `404` course not open; `409` voting not closed, deadline passed, not eligible, already registered or waiting, the course fits within the limit, a request already exists, or no assigned advisor.

## Advisor and coordinator endpoints

### 14. `PUT /requests/:requestId/advisor-decision` (ADVISOR, Req. 143)
- **Body**: `{ "decision": "FORWARD" | "DECLINE", "note": "optional" }`.
- **Logic**: forwarding makes the request `PENDING` for the coordinator; declining makes it `REJECTED` and notifies the student.
- **Errors**: `400` invalid decision or id, or the registration deadline passed; `403` not the assigned advisor; `404`; `409` not waiting for the advisor.

### 15. `GET /schedules` (ADVISOR, COORDINATOR, Req. 140)
- **Returns**: `200` `{ term, students: [{ id, studentId, name, major, creditHours, finalized, courses: [{ courseCode, courseName, creditHours, slots }] }] }`: students with paid Summer courses (an advisor sees only their own).

### 16. `POST /schedules/:studentId/finalize` (ADVISOR, COORDINATOR, Req. 140)
Turns the paid courses, in the groups already held, into the `Processed` schedule of the Summer term, logs the activity and notifies the student. Groups are not changed. `:studentId` is the document id or the student number.
- **Returns**: `200` the `ProcessedSchedule`.
- **Errors**: `403` an advisor not assigned to the student; `404` student or no Summer term; `409` nothing paid, or already finalized.

---

## Timed events
`services/summerSchedulerService.js` runs every minute (not in tests):

| When | What happens |
| :--- | :--- |
| Voting opens (the term has offerings) | Advising students are notified in-app and by email (Req. 145) |
| 24 hours before the voting deadline (window longer than a day) | Reminder to advising students (Req. 145) |
| Voting closes | Administrators and coordinators are notified (Req. 131) |
| First Summer offering published | "Registration open" notice, once (Req. 146) |
| 24 hours before the registration deadline | Reminder (window longer than a day) |
| A third of a seat hold is left | One warning, in-app and email (Req. 147) |
| A hold ends | The seat is released and offered to the waiting list (Req. 138, 147) |
| Registration deadline | Waiting lists and undecided requests expire; coordinators are told to finalize (Req. 134, 142-144) |

Each one-time notice is stamped on `term.summer`, so restarts do not repeat it; moving a date makes its notices due again.
