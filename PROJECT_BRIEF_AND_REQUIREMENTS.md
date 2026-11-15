# Project Brief, Architecture & Requirements Handover Guide

> **Target Audience:** Any new AI assistant or software engineer entering this project in a new conversation.  
> **Mission:** Read this document to start working immediately with 100% domain accuracy, zero context loss, and complete awareness of all completed vs ongoing requirements, business invariants, and codebase conventions.

---

## 📌 Table of Contents
1. [Project Overview & Context](#1-project-overview--context)
2. [Tech Stack & Architecture Map](#2-tech-stack--architecture-map)
3. [Jana's Assigned Requirements & Implementation Status](#3-janas-assigned-requirements--implementation-status)
4. [Core Business Logic & Workflow State Machines](#4-core-business-logic--workflow-state-machines)
5. [Strict UI/UX & Anti-Slop Design Guidelines](#5-strict-uiux--anti-slop-design-guidelines)
6. [Database, Seeding & Environment Setup](#6-database-seeding--environment-setup)
7. [Automated Tests & Verification Commands](#7-automated-tests--verification-commands)
8. [Immediate Instructions for the New AI](#8-immediate-instructions-for-the-new-ai)

---

## 1. Project Overview & Context

This repository houses the **University Academic Advising & Scheduling System** developed for the **Advanced Computer Lab (ACL 2026)** at the **German University in Cairo (GUC)**.

### The Core Problem It Solves
University scheduling bifurcates into two distinct student tracks:
1. **Advising Students (Underperforming, Probation, or Irregular Progress):**
   - Cannot be given cookie-cutter group schedules.
   - Their schedules are tailored **individually per student** by an assigned Academic Advisor.
   - Must schedule **failed and dropped mandatory courses** before any elective or regular semester courses.
   - Advisors can petition the Academic Coordinator for **extra credit hours** (overload) or **mandatory course removal/waiver**.
   - Overload credit hours require financial settlement (Pay Now via Student Digital Wallet / Gateway Card or Defer to Next University Installment).
2. **Normal Students (Regular Progress):**
   - Assigned to standard group schedule templates (e.g., Major CS, Semester 7, Group 1/Group 2) created by the Coordinator.
   - When assigned, students see their final processed timetable.
   - Students can open **Schedule Swap Requests** with eligible peers who share the exact same course curriculum.
   - All swap requests automatically expire when the hard **Normal Swap Deadline** passes.

---

## 2. Tech Stack & Architecture Map

### Technology Stack
- **Backend:** Node.js (v20+ / v24), Express.js (REST API mounted at `/api/*`), Mongoose (v8+), MongoDB Atlas (Cloud Replica Set), Socket.IO (Real-time updates), PDFKit (Official Receipts & Deferral Vouchers).
- **Frontend:** React 18, Vite (v5), React Router DOM (v6), Axios, vanilla CSS / inline style tokens matching the university design system.
- **Repository Pattern:** Monorepo with `client/` and `server/` managed via npm workspaces.

### Directory Structure & File Map
```text
Git-Outta-Here/
├── AGENTS.md                       # Authoritative voice-note transcripts and exact workflow specs
├── UI_UX_DESIGN_GUIDELINES.md      # Mandatory UI/UX Anti-Slop guidelines (8px grid, tokens, 0 emojis)
├── CODEBASE_MAP.md                 # Fast developer & agent lookup index
├── PROJECT_BRIEF_AND_REQUIREMENTS.md # THIS HANDOVER DOCUMENT
├── tests/                          # Automated unit and integration test suites
│   ├── req96_req97_unit_test.js   # Fast zero-server test suite for extra-hours, timeline & PDF logic
│   ├── extra_hours_history_test.js
│   └── extra_hours_withdraw_and_settlements_test.js
└── university-advising-system/
    ├── client/                     # Vite + React Frontend SPA
    │   ├── src/
    │   │   ├── components/
    │   │   │   ├── extraHours/     # Payment.jsx, PaymentReceipt.jsx, ExtraHoursDecisionHistory.jsx
    │   │   │   ├── schedule/       # ScheduleTemplate.jsx, SwapRequests.jsx
    │   │   │   └── common/         # StudentDetailsView, NotificationsView
    │   │   ├── pages/
    │   │   │   ├── student/        # StudentFinancialHub.jsx, StudentExtraHoursPage.jsx, WalletPage.jsx, PreferencesPage.jsx
    │   │   │   ├── advisor/        # ExtraHoursRequestsPage.jsx, ScheduleBuilderPage.jsx, GraduationPlansPage.jsx
    │   │   │   ├── coordinator/    # ExtraHoursFinancialsPage.jsx, MandatoryRemovalRequestsPage.jsx
    │   │   │   └── administrator/  # TermsPage.jsx, OfferingsPage.jsx, ImportCoursesPage.jsx
    │   │   ├── services/           # extraHoursService.js, paymentService.js, advisorService.js, api.js
    │   │   └── routes/             # AppRoutes.jsx
    │   └── package.json
    └── server/                     # Express Backend API
        ├── config/                 # db.js, env.js (MongoDB Atlas connection)
        ├── controllers/            # extraHoursController.js, paymentController.js, deferredChargeController.js, etc.
        ├── models/                 # ExtraHoursRequest.js, DeferredCharge.js, Payment.js, Wallet.js, etc.
        ├── routes/                 # extraHoursRoutes.js, deferredChargeRoutes.js, paymentRoutes.js, walletRoutes.js
        ├── utils/                  # receiptPDF.js (PDFKit receipts & vouchers), responseUtils.js
        ├── seed/                   # seed.js (clears 27 collections and seeds clean sample data)
        └── server.js               # Express entrypoint mounting /api routes
```

---

## 3. Jana's Assigned Requirements & Implementation Status

Below is the complete inventory of requirements assigned to **Jana** in this project, including exact backend routes, models, frontend components, and current status:

| Requirement | Title / Scope | Key Files | Status |
| :--- | :--- | :--- | :--- |
| **Req 57** | **Student Scheduling Preferences**<br>Allow advising students to submit, view, and update preferences (preferred days off, preferred timeslots, preferred instructors). | • `server/models/SchedulingPreference.js`<br>• `server/controllers/preferenceController.js`<br>• `client/src/pages/student/PreferencesPage.jsx` | **Completed & Merged** |
| **Req 89** | **Student Digital Wallet & Ledger**<br>View student digital wallet balance, ledger transactions (tuition fees, credits, deposits, refunds), resulting balances. | • `server/models/Wallet.js`, `WalletTransaction.js`<br>• `server/controllers/walletController.js`<br>• `client/src/pages/student/StudentFinancialHub.jsx` | **Completed & Merged** |
| **Req 90** | **Extra-Hours Settlement Choice (Pay Now vs Defer)**<br>Advising student must choose whether to pay approved extra-hours overload tuition now or defer to the next installment. | • `PUT /api/extra-hours/:id/settlement-choice`<br>• `server/controllers/extraHoursController.js`<br>• `client/src/components/extraHours/Payment.jsx` | **Completed & Merged** |
| **Req 91** | **Pay Approved Extra-Hours Overload Now**<br>Settle tuition immediately using digital wallet balance (if sufficient) or sandbox card payment gateway (Stripe test cards). Strictly no storage of raw PAN/CVV. | • `POST /api/extra-hours/:id/pay`<br>• `server/models/Payment.js`<br>• `client/src/components/extraHours/Payment.jsx` | **Completed & Merged** |
| **Req 92** | **Confirm Extra-Hours Deferral to Next Installment**<br>Create deferred charge record, update student workflow status to `Deferred to Next Installment`, activate extra credit hours on student schedule. | • `PUT /api/extra-hours/:id/settlement-choice` (`INSTALLMENT`)<br>• `server/models/DeferredCharge.js`<br>• `client/src/components/extraHours/Payment.jsx` | **Completed & Merged** |
| **Req 93** | **Retry Failed or Cancelled Third-Party Gateway Payment**<br>Simulate card decline and cancellation without charging student. Allow immediate retry with another card or switching to installment deferral. | • `server/controllers/extraHoursController.js` (`payRequest`)<br>• `client/src/components/extraHours/Payment.jsx` | **Completed & Merged** |
| **Req 94** | **Download Official Payment Receipt & Deferral Voucher PDFs**<br>Generate computer-generated PDFKit documents for paid receipts (green banner, method, ref, breakdown) vs deferred vouchers (charcoal banner, red warning: NOT A PAID RECEIPT). | • `GET /api/extra-hours/:id/document/pdf`<br>• `server/utils/receiptPDF.js`<br>• `client/src/pages/student/StudentFinancialHub.jsx` | **Completed & Verified** |
| **Req 95** | **View Status & Decision History of Extra-Hours Request**<br>Display chronological, non-redundant 4-box lifecycle timeline across all roles (Petition $\rightarrow$ Coordinator Decision $\rightarrow$ Payment Method/Ref $\rightarrow$ Hours Activated). | • `GET /api/extra-hours/:id/history`<br>• `client/src/components/extraHours/ExtraHoursDecisionHistory.jsx`<br>• `server/controllers/extraHoursController.js` | **Completed & Verified** |
| **Req 96** | **Advisor Withdraw Extra-Hours Request Before Coordinator Approval**<br>Advisor can withdraw a pending extra-hours petition before coordinator evaluation, saving reason note and reverting student blocking step. | • `PUT /api/extra-hours/:id/withdraw`<br>• `server/controllers/extraHoursController.js`<br>• `client/src/pages/advisor/ExtraHoursRequestsPage.jsx` | **Completed & Verified** |
| **Req 97** | **Advising Student Settlement Records & Voucher History**<br>Comprehensive financial ledger of all settled overload payments and deferred installment vouchers with filtering, zero clipping, and one-click PDF viewing. | • `GET /api/extra-hours/my/settlements`<br>• `client/src/pages/student/StudentFinancialHub.jsx` | **Completed & Verified** |
| **Req 128** | **CSV Course Catalog Bulk Import (Admin)**<br>Bulk import university courses from CSV files with column validation, duplicate detection, and prerequisite integrity checks. | • `POST /api/courses/import-csv`<br>• `server/controllers/courseController.js`<br>• `client/src/pages/administrator/ImportCoursesPage.jsx` | **Completed & Merged** |

---

## 4. Core Business Logic & Workflow State Machines

### A. Advising Student Workflow Lifecycle (Mandatory Invariants)
```mermaid
stateDiagram-v2
    [*] --> NotStarted: Draft not created by advisor
    NotStarted --> Draft: Advisor creates open draft
    Draft --> PendingApproval: Advisor petitions extra hours or mandatory removal
    PendingApproval --> AwaitingPaymentChoice: Coordinator approves extra hours
    PendingApproval --> Draft: Coordinator rejects petition
    AwaitingPaymentChoice --> ReadyForStudentReview: Student pays now (Wallet/Gateway)
    AwaitingPaymentChoice --> DeferredToNextInstallment: Student defers to upcoming installment
    DeferredToNextInstallment --> ReadyForStudentReview: Hours activated on schedule
    Draft --> ReadyForStudentReview: All mandatory courses scheduled & validated
    ReadyForStudentReview --> ChangeRequestPending: Student requests slot change
    ChangeRequestPending --> ReadyForStudentReview: Advisor resolves change
    ReadyForStudentReview --> ReadyToProcess: Student accepts timetable
    ReadyToProcess --> Processed: Advisor finalizes schedule
    Processed --> [*]
```

#### Critical Rules to Uphold:
1. **Automated Transitions Only:** Workflow statuses are system-computed; users or admins must NEVER manually select or toggle them from a dropdown.
2. **Student Visibility Matrix:**
   - `Draft`: **Strictly hidden** from the student.
   - `Ready for Student Review`: **Visible** to student (they can inspect slots and submit slot-change requests).
   - `Processed`: **Visible & Downloadable** as official term timetable.
3. **Mandatory Courses Priority:**
   - All failed/dropped mandatory courses must be scheduled **before** any elective or regular semester courses.
4. **Extra-Hours 4-Box Timeline Specification (Req 95):**
   - **Box 1 (Petition):** `Overload Petition Submitted` — `Mina Abdelmassih` — `Advisor petitioned for extra credit hours across 1 course(s).`
   - **Box 2 (Decision):** `Coordinator Decision` — `Minerva McGonagall` — **`Approved`** `overload for winter semester.` *(Only ONE bold Approved word)*.
   - **Box 3 (Settlement):** `Overload Fee Paid & Settled` / `Fee Deferred to Next Installment` — `Ahmed Mohamed Ali` — Payment method & reference only (no repeated tuition amounts).
   - **Box 4 (Activation):** `Hours Activated on Schedule` — `Academic System` — `The extra credit hours are active on student schedule.`

### B. Normal Student Workflow Lifecycle
- `Schedule assigned` $\rightarrow$ `Swap Request Open` $\rightarrow$ `Swap Completed` / `Swap Withdrawn` / `Swap Expired`
- Swaps can only occur between peers registered in the exact same curriculum/courses.
- If the current time passes `AcademicTerm.normalSwapDeadline`, all open swap requests transition automatically to `Swap Expired`.

---

## 5. Strict UI/UX & Anti-Slop Design Guidelines

All frontend interfaces in `client/` must strictly comply with [UI_UX_DESIGN_GUIDELINES.md](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/UI_UX_DESIGN_GUIDELINES.md):

1. **Zero Emojis or Icons in Badges, Buttons, Headers, or Empty States:**
   - Never use emojis (🚫, ⚠️, 💰, 🎓, etc.) anywhere in the UI.
   - Clean, professional typography only.
2. **Spacing & Radius Tokens:**
   - 8px spatial grid (`8px`, `12px`, `16px`, `24px`, `32px`).
   - Corner radius tokens: `6px` (tags/badges), `8px` (inputs/buttons), `12px` (cards/modals).
3. **Single Clear Primary CTA:**
   - Exactly one primary call-to-action button per viewport/card (e.g., `#f4e7a1` yellow accent or `#2556AE` university blue). Secondary actions must use ghost/bordered styling.
4. **Clean Headers Without Redundancy:**
   - Do NOT stack two headers with duplicate descriptions on the same page.
   - Example: On `Wallet & Receipts`, use a single header with `Wallet & Receipts` on the left and `Wallet Balance: EGP 2,500` on the right.
5. **Table Safety & Column Formatting:**
   - Never use `overflow: hidden` on table wrappers that causes columns or buttons to clip. Use `overflow-x: auto` with explicit minimum widths (`min-width: 860px`).
   - In financial tables, format `Settlement Option` and `Settlement Status` as plain text of the same font size (`13px`), distinguished by subtle font colors (e.g., `#166534` for Paid, `#334155` for Deferred, `#B45309` for Installment) rather than cluttered bubble badges.

---

## 6. Database, Seeding & Environment Setup

### Database Configuration
- The backend connects to **MongoDB Atlas Cloud** (`university_advising` database).
- Connection settings are in `server/config/db.js` and `server/config/env.js`.

### Running Seeding (`npm run seed`)
- The seeding script lives at `server/seed/seed.js`.
- It clears 27 collections and inserts registered staff, courses, advisors, students, 504 academic records, course offerings, slots, extra-hours petitions, receipts, deferred charges, graduation plans, and exit exams.
- **Important Troubleshooting for Seeding:**
  - If seeding fails with `Could not connect to any servers in your MongoDB Atlas cluster` or `ECONNRESET`:
    - Ensure your current IP is whitelisted in **MongoDB Atlas Console $\rightarrow$ Network Access $\rightarrow$ IP Access List** (or add `0.0.0.0/0`).
    - Note that seeding requires active internet connectivity to perform remote cloud batch inserts.
    - If already seeded once, the database retains all data and does not need to be re-seeded before testing.

---

## 7. Automated Tests & Verification Commands

### Run Automated Unit & Invariant Test Suite
To verify all Req 96 & Req 97 logic, status transitions, 4-box history sequence, and PDF generation without needing a running server:
```powershell
node tests/req96_req97_unit_test.js
```
*(Expected: 5/5 tests pass with 100% assertions).*

### Build Frontend Application
```powershell
cd university-advising-system/client
npm run build
```
*(Expected: Vite compiles cleanly in ~2.5s with 0 errors).*

### Start Development Servers
From the `university-advising-system` directory:
```powershell
# Run both backend and frontend concurrently:
npm run dev

# Or run separately:
npm run server   # Express backend on http://localhost:5000
npm run client   # React frontend on http://localhost:5173
```

---

## 8. Immediate Instructions for the New AI

When taking over this project in a new session:
1. **Consult [CODEBASE_MAP.md](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/CODEBASE_MAP.md)** first for file paths before doing broad directory searches.
2. **Consult [AGENTS.md](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/AGENTS.md)** for exact workflow status string matches and Egyptian voice note business rules.
3. **Never push [AGENTS.md](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/AGENTS.md) or [LOCAL_REQUIREMENTS.md](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/LOCAL_REQUIREMENTS.md) to GitHub** (kept local and ignored in `.gitignore`).
4. **Follow [UI_UX_DESIGN_GUIDELINES.md](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/UI_UX_DESIGN_GUIDELINES.md)** for any React component modification (zero emojis, single primary CTA, no badge clutter).
5. Always run `node tests/req96_req97_unit_test.js` and `npm run build` inside `client` before declaring any task complete.
