# Financials & Wallet Management

Trace for the extra-hours (credit overload) workflow, payments, deferred charges and the student's virtual wallet. HTTP contract, bodies and status codes: [`docs/api/payments.md`](../../api/payments.md).

## Trace: Route -> Middleware -> Controller -> Model

### 1. Routes
#### `extraHoursRoutes.js` (`/api/extra-hours`)
All routes pass `authMiddleware`; `roleMiddleware` is applied as shown.
- `POST /` (ADVISOR) -> `extraHoursController.create`
- `GET /` (STUDENT, ADVISOR, COORDINATOR) -> `getAll` (students see their own, advisors the requests they made, coordinators all, with filters)
- `GET /my` (STUDENT) -> `getMyRequests`; `GET /my/settlements` (STUDENT) -> `getMySettlementHistory`
- `GET /financials` (COORDINATOR, ADMINISTRATOR) -> `getFinancialRecords`
- `GET /:id` (STUDENT, ADVISOR, COORDINATOR) -> `getById`
- `PUT /:id` (COORDINATOR) -> `update` (decision)
- `PUT /:id/withdraw` (ADVISOR) -> `withdrawRequest`
- `PATCH /:id/cancel` (ADVISOR, STUDENT, COORDINATOR) -> `cancelRequest`
- `POST /:id/refund` (COORDINATOR, ADMINISTRATOR) -> `refundOrCancel`
- `POST /:id/settlement-choice` (STUDENT) -> `chooseSettlement`
- `POST /:id/pay` (STUDENT) -> `payRequest`
- `GET /:id/document`, `GET /:id/document/pdf`, `GET /:id/history` (any logged-in user; students are limited to their own) -> `getSettlementDocument`, `downloadSettlementDocumentPDF`, `getRequestHistory`

#### `paymentRoutes.js` (`/api/payments`)
- `GET /:id/pdf` -> `paymentController.downloadReceiptPDF` (a student can download only their own receipt).

#### `deferredChargeRoutes.js` (`/api/deferred-charges`)
- `GET /my` (STUDENT) -> `getMyDeferredCharges`; `GET /` (COORDINATOR, ADMINISTRATOR) -> `getAllDeferredCharges`; `GET /:id/pdf` -> `downloadConfirmationPDF`.

#### `walletRoutes.js` (`/api/wallet`)
- `GET /history/:studentId` (STUDENT, COORDINATOR, ADMINISTRATOR) -> `walletController.getWalletHistory`.

### 2. Controllers
#### `extraHoursController.js`
- `create(req, res, next)` (Req. 83): requires the caller to be the student's assigned advisor, rejects probation students, enforces the extra-hour limit (3 hours above the semester allowance, or 34 in total for semesters 9-10; the allowance comes from `advisingService.calculateCreditHourAllowance`; with the bachelor project planned for the term, Req. 60, this limit is replaced by `advisingService.assertBachelorLimits` over the draft's and the requested courses), prices each course (EGP 800 new, EGP 1,000 repeated), saves a `PENDING` request, recalculates the student's workflow status and notifies the coordinators.
- `getAll`, `getMyRequests`, `getMySettlementHistory`, `getFinancialRecords`, `getById` (Req. 84-90, 97, 101): read models; students are always scoped to their own records.
- `update(req, res, next)` (Req. 87): coordinator decision; only a `PENDING` request; approval sets `settlementStatus` to `Awaiting Payment Choice`; notifies the student.
- `withdrawRequest` (Req. 96): the requesting advisor withdraws a `PENDING` request.
- `cancelRequest` (Req. 98-101): `PENDING` becomes `WITHDRAWN`, `APPROVED` becomes `CANCELLED`. A `Paid` or deferred settlement is left in place and a `REFUND / REVERSAL_REQUESTED` notification is sent to every active coordinator; an unsettled one becomes `Cancelled`.
- `chooseSettlement` (Req. 90-92): `INSTALLMENT` creates the `DeferredCharge`, sets `Deferred to Next Installment`, activates the hours and sends `DEFERRED_CHARGE / DEFERRED`; `PAY_NOW` only confirms the choice.
- `payRequest` (Req. 91, 93): wallet payment or sandbox gateway payment. The wallet payment runs in one MongoDB transaction (`session.withTransaction`): a conditional debit (`balance >= cost`), a conditional settlement (request still unpaid), the `WalletTransaction`, the `Payment` and the student's `approvedExtraHours`; a rule failure inside it throws `PaymentRuleError` and answers `400`, any other failure rolls everything back. The gateway payment first checks the card with `validateCardDetails` (expiry `MM/YY`, not past; 3-digit CVV; `400` and not `Failed` when wrong; neither value is stored); a declined test card records `Failed` and answers `402`; success sets `Paid`, activates the hours and sends `PAYMENT / PAID`.
- `refundOrCancel` (Req. 102): only for a `CANCELLED` request; credits the wallet (`Paid`) or cancels the deferred charge, removes the courses from draft and processed schedules, takes the activated hours back from `student.approvedExtraHours`, appends `refundHistory`, notifies the student.
- `getSettlementDocument`, `downloadSettlementDocumentPDF`, `getRequestHistory` (Req. 94, 95): financial document and decision timeline (`buildDecisionTimeline`). A receipt names the payment method as "Wallet" or "Card ending 4242" (the last four digits only, no brand or gateway name). The PDF route also serves a refunded request: `?document=refund` (default) streams the refund record through `createRefundRecordPDF`, `?document=receipt` the original payment receipt.

#### `paymentController.js`
`downloadReceiptPDF` builds the receipt data and streams it through `utils/receiptPdf.js` (university logo at the top right via `utils/pdfLogo.js`; and the black, red and gold stripe across the top of the page via `drawStripe`). The receipt and the deferred-payment confirmation share the layout of the on-screen receipt (`PaymentReceipt.jsx`): title and issuer with the logo, the student on the left with the reference on the line of the name and the date on the line of the ID and major, a table of course lines (No., Description, Hours, Rate, Total), a note on the left, and the settlement, term and a dark Total bar on the right, then a thank-you line. The deferred confirmation still says once that it is not a paid receipt.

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
3. A cancelled settled request is reversed by the coordinator: money back to the wallet (or the deferred charge cancelled), courses and hours revoked.
4. Every change is recorded in `decisionHistory` and, for money, in the wallet ledger.
