# Manual Testing & Verification Guide: Requirements 94, 95, 96 & 97

> **Target Audience:** Developers, QA testers, and evaluators testing the University Advising & Scheduling System.  
> **Scope:** Requirements 94, 95, 96, and 97 (Extra-Hours Settlements, Lifecycle Decision History, Advisor Withdrawal, and Official PDF Bursar Documents).

---

## 📌 Quick Reference & Test Accounts

Start the backend and frontend servers before testing:
```powershell
# From the university-advising-system directory:
npm run dev
# Or in separate terminal windows:
npm run server   # Express backend on http://localhost:5000
npm run client   # React frontend on http://localhost:5173
```

### Pre-Configured Test Credentials

| Role | Name | Email | Password | Primary Testing Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Student** | Ahmed Mohamed Ali | `ahmed.ali@student.guc.edu.eg` | `Password123!` | • Req 94 (Download Official PDFs)<br>• Req 95 (Student 4-Box History Timeline)<br>• Req 97 (Settlement Records & Vouchers) |
| **Advisor** | Mina Abdelmassih | `mina.abdelmassih@guc.edu.eg` | `Advisor@123` | • Req 96 (Withdraw Pending Petition)<br>• Req 95 (Advisor 4-Box History Timeline) |
| **Coordinator** | Minerva McGonagall | `minerva.mcgonagall@guc.edu.eg` | `cordin123` | • Coordinator evaluation, approvals & financials overview |

---

## 1. Summary of Recent Codebase Updates

