# Financials & Extra Hours Frontend

The student wallet and extra hours hub, the payment and receipt flow, the advisor and coordinator extra hours requests, and the financial records views. Flows are traced Page → Component → Service → API endpoint. Request and response bodies are in `docs/api/payments.md`.

## 1. Student: wallet and extra hours hub

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/student/wallet`, `/student/finances` (wallet mode), `/student/extra-hours` (extra hours mode) | One page, `StudentFinancialHub`, with a `mode` prop. |
| Page | `pages/student/StudentFinancialHub.jsx` | Loads the student's requests, wallet history and settlements together. Wallet mode lists transactions; extra hours mode lists requests with a status filter (All, Action Required, Settled) and opens one request with its details, decision history and settlement document download. |
| Components | `components/extraHours/Payment.jsx` | Pay or defer an approved request: course breakdown, then three options (wallet, card in sandbox, add to next installment). A card needs name, number, expiry and CVV; numbers are never stored. Expiry is typed as `MM/YY` (the slash is added automatically) and must not be in the past; the CVV takes 3 digits only. A wrong value shows a short red message under the field once the student leaves it, and **Pay now** stays disabled until both are valid. The same rules are checked on the server. |
| | `components/extraHours/PaymentReceipt.jsx` | Receipt after payment, or a confirmation for a deferred charge; PDF download. |
| | `components/extraHours/ExtraHoursDecisionHistory.jsx` | Timeline of a request's statuses and decisions (Req 95). |
| Services | `services/extraHoursService.js` | `getMyRequests()` → `GET /extra-hours/my`; `getMySettlements()` → `GET /extra-hours/my/settlements`; `downloadSettlementDocumentPDF(id, fallbackName)` → `GET /extra-hours/:id/document`; wallet history through `api.get('/wallet/history/:studentId')` |

`pages/student/RequestsPage.jsx` (`/student/requests`) lists the student's slot-change and extra hours requests and opens the same `Payment` and `PaymentReceipt` components.

## 2. Payment and settlement calls

`services/extraHoursService.js`:
- `submitRequest(data)` → `POST /extra-hours`
- `getMyRequests()` → `GET /extra-hours/my`
- `getRequestById(id)` → `GET /extra-hours/:id`
- `getRequestHistory(id)` → `GET /extra-hours/:id/history`
- `getMySettlements()` → `GET /extra-hours/my/settlements`
- `getSettlementDocument(id)` → `GET /extra-hours/:id/document`; `downloadSettlementDocumentPDF(id, fallbackName)` downloads it as a PDF
- `chooseSettlement(id, choice)` → `POST /extra-hours/:id/settlement-choice`
- `payRequest(id, paymentData)` → `POST /extra-hours/:id/pay`
- `cancelRequest(id, reason)` → `PATCH /extra-hours/:id/cancel` (advisor or student cancellation; a settled request becomes pending coordinator reversal)
- `withdrawRequest(id, reason)` → `PUT /extra-hours/:id/withdraw` (advisor withdrawal before coordinator approval, Req 96)
- `getFinancialRecords()` → `GET /extra-hours/financials`
- `refundOrCancelRecord(id)` → `POST /extra-hours/:id/refund` (coordinator reversal)

## 3. Advisor and coordinator: extra hours requests

| Route | Page | Components | Services |
| :--- | :--- | :--- | :--- |
| `/advisor/requests/extra-hours` | `pages/advisor/ExtraHoursRequestsPage.jsx` | Shared `Table`, `FilterDrawer`, `ExtraHoursDecisionHistory`; a creation workspace with two course lists (drag a course from the failed / unattended catalog into the requested list) | `advisorService`, `extraHoursService` |
| `/coordinator/requests/extra-hours` | `pages/coordinator/CoordinatorExtraHoursPage.jsx` | `components/common/ExtraHours/ExtraHoursRequestsPage.jsx` (Reqs 84-87): the shared filter bar and Filters drawer (advisor, decision status, settlement option and status, with bubbles and Clear All) over the shared `Table` (student, student ID, advisor, courses, itemized cost, decision, settlement). Statuses are coloured text: the decision is Pending olive, Accepted green, Rejected, Withdrawn and Expired red; the settlement status is the same value and colours as Extra Hours Financials (`financialStatus`). The details (`?request=<id>`, top bar "Extra Hours Request Details") are an account card with three tabs like the Financials record: **Request details** (student ID, requesting advisor, requested hours, settlement status as coloured text with no dot, submitted at; a decided request adds a line and the response note), **Requested courses** (the itemized cost in the shared table, with a total row) and **Eligibility checks** (the checks two per row), all in one card. The history icon at the right edge of the *Requested courses* table (the same icon and place as the Itemized cost tab of a Financials record) opens the request's history page (`?request=<id>&view=history`, top bar "Extra Hours Request History · <student>"): the same list as a Financials record's history (`FinancialRecordHistory`, newest first), and Back returns to the request. While pending, the card ends, under a rule, with the response note, **Reject** (white with a black stroke) and **Approve** (olive), each asking for confirmation in the shared dialog. A decision shows a success message; an error shows above the note | `coordinatorService`, `extraHoursService` |

## 4. Financial records (coordinator and administrator)

| Route | Page | Component | Service |
| :--- | :--- | :--- | :--- |
| `/coordinator/extra-hours-financials`, `/admin/extra-hours-financials` | `pages/coordinator/ExtraHoursFinancialsPage.jsx`, `pages/administrator/ExtraHoursFinancialsPage.jsx` | `components/common/ExtraHours/ExtraHoursFinancialsView.jsx`: search, filters through `FilterDrawer`, Export CSV (`utils/extraHoursFinancialCsv.js`), record details with `ExtraHoursDecisionHistory`, and the refund or cancel dialogs | `extraHoursService.getFinancialRecords()`, `refundOrCancelRecord(id)` |

**Financial record status (Req. 98, 100, 127).** `GET /extra-hours/financials` returns every extra-hours request, and `financialStatus(record)` (`utils/extraHoursFormat.js`) turns each one into one of the six statuses: the stored `settlementStatus` when there is one (Paid, Deferred to Next Installment, Failed, Cancelled, Refunded, Awaiting Payment Choice); otherwise Awaiting Payment Choice for a pending or approved request and Cancelled for a withdrawn, cancelled or rejected one (nothing was paid or deferred). The list, the details header, the Status filter and the CSV export all use it, so a record never shows an empty status; the CSV keeps the exact wording ("Deferred to Next Installment").

`pages/coordinator/FinancialRecordsPage.jsx` (`/coordinator/financials`) is a placeholder heading page.

## Notifications
Cancelling a `PAID` or `DEFERRED` extra-hours request sends every active coordinator a `REFUND / REVERSAL_REQUESTED` notification. Clicking it in `NotificationsView` opens `/coordinator/extra-hours-financials`, where the existing reversal action completes the refund or deferred-charge cancellation.

## Functionality
1.  **Wallet and ledger**: the hub shows the wallet history of the student with timestamps and amounts.
2.  **Payment workflow**: request extra hours, then the coordinator decision, then the student pays or defers, then a receipt or confirmation is shown and can be downloaded as a PDF.
3.  **Oversight**: coordinators and administrators search, filter and export the financial records and can reverse a settled charge.
