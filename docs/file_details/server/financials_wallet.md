# Financials & Wallet Management

Trace for the extra-hours (credit overload) workflow, payments, deferred charges and the student's virtual wallet. HTTP contract, bodies and status codes: [`docs/api/payments.md`](../../api/payments.md).

## Trace: Route -> Middleware -> Controller -> Model

### 1. Routes
#### `extraHoursRoutes.js` (`/api/extra-hours`)
All routes pass `authMiddleware`; `roleMiddleware` is applied as shown.
- `POST /` (ADVISOR) -> `extraHoursController.create`
- `GET /` (STUDENT, ADVISOR, COORDINATOR) -> `getAll` (students see their own, advisors the requests they made, coordinators all, with filters)
- `GET /my` (STUDENT) -> `getMyRequests`; `GET /my/settlements` (STUDENT) -> `getMySettlementHistory`
- `GET /financials` (COORDINATOR, ADMINISTRATOR) -> `getFinancialRecords` (each record with `reference` from its Payment or DeferredCharge)
- `GET /:id` (STUDENT, ADVISOR, COORDINATOR) -> `getById`
- `PUT /:id` (COORDINATOR) -> `update` (decision)
- `PUT /:id/withdraw` (ADVISOR) -> `withdrawRequest`
- `PATCH /:id/cancel` (COORDINATOR, ADMINISTRATOR) -> `cancelRequest`
- `POST /:id/refund` (COORDINATOR, ADMINISTRATOR) -> `refundOrCancel`
- `POST /:id/settlement-choice` (STUDENT) -> `chooseSettlement`
- `POST /:id/pay` (STUDENT) -> `payRequest`
- `POST /:id/checkout`, `GET /checkout/:sessionId/confirm` (STUDENT) -> `createCheckoutSession`, `confirmCheckoutSession`
- `GET /:id/document`, `GET /:id/document/pdf`, `GET /:id/history` (any logged-in user; students are limited to their own) -> `getSettlementDocument`, `downloadSettlementDocumentPDF`, `getRequestHistory`

#### `paymentRoutes.js` (`/api/payments`)
- `GET /:id/pdf` -> `paymentController.downloadReceiptPDF` (a student can download only their own receipt).

#### `deferredChargeRoutes.js` (`/api/deferred-charges`)
- `GET /my` (STUDENT) -> `getMyDeferredCharges`; `GET /` (COORDINATOR, ADMINISTRATOR) -> `getAllDeferredCharges`; `GET /:id/pdf` -> `downloadConfirmationPDF`.

#### `walletRoutes.js` (`/api/wallet`)
- `GET /history/:studentId` (STUDENT, COORDINATOR, ADMINISTRATOR) -> `walletController.getWalletHistory`.