Before testing, note the recent updates applied to the codebase:
1. **`StudentLayout.jsx`**: Back button now utilizes `navigate(-1)` to preserve browser navigation history, falling back gracefully to `/student/dashboard`.
2. **`walletRoutes.js` & `walletController.js`**: Enforced strict Role-Based Access Control (RBAC) on `/api/wallet/history/:studentId` (students can only access their own wallet; Coordinators and Admins can query any student's wallet).
3. **`extraHoursFormat.js`**: Reusable formatting helpers for card stripe styling, `requestRef` (`REQ-000312`), dates, and course itemization lines.
4. **`StudentFinancialHub.jsx`**:
   - Replaced duplicate stacked headers with a single top header: `Wallet & Receipts` on left, `Wallet Balance` on right.
   - Removed pill badges from `Settlement Option` and `Settlement Status`. Both render as clean, normal text (`13px`) with subtle color-coding.
   - Fixed table clipping with `overflowX: 'auto'` and `minWidth: 880px` so `Deferred to Next Installment` and the `Document` action button are never cut off.
5. **`receiptPDF.js`**: Completely eliminated text collision by placing `SETTLEMENT METHOD & AUTHORIZATION` + `Status` on row 1 and `Payment Method: ...` on its own full-width line below.
6. **`ExtraHoursDecisionHistory.jsx`**: Strict 4-box chronological sequence with only one bold `Approved` word in Box 2 and payment method/ref without repeated price in Box 3.

---

## 2. Requirement-by-Requirement Testing Instructions

---

### 📄 Requirement 94: Official PDF Download (Receipts & Deferral Vouchers)

**Goal:** Verify that paid receipts and deferred installment confirmations download as real binary PDF documents with proper layout and zero overlapping text.

#### A. Website Steps
1. Open your browser and navigate to `http://localhost:5173/login`.
2. Log in as **Student**:
   - **Email:** `ahmed.ali@student.guc.edu.eg`
   - **Password:** `Password123!`
3. In the left navigation sidebar, click **Financials** $\rightarrow$ **Wallet & Receipts** (`/student/wallet`).
4. Scroll down to the **Settlement Records & Vouchers** table.
5. **Test Paid Receipt PDF:**
   - Locate any row with Status **`Paid`** (e.g., Reference `PAY-WALLET-...` or `PAY-GW-...`).
   - Click the **View Receipt** button in the rightmost `Document` column.
   - In the modal dialog, review the on-screen receipt summary, then click **Download PDF**.
   - **Verify:**
     - A binary PDF file downloads to your computer named `Payment_Receipt_PAY-...pdf`.
     - Open the PDF:
       - Top header: `GERMAN UNIVERSITY IN CAIRO` · `OFFICE OF ACADEMIC ADVISING & STUDENT ACCOUNTS`.
       - Document Title Banner: **Dark Green** bar with `OFFICIAL PAYMENT RECEIPT`.
       - Settlement Box: `SETTLEMENT METHOD & AUTHORIZATION` and `Status: PAID & SETTLED (Hours Active)` appear on the top line; `Payment Method: ...` appears on its own line below with **zero text collision**.
       - Course table: Itemizes courses, credit hours, hourly rate (`EGP 800` standard / `EGP 1,000` repeated), and subtotal.
       - Stamp Box: `OFFICIAL UNIVERSITY PAYMENT CONFIRMED`.
6. **Test Deferred Payment Confirmation PDF:**
   - Close the receipt modal and find a row with Status **`Deferred to Next Installment`** (Reference `DEF-INST-...`).
   - Click the **View Voucher** button.
   - In the modal dialog, click **Download PDF**.
   - **Verify:**
     - A binary PDF file downloads named `Deferred_Confirmation_DEF-INST-...pdf`.
     - Open the PDF:
       - Document Title Banner: **Dark Charcoal / Slate** bar with `DEFERRED-PAYMENT CONFIRMATION`.
       - Prominent Alert Box: Red border and light red background stating:  
         `NOTICE: THIS IS A DEFERRED-PAYMENT CONFIRMATION — NOT A PAID RECEIPT`.
       - Details: Displays `Installment Ref`, `Related Installment: Next University Installment`, `Hours Status: ACTIVATED`, and itemized deferred charges.

#### B. Database Verification
Connect to your MongoDB database (`university_advising`) via MongoDB Compass or `mongosh`:

1. **Verify Paid Record in `payments` collection:**
   ```javascript
   db.payments.findOne({ transactionReference: /^PAY-/ })
   ```
   *Expected Fields:*
   - `status`: `"COMPLETED"`
   - `paymentMethod`: `"WALLET"` or `"GATEWAY"`
   - `amount`: `> 0`
   - `paidAt`: Timestamp object

2. **Verify Deferred Record in `deferredcharges` collection:**
   ```javascript
   db.deferredcharges.findOne({ installmentReference: /^DEF-INST-/ })
   ```
   *Expected Fields:*
   - `status`: `"OUTSTANDING"`
   - `installmentReference`: String starting with `DEF-INST-`
   - `amount`: `> 0`
   - `confirmedAt`: Timestamp object

---

### ⏱ Requirement 95: View Status & Decision History (4-Box Timeline)

**Goal:** Verify that the extra-hours request displays the strict 4-box chronological lifecycle timeline across all user roles.

#### A. Website Steps
1. Log in as **Student** (`ahmed.ali@student.guc.edu.eg`) or **Advisor** (`mina.abdelmassih@guc.edu.eg`).
2. Navigate to **Extra-Hour Requests** (`/student/extra-hours` or `/advisor/extra-hours`).
3. Find any settled overload card (e.g., `Winter 2026 Overload` with total cost `EGP 3,000` or `EGP 3,200`).
4. Click the secondary action button: **History ›** (or click to toggle open).
5. **Verify the 4-box timeline sequence in order:**
   - **Box 1 (Petition Submission):**
     - Header: `Overload Petition Submitted`
     - Timestamp: Earliest date/time
     - Actor: `Mina Abdelmassih` (or advisor name)
     - Note: `Advisor petitioned for extra credit hours across 1 course(s).`
   - **Box 2 (Coordinator Review & Decision):**
     - Header: `Coordinator Decision`
     - Timestamp: Middle date/time
     - Actor: `Minerva McGonagall`
     - Note: **`Approved`** `overload for winter semester.` *(Verify there is only ONE bold "Approved" word, positioned inline next to the text)*.
   - **Box 3 (Student Settlement Method):**
     - Header: `Overload Fee Paid & Settled` (or `Fee Deferred to Next Installment`)
     - Timestamp: Settlement date/time
     - Actor: `Ahmed Mohamed Ali` (Student)
     - Note: Only the payment method and reference code (e.g. `Payment completed via Payment Gateway (Card). Reference: PAY-GW-SANDBOX-...` or `Settlement deferred to upcoming university installment. Deferral Reference: DEF-INST-...`). **No tuition price amount is repeated here.**
   - **Box 4 (Extra Hours Activation):**
     - Header: `Hours Activated on Schedule`
     - Timestamp: Activation date/time (+1 second after settlement)
     - Actor: `Academic System`
     - Note: `The extra credit hours are active on student schedule.`

#### B. Database Verification
Inspect the petition in the `extrahoursrequests` collection:
```javascript
db.extrahoursrequests.findOne(
  { settlementStatus: { $in: ["PAID", "DEFERRED"] } },
  { decisionHistory: 1, status: 1, settlementStatus: 1 }
)
```
*Expected Invariant:*
- `decisionHistory` array contains sequential entries with actions:
  1. `SUBMITTED`
  2. `COORDINATOR_APPROVED`
  3. `PAID_WALLET` / `PAID_GATEWAY` / `DEFERRED_TO_INSTALLMENT`
  4. `HOURS_ACTIVATED`

---

### 🚫 Requirement 96: Advisor Withdraw Extra-Hours Petition

**Goal:** Verify that an advisor can withdraw a pending extra-hours request before coordinator approval, recording a reason note and resetting the student's blocking step.

#### A. Website Steps
1. Log in as **Advisor**:
   - **Email:** `mina.abdelmassih@guc.edu.eg`
   - **Password:** `Advisor@123`
2. Navigate to **Extra-Hours Petitions** (`http://localhost:5173/advisor/extra-hours`).
3. Check the list of petitions:
   - If a petition with status **`Under Review` / `Pending`** exists, use it.
   - If not, click **Create Petition** in the top right:
     - Select Advising Student (e.g., `Sara Hassan Ibrahim`).
     - Select Academic Term (e.g., `Winter 2026`).
     - Add course (e.g., `CSEN 102`, 4 credits).
     - Submit the petition.
4. On the pending petition card:
   - Notice the button: **Withdraw Petition**.
   - *(Note: On approved, paid, or rejected petitions, this button is hidden).*
5. Click **Withdraw Petition**.
6. A confirmation modal appears asking: *"Please provide a reason for withdrawing this extra-hours request."*
7. Type a reason: `Student decided to postpone overload to Spring term.`
8. Click **Confirm Withdrawal**.
9. **Verify:**
   - The card status badge updates immediately to **`Withdrawn`**.
   - The **Withdraw Petition** button disappears.
   - Click **History ›** on the card:
     - A new timeline milestone appears: `Petition Withdrawn by Advisor`.
     - The note displays your entered reason: *"Student decided to postpone overload to Spring term."*

#### B. Database Verification
1. **Check `extrahoursrequests` collection:**
   ```javascript
   db.extrahoursrequests.findOne({ status: "WITHDRAWN" })
   ```
   *Expected Fields:*
   - `status`: `"WITHDRAWN"`
   - Last entry in `decisionHistory`:
     - `action`: `"WITHDRAWN"`
     - `actor.role`: `"ADVISOR"`
     - `note`: Contains your entered reason text.
2. **Check `students` collection:**
   ```javascript
   db.students.findOne({ user: ObjectId("<student_user_id>") })
   ```
   *Expected Fields:*
   - `blockingStep`: Resets to `"None"`.
   - `workflowStatus`: Reverts to `"Draft"`.

---

### 📊 Requirement 97: Advising Student Settlement Records & Voucher Ledger

**Goal:** Verify that advising students can view their complete historical ledger of settled payments and deferred charges with clean formatting, working filters, and zero text clipping.

#### A. Website Steps
1. Log in as **Student**:
   - **Email:** `ahmed.ali@student.guc.edu.eg`
   - **Password:** `Password123!`
2. Navigate to **Financials** $\rightarrow$ **Wallet & Receipts** (`http://localhost:5173/student/wallet`).
3. **Verify Header Cleanliness:**
   - There is only **ONE single top page header**:
     - Left side: `Wallet & Receipts` (No duplicate "Wallet Transaction History" block).
     - Right side: `Wallet Balance: EGP 2,500`.
4. **Scroll down to the "Settlement Records & Vouchers" section:**
   - Look at the table columns: `DATE`, `TERM`, `REFERENCE`, `OVERLOAD`, `AMOUNT`, `SETTLEMENT OPTION`, `SETTLEMENT STATUS`, `DOCUMENT`.
5. **Verify Anti-Slop Table Formatting:**
   - **Settlement Option Column:** Displays plain text in `13px` (e.g. `Student Digital Wallet`, `Payment Gateway (Card)`, `Next University Installment`). **No bubble pill borders or backgrounds.**
   - **Settlement Status Column:** Displays plain text in `13px` with clean subtle colors:
     - `Paid`: Dark Green (`#166534`).
     - `Deferred to Next Installment`: Dark Slate (`#334155`).
     - `Refunded`: Indigo (`#4338CA`).
     - **No bubble pill borders or backgrounds.**
   - **Zero Text Clipping:** The string `Deferred to Next Installment` is completely readable and not cut off.
   - **Document Column:** Rightmost column has the **View Receipt** or **View Voucher** button cleanly aligned.
6. **Test Filter Tabs:**
   - Click **Paid**: Only rows with status `Paid` are displayed.
   - Click **Deferred**: Only rows with status `Deferred to Next Installment` are displayed.
   - Click **All**: All historical settlement records are displayed.
7. Click **View Receipt** or **View Voucher** on any row to confirm the detail modal opens directly.

#### B. Database Verification
Run a query to ensure the table reflects all settled records in the database:
```javascript
db.extrahoursrequests.find(
  {
    student: ObjectId("<student_id>"),
    settlementStatus: { $in: ["PAID", "DEFERRED"] }
  },
  {
    settlementOption: 1,
    settlementStatus: 1,
    requestedCreditHours: 1,
    "itemizedCost.totalCost": 1
  }
)
```
*Verify:* The count and amounts of records returned match the rows rendered in the student's settlement table.

---

## 3. Automated Invariant Test Suite (Runs in ~1 Second)

You can run the comprehensive unit and invariant test suite from your terminal at any time:

```powershell
node tests/req96_req97_unit_test.js
```

### Expected Output:
```text
========================================================================
Running Requirements 96 & 97 Logic, Invariants & Generation Tests
========================================================================

Test 1: [Req 97] Validating 4-box decision timeline for PAID request...
✓ Test 1 Passed: 4-box paid timeline matches exact specification.

Test 2: [Req 97] Validating 4-box decision timeline for DEFERRED request...
✓ Test 2 Passed: 4-box deferred timeline matches exact specification.

Test 3: [Req 97] Validating timeline for Awaiting Payment Choice...
✓ Test 3 Passed: Hours activation does not appear prior to settlement choice.

Test 4: [Req 96] Validating timeline for WITHDRAWN petition...
✓ Test 4 Passed: Advisor withdrawal recorded in decision history.

Test 5: [Req 94/97] Generating Official Payment Receipt and Deferral Voucher PDFs...
✓ Receipt PDF generated successfully (2390 bytes).
✓ Deferral Confirmation voucher generated successfully (2452 bytes).

========================================================================
ALL REQUIREMENTS 96 & 97 TEST ASSERTIONS PASSED! ✓
========================================================================
```

---

## 4. Frontend Production Build Check

Verify that Vite compiles with zero errors or syntax warnings:

```powershell
cd university-advising-system/client
npm run build
```
*Expected: `✓ built in ~2.5s` with exit code 0.*
