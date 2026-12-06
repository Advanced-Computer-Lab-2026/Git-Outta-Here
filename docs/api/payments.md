# Financials, Extra Hours and Wallet API

Extra credit hours (Req. 83-102): an advisor requests them, the coordinator decides, the student settles the cost (wallet, sandbox card or installment deferral), and the coordinator can reverse a settled request. Also the student's wallet history and the receipts.

## General Information
- **Base URLs**: `/api/extra-hours`, `/api/wallet`, `/api/payments`, `/api/deferred-charges`
- **Auth Header**: Required (JWT).
- **Controllers**: `extraHoursController.js`, `walletController.js`, `paymentController.js`, `deferredChargeController.js`; **Models**: `ExtraHoursRequest`, `Wallet`, `WalletTransaction`, `Payment`, `DeferredCharge`.
- Routes with roles: [endpoint_index.md](endpoint_index.md).
- Summer tuition is not an extra-hours purchase: its endpoints are in [summer.md](summer.md) and use the same wallet, `Payment` and Stripe Checkout.

## Add summer course requests (`isSummer: true`, Req. 142-144)
They are stored as `ExtraHoursRequest` documents but follow their own flow: `AWAITING_ADVISOR` -> `PENDING` (advisor forwards) or `REJECTED` (advisor declines) -> `APPROVED` or `REJECTED` (coordinator), or `CANCELLED` when still undecided at the Summer registration deadline.
- `POST /` refuses a Summer term (`400`).
- `GET /` lists them with the other requests, but the coordinator and administrator do not see `AWAITING_ADVISOR` ones.
- `PUT /:id` decides a forwarded one: only before the registration deadline, never approving a probation student, with no extra-hours limit check and no settlement.
- Withdraw, cancel, settlement, payment, checkout and refund routes refuse them (`400`); `GET /my`, `GET /my/settlements` and `GET /financials` leave them out; they never count in extra-hours limits.
- `GET /:id/history` returns the recorded events only (submitted, forwarded or declined, approved or rejected, expired).

## Request lifecycle
`status`: `PENDING` -> `APPROVED` or `REJECTED`; a pending request can be `WITHDRAWN`, an approved one `CANCELLED`.
`settlementStatus` (only after approval): `Awaiting Payment Choice` -> `Paid` or `Deferred to Next Installment`; a declined card sets `Failed` (the student may retry or defer); a cancelled unsettled request becomes `Cancelled`; a reversed one `Refunded`. Once a request is `Paid` or `Deferred to Next Installment`, its courses are added to the student's draft for the request's term (courses only, marked `fromExtraHours`; slots are still picked in the builder) and the student's advisor gets an `EXTRA_HOURS / PAID` notification to pick the slots. When the schedule is processed, the draft still gets the courses, the processed schedule is not changed, and the notification asks the advisor to reopen the schedule. Without a draft for that term, the courses are added when the draft is created. A failure here is logged and does not undo the payment.
Price per credit hour: EGP 800 for a new course, EGP 1,000 for a repeated course. The hours become active (`student.approvedExtraHours`, `isApplied: true`) when the request is paid or deferred.

---

## Extra-hours endpoints (`/api/extra-hours`)

### `POST /` (ADVISOR, Req. 83)
- **Body**: `{ "studentId": "<student _id>", "termId": "<term _id>", "requestedCourses": [{ "courseId": "...", "isRepeated": false }] }`.
- **Rules**: the caller must be the student's **assigned advisor**; the term's advising deadline must not have passed; probation students cannot receive extra hours; the bachelor project (BACH801) cannot be requested (it is planned in the schedule builder, Req. 60); the requested hours must be within the student's extra-hours limit (`services/extraHoursLimitService.js`): a student not graduating within one year may add at most 3 hours above the standard allowance and never past 34 in total (so none on a full 34-hour allowance); a graduating student (semester 9 or higher, or an accepted graduation plan) may reach 34 in total. Hours of the term's other requests that still hold them (pending; approved and not reversed; cancelled while awaiting reversal) count against both limits. Req. 60: when the student's draft for that term has the bachelor project planned for it, these hour limits do not apply; instead the requested courses together with the draft's courses and the courses of the term's earlier requests that still hold their hours (each course once) must stay within four courses, two core and two humanities, with **no electives** (only core and humanities courses can be taken with the project) (`400` with the limit otherwise).
- **Returns**: `201` the request (`PENDING`) with `itemizedCost: { totalHours, subtotals: [{ courseCode, creditHours, pricePerHour, subtotal }], totalCost }`; coordinators are notified.
- **Duplicates**: a course the student already holds through another request for the same term is refused (`400`, naming the codes). A request holds its courses while it is `PENDING`, `APPROVED` and not `Refunded` or `Cancelled` (awaiting payment, failed, paid, deferred), or `CANCELLED` with `Paid` or `Deferred to Next Installment` (waiting for the reversal). A refunded, cancelled-before-payment, withdrawn or rejected request frees its courses.
- **Errors**: `400` missing fields, advising deadline passed, probation student, bachelor project requested, limit exceeded, course already held by another request of the term; `403` no advisor profile or not the assigned advisor; `404` student or course.