### 2. Controllers
#### `extraHoursController.js`
- Add summer course requests (`isSummer`, Req. 142-144) share the model and the list, history and coordinator decision routes but have no limit check, settlement, payment or refund; their rules are in `summerRequestService.js` ([summer_term.md](summer_term.md)). Summer tuition payments are in `summerPaymentService.js` and reuse `Wallet`, `WalletTransaction`, `Payment` (`summerRegistration`) and Stripe Checkout (`utils/stripe.js`).
- `isPastAdvisingDeadline(termId)` (Req. 16, 17): true when the term's advising deadline has passed; an unknown term or one without a deadline counts as open. Used by `create` and `update`.
- `create(req, res, next)` (Req. 83): requires the caller to be the student's assigned advisor, rejects a term whose advising deadline has passed, rejects probation students, rejects (`400`, naming the course codes) a course the student already holds through another request for the same term (`PENDING`; `APPROVED` with a settlement other than `Refunded` or `Cancelled`; or `CANCELLED` with `Paid` or `Deferred to Next Installment`, awaiting the reversal), rejects the bachelor project (BACH801, `advisingService.BACHELOR_PROJECT_CODE`; it is planned in the schedule builder, Req. 60), enforces the extra-hour limit (3 hours above the semester allowance, or 34 in total for semesters 9-10; the allowance comes from `advisingService.calculateCreditHourAllowance`; with the bachelor project planned for the term, Req. 60, this limit is replaced by `advisingService.assertBachelorLimits` over the draft's and the requested courses), prices each course (EGP 800 new, EGP 1,000 repeated), saves a `PENDING` request (each course with its code and its real `courseName` from the course; requests saved before this fix carry the code as the name, so the client shows the name only when it differs), recalculates the student's workflow status and notifies the coordinators.
- `getAll`, `getMyRequests`, `getMySettlementHistory`, `getFinancialRecords`, `getById` (Req. 84-90, 97, 101): read models; students are always scoped to their own records.
- `update(req, res, next)` (Req. 87): coordinator decision; only a `PENDING` request, and only before its term's advising deadline (`400` after it); approval sets `settlementStatus` to `Awaiting Payment Choice`; notifies the student.
- `withdrawRequest` (Req. 96): the requesting advisor withdraws a `PENDING` request, only before its term's advising deadline (after it the request is Expired; `400`).
- `cancelRequest` (Req. 98-101): `PENDING` becomes `WITHDRAWN`, `APPROVED` becomes `CANCELLED`. A `Paid` or deferred settlement is left in place and a `REFUND / REVERSAL_REQUESTED` notification is sent to every active coordinator; an unsettled one becomes `Cancelled`.
- `chooseSettlement` (Req. 90-92): `INSTALLMENT` creates the `DeferredCharge`, sets `Deferred to Next Installment`, activates the hours and sends `DEFERRED_CHARGE / DEFERRED`; `PAY_NOW` only confirms the choice.
- `addPaidCoursesToDraft(request, student)`: after a payment (wallet or card) or a deferral, calls `advisingService.syncPurchasedCourses` for the request's term and, when courses were added, notifies the student's advisor with `advisorPaidCoursesAdded` (`processed: true` asks them to reopen the processed schedule). Errors are logged and never undo the settlement.
- `payRequest` (Req. 91, 93): wallet payment or sandbox gateway payment. The wallet payment runs in one MongoDB transaction (`session.withTransaction`): a conditional debit (`balance >= cost`), a conditional settlement (request still unpaid), the `WalletTransaction`, the `Payment` and the student's `approvedExtraHours`; a rule failure inside it throws `PaymentRuleError` and answers `400`, any other failure rolls everything back. The gateway payment first checks the card with `validateCardDetails` (expiry `MM/YY`, not past; 3-digit CVV; `400` and not `Failed` when wrong; neither value is stored); a declined test card records `Failed` and answers `402`; success sets `Paid`, activates the hours and sends `PAYMENT / PAID`.
- `createCheckoutSession`, `confirmCheckoutSession` (Req. 91, 93): Stripe Checkout in test mode (`STRIPE_SECRET_KEY`). `createCheckoutSession` creates a hosted Stripe Checkout Session in EGP (`success_url` -> `/student/transactions?stripe_session={CHECKOUT_SESSION_ID}`, `cancel_url` -> `/student/awaiting-payments/:id?step=pay&stripe_cancelled=1`) and returns `{ url, sessionId }`. `confirmCheckoutSession` retrieves the session from Stripe, prevents duplicate recording by `gatewayMetadata.checkoutSessionId`, requires `payment_status === 'paid'` (`402` otherwise), records the `Payment` with only `cardLast4` and `cardBrand`, marks the request `Paid`, updates the student's `approvedExtraHours` and `blockingStep`, refreshes workflow status, adds paid courses to the draft, and notifies the student.
- `refundOrCancel` (Req. 102): for an `APPROVED` or `CANCELLED` request that is paid or deferred; an approved one is cancelled in the same conditional update (`status`, `cancelledBy`, `cancelledAt`, `cancellationReason` from `req.body.reason`); credits the wallet (`Paid`) or cancels the deferred charge, removes the courses from the draft (`courses`, `slots` and `savedCopy`) and processed schedule of the request's term (term name or id; other terms are untouched), gives back the seats of the removed slots (`CourseSlot.assignedCount`, in the same transaction; from the draft when it has slots, else from a processed schedule that is `Processed` or has no draft; each slot once, never below zero; *Cancel Request* on its own frees nothing, since an unpaid request added no course and a settled one is freed at the reversal), takes the activated hours back from `student.approvedExtraHours`, appends `refundHistory`, notifies the student. A paid refund first checks that the student has a wallet (`409` and no change otherwise). The reversal runs in one MongoDB transaction like `payRequest`: a conditional update moves the settlement out of `Paid` / `Deferred to Next Installment` and pushes `refundHistory` (a second, concurrent refund gets `400`), the wallet is credited with `$inc`, and every other write joins the same session. The workflow refresh and the notification run after the commit.
- `getSettlementDocument`, `downloadSettlementDocumentPDF`, `getRequestHistory` (Req. 94, 95): financial document and decision timeline (`buildDecisionTimeline`; a `DEFERRED_CANCEL` reversal is `Cancelled` with a `DEFERRAL_CANCELLED` event naming who cancelled it and why, never `Refunded`; `getMySettlementHistory` follows the same rule). The receipt PDF names the payment method as "Wallet" or "•••• 4242" (the last four digits only, no brand or gateway name); it is the only place the digits appear. The pages and the "Payment received" notification say "Card" / "your card". The PDF route also serves a refunded request: `?document=refund` (default) streams the refund record through `createRefundRecordPDF`, `?document=receipt` the original payment receipt.