### `GET /` (STUDENT, ADVISOR, COORDINATOR, Req. 84-86)
A student sees their own requests, an advisor the requests of the advising students **currently assigned** to them (whoever submitted the petition; `403` when the account has no advisor profile), a coordinator all. Coordinators may filter with `studentId` (partial match), `advisorId`, `decision` (status), `settlementOption`, `settlementStatus`. Each item has the student, advisor and term populated, newest first.

### `GET /my` (STUDENT, Req. 88, 90)
The student's requests with their settlement state. **Errors**: `404` no student profile.

### `GET /my/settlements` (STUDENT, Req. 97)
The student's settlement history: one record per approved, cancelled, withdrawn, paid, deferred or refunded request, with its settlement option (`WALLET`, `GATEWAY`, `INSTALLMENT`, `PENDING`, with a readable label; `GATEWAY` reads "Card"), settlement status, and the related payment or deferred charge. A reversed record carries `refundHistory` and `cancellationReason`: `Refunded` means the money went back to the wallet (`WALLET_REFUND`), `Cancelled` with a `DEFERRED_CANCEL` entry is a cancelled deferred charge (its `refundedAt` is when it was cancelled); a cancelled deferral is never reported as `Refunded`.

### `GET /financials` (COORDINATOR, ADMINISTRATOR, Req. 101)
All requests with student name and email, newest first (financial records). Each record also has `reference`: the transaction reference of its Payment, else the installment reference of its DeferredCharge, else `null` (looked up in two batched queries). Paying or deferring stores the reference only on those records, not in `decisionHistory`. `refundHistory.refundedBy` is populated with `fullName` (who refunded or cancelled the charge).

### `GET /:id` (STUDENT, ADVISOR, COORDINATOR, Req. 84, 88)
One request with itemized cost. A student can open only their own and an advisor only one of a student currently assigned to them (`403` otherwise); `404` when unknown.

### `GET /limit` (assigned ADVISOR, COORDINATOR, Req. 83)
- **Query**: `studentId`, `termId` (both required); `requestId` to get the limit that applies to deciding that request.
- **Returns**: `{ standardAllowance, heldHours, graduatingWithinOneYear, probation, bachelorPlanned, maxNewHours }`; `maxNewHours` is `null` when the bachelor project's course limits apply instead.
- **Errors**: `400` missing or invalid ids; `403` another role or an advisor not assigned to the student; `404` student.

### `PUT /:id` (COORDINATOR, Req. 87)
- **Body**: `{ "status": "APPROVED" | "REJECTED", "coordinatorResponse": "optional" }`.
- **Rules**: only a `PENDING` request can be decided, and only before its term's advising deadline (after it the request reads as Expired on the requests pages; `400`). Approval re-checks the extra-hours limit counting the term's other **decided** requests (`400 This request cannot be approved. ...` when it no longer fits; rejecting is always allowed). Approval sets `settlementStatus` to `Awaiting Payment Choice` without activating any hours.
- **Effect**: the student's workflow status is recalculated and the student is notified.
- **Errors**: `400` invalid status, already decided, or the term's advising deadline passed; `404`.

### `PUT /:id/withdraw` (ADVISOR, Req. 96)
The requesting advisor withdraws a `PENDING` request, while the student is still assigned to them.
- **Errors**: `400` approved (use cancel), rejected, already withdrawn or cancelled, paid or deferred, or the term's advising deadline passed (the pending request is Expired); `403` not the requesting advisor, or the student is no longer assigned to them; `404`.

### `PATCH /:id/cancel` (COORDINATOR, ADMINISTRATOR, Req. 96, 98-102)
Withdraws a `PENDING` request (`WITHDRAWN`) or cancels an `APPROVED` one (`CANCELLED`).
- **Auth**: coordinator or administrator (`403` for an advisor or student). After the decision only they act on a request; the advisor withdraws a pending one with `PUT /:id/withdraw`.
- **Body**: `{ "reason": "optional note" }`.
- **Settled requests**: when `settlementStatus` is `Paid` or `Deferred to Next Installment`, the settlement is left intact and every active coordinator receives a `REFUND / REVERSAL_REQUESTED` notification; the coordinator completes the reversal with `POST /:id/refund`. An unsettled cancellation sets `settlementStatus` to `Cancelled`.
- **Errors**: `400` already closed or reversed; `403`; `404`.

### `POST /:id/settlement-choice` (STUDENT, Req. 90-92)
- **Body**: `{ "choice": "INSTALLMENT" | "PAY_NOW" }`.
- **INSTALLMENT**: creates a `DeferredCharge` (`OUTSTANDING`, with an installment reference), sets `settlementStatus` to `Deferred to Next Installment`, activates the hours and notifies the student. **PAY_NOW**: keeps `Awaiting Payment Choice` and tells the student to pay by wallet or gateway.
- **Errors**: `400` invalid choice, not approved, already paid or already deferred; `403` not the owner; `404`.

### `POST /:id/pay` (STUDENT, Req. 91, 93)
- **Body**: `{ "paymentMethod": "WALLET" | "GATEWAY", "testCardNumber"?, "expiry"?, "cvv"?, "cardLast4"?, "cardBrand"? }`. `expiry` (`MM/YY`) and `cvv` are required for `GATEWAY`.
- **WALLET**: needs a balance of at least the total cost (`400` otherwise). The debit, the `debit` transaction, the `Payment`, the `Paid` settlement and the activated hours are written in one MongoDB transaction, so they all commit or none do (`500` with nothing changed if a write fails). The debit only applies while the balance still covers the cost and the settlement only while the request is unpaid, so two payments sent at the same time charge once (the second answers `400`). The student is notified after the commit. Needs a replica set (MongoDB Atlas is one).
- **GATEWAY** (sandbox, nothing is charged): `cancelled: true` is checked first. Then the card details: `expiry` must be `MM/YY` with a month of `01`-`12` and not before the current month, and `cvv` exactly 3 digits; otherwise `400` with a message, nothing charged and the request not marked `Failed`. Then the test cards `4000000000000002` (declined: "Your card was declined. Nothing was charged. Try another card or add the fee to your next installment."), `...0115` (insufficient funds), `...0069` (wrong CVC) and `...0010` (expired) answer `402` and set `settlementStatus` to `Failed` with a `PAYMENT_FAILED` history entry; `cancelled: true` in the body answers `400` with no change; any other card succeeds like the wallet payment, with a transaction reference of the form `PAY-GW-<timestamp>` (no "SANDBOX" in it, since the student sees it; payments made before this change keep `PAY-GW-SANDBOX-<timestamp>`). Card numbers and CVVs are never stored.
- **Errors**: `400` invalid method, not approved, already paid or deferred, insufficient wallet balance; `402` declined card; `403` not the owner; `404`.

### `POST /:id/checkout` and `GET /checkout/:sessionId/confirm` (STUDENT, Req. 91, 93)
Real third-party card gateway integration via Stripe Checkout in test mode (`STRIPE_SECRET_KEY` in `server/.env`).
- **`POST /:id/checkout`**: verifies ownership, `APPROVED` status, and that the request is neither `Paid` nor `Deferred to Next Installment`, then creates a Stripe Checkout Session for `itemizedCost.totalCost` EGP (`success_url`: `/student/transactions?stripe_session={CHECKOUT_SESSION_ID}`, `cancel_url`: `/student/awaiting-payments/:id?step=pay&stripe_cancelled=1`) and returns `{ url, sessionId }`. Calling it again after cancelling retries with a new session (Req. 93). Returns `503` when `STRIPE_SECRET_KEY` is not set.
- **`GET /checkout/:sessionId/confirm`**: retrieves the Stripe session (expanding `payment_intent.latest_charge`); if already recorded by `gatewayMetadata.checkoutSessionId`, returns the existing payment without paying twice; if `payment_status !== 'paid'`, returns `402` with no changes; otherwise creates a `Payment` (`GATEWAY`, `gatewayMetadata.provider: "Stripe (test mode)"`, `checkoutSessionId`, `cardLast4`, `cardBrand`, `sandbox: !session.livemode`), marks the request `Paid` (`isApplied: true`), updates `approvedExtraHours`, clears `blockingStep`, calls `advisingService.refreshWorkflowStatus` and `addPaidCoursesToDraft`, and notifies the student.