#### `paymentController.js`
`downloadReceiptPDF` builds the receipt data and streams it through `utils/receiptPdf.js` (university logo at the top right via `utils/pdfLogo.js`; and the black, red and gold stripe across the top of the page via `drawStripe`). The payment receipt, the deferred-payment confirmation and the refund record share one formal layout (`drawTitleBlock`, `drawFieldColumns`, `drawLinesWithTotal`, `drawNote`): the stripe and logo, "German University in Cairo" as the first title and the document title large under it ("Payment Receipt", "Deferred Payment Confirmation" or "Refund Record", then "Extra credit hours fee"), a hairline, then labelled fields in two columns (small grey capitals over the value). Left: Student name, Student ID and Major (the full name: CS is Computer Science, DMET is Digital Media Engineering and Technology). On the receipt, Term sits fourth on the left, and the right holds Transaction reference, Payment date and Payment method ("Wallet" or "•••• 4242"); on the confirmation: Installment reference, Confirmation date and Term; on the refund record, Term sits fourth on the left too, and the right holds Reference, Refund date and Refunded to (dates written out in full). Then the course lines, closed by a total row (Amount paid, Amount due or Amount refunded: the label under the No. column, the amount under Total, an ink rule beneath; no card or bar), and a plain note under the table, with no box. The receipt's note is "Paid in full." in bold, then a thank-you sentence. The confirmation's note is "Payment is due with the <installment>." in bold, then one sentence that the amount is added to that installment and the document is not a paid receipt (said once). The installment is named from the term by `installmentName` (Winter Y is due with the Spring Y+1 installment, Spring Y and Summer Y with the Winter Y installment; the same rule as the client's `walletData.js`). The refund record's note is "Refunded to your wallet." in bold, then one sentence that the fee was returned and is in the wallet balance; it never mentions a receipt. The older receipt layout (dark Total bar, Note block, thank-you line) is gone from all three.

#### `deferredChargeController.js`
`getMyDeferredCharges` (outstanding charges of the student), `getAllDeferredCharges` (staff list), `downloadConfirmationPDF` (confirmation PDF via `utils/receiptPdf.js`).

#### `walletController.js`
`getWalletHistory(req, res, next)`: a student may only read their own wallet; finds the `Student` by student ID, the `Wallet` by the student's user id and the `WalletTransaction` records newest first. Returns `{ balance, transactions }`, or an empty wallet when the student or wallet does not exist.

### 3. Services
The financial rules live in the controllers; `advisingService.calculateCreditHourAllowance` supplies the allowance, `advisingService.refreshWorkflowStatus` recalculates the student's workflow status after every change, and `notificationService` / `notificationTemplates` send the notifications.

### 4. Models
- **`ExtraHoursRequest.js`**: the request, itemized cost, `status`, `settlementOption`, `settlementStatus`, `bachelorCourses` (Req. 60: raised automatically for the courses taken with the bachelor project, see `advisingService.syncBachelorExtraHours`), `isApplied`, `refundHistory`, `decisionHistory`.
- **`Payment.js`**: a completed payment (method, reference, amount, gateway metadata without card numbers).
- **`Wallet.js`**, **`WalletTransaction.js`**: balance and ledger (`payment`, `debit`, `refund`).
- **`DeferredCharge.js`**: a charge added to the next installment (`OUTSTANDING` or `CANCELLED`, with an installment reference).

## Functionality Summary
1. An advisor requests extra hours for an assigned student; the coordinator approves or rejects once.
2. The student chooses to pay now (wallet or card) or defer to the next installment; paying or deferring activates the hours.
3. A settled request is cancelled and reversed by the coordinator or administrator (one step, or a cancelled one reversed later): money back to the wallet (or the deferred charge cancelled), courses and hours revoked.
4. Every change is recorded in `decisionHistory` and, for money, in the wallet ledger.