### `POST /:id/refund` (COORDINATOR, ADMINISTRATOR, Req. 102)
Reverses a paid or deferred request. A request that is still **approved** is cancelled by the same call (`status: CANCELLED`, `cancelledBy`, `cancelledAt`, and `cancellationReason` from the optional body `{ "reason" }`), inside the same transaction; one already **cancelled** is only reversed.
- **Paid**: credits the total cost back to the wallet (`refund` transaction) and sets `Refunded`. **Deferred**: marks the deferred charge `CANCELLED` and sets `Cancelled`. In both cases the related courses are removed from the student's draft (including its saved copy, which the administrator's read-only view shows) and processed schedule of the request's term (matched by term name or id; other terms are not touched), **the seats of the removed slots are given back** (`CourseSlot.assignedCount` minus one for each removed slot that has a `slotId`, never below zero and once per slot: counted from the draft when it has slots, otherwise from a processed schedule that is `Processed` or has no draft, so a processed copy never frees a seat twice), the activated hours are taken back from `approvedExtraHours`, the reversal is recorded in `refundHistory` and the student is notified.
- **Atomic**: the settlement change, the wallet credit and ledger entry (or the deferred-charge cancellation), the schedule removals, the seat releases, the hours and `refundHistory` commit in one MongoDB transaction. The settlement change only succeeds while the request is still `Paid` or `Deferred to Next Installment`, so of two refunds sent at the same moment one succeeds and the other answers `400`. The notification is sent after the commit.
- **Errors**: `400` not approved or cancelled (pending, rejected, withdrawn), unpaid (`Awaiting Payment Choice` or `Failed`) or already reversed (including a refund that lost a race); `409` a paid request whose student has no wallet (nothing is changed, so it can be retried); `404`.

### `GET /:id/document` and `GET /:id/document/pdf` (any logged-in user, Reqs. 94, 102)
The financial document of a **paid or deferred** request (JSON, or a PDF download). The PDF route also serves a **refunded** request (paid, then returned to the wallet), which has two documents: `?document=refund` (the default) is the refund record (`Refund_Record_<reference>.pdf`: reference, amount refunded, "Refunded to: Wallet", refund date, student, courses), and `?document=receipt` is the receipt of the original payment (`Payment_Receipt_<reference>.pdf`). `document` is accepted only for a refunded request (`400` otherwise, and for any other value). A student can open only their own, an advisor only one of a student assigned to them (`403`); `400` for a request that is not paid, deferred or refunded (a cancelled deferral has no document); `404`.

### `GET /:id/history` (any logged-in user, Req. 95)
The decision and settlement timeline of a request (submitted, approved or rejected, payment choice, paid, failed, deferred, hours activated, withdrawn, cancelled, refunded). A cancelled deferred charge has `currentStatus` `Cancelled` and ends with `DEFERRAL_CANCELLED` ("Deferred Charge Cancelled": when, who, and the reason), after the approval and the deferral, with no activation or refund event. A student can open only their own, an advisor only one of a student assigned to them (`403`); `404`.

---

## Wallet (`/api/wallet`)

### `GET /history/:studentId` (STUDENT, COORDINATOR, ADMINISTRATOR, Req. 89)
The wallet balance and the ledger, newest first. Each entry has `amount`, `type` (`payment`, `debit` or `refund`), `createdAt`, `relatedRequest` and `resultingBalance`. A student can request only their own student ID (`403` otherwise); a missing student or wallet gives `{ balance: 0, transactions: [] }`.
```json
{ "success": true, "data": { "balance": 150, "transactions": [
  { "_id": "...", "amount": 50, "type": "refund", "relatedRequest": "...", "resultingBalance": 200, "createdAt": "..." } ] },
  "message": "Fetched real wallet history" }
```

## Receipts (`/api/payments`)

### `GET /:id/pdf` (any logged-in user, Req. 94)
Downloads the payment receipt as a PDF. `:id` is the payment `_id` or its transaction reference. A student can open only their own (`403`); `404` when unknown.

## Deferred charges (`/api/deferred-charges`)

- `GET /my` (STUDENT, Req. 97): the student's `OUTSTANDING` deferred charges with the request's hours and cost.
- `GET /` (COORDINATOR, ADMINISTRATOR): every deferred charge.
- `GET /:id/pdf` (any logged-in user, Req. 94): the deferral confirmation PDF; `:id` is the charge `_id` or its installment reference. A student can open only their own (`403`); `404`.
Deferred charges are created by `POST /api/extra-hours/:id/settlement-choice` with `INSTALLMENT`.
