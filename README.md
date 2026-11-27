# University Advising System

An academic advising and course-scheduling platform that connects students, advisors, coordinators and administrators. Built for the DMET 706 course (University Scheduling Management System).

## 🎯 Motivation
Managing academic schedules and degree audits by hand is error-prone and slow. This project automates the scheduling of "Normal" students through study-group templates and gives "Advising" students a structured pipeline: the advisor builds a draft, the student reviews it, the coordinator approves extra hours and graduation plans, and the schedule is processed. A virtual wallet for extra-hours payments, live notifications and an audit trail keep every decision visible.

## 🚧 Build Status
The backend builds and all **949 Jest tests in 51 suites pass** (`npm test`, in-memory MongoDB). The client builds with `npm run build`. There is no such thing as a perfect project, so these are the known issues:

- **Client has no automated tests.** The UI was checked by hand and with screenshot comparisons during the style refactor; the payment receipt screen (`PaymentReceipt.jsx`) was not covered by those comparisons.
- **Coordinator "Financial Records" page** (`/coordinator/financials`) is a placeholder heading; the real financial records are in the extra-hours pages.
- **Pending Work dashboard** (`/coordinator/pending-work`) lists exit-exam, extra-hours and slot-change requests but always shows an empty list for mandatory-course removals (that list is on the Mandatory Removals page, `/coordinator/requests/mandatory-removal`).
- **Stored statuses.** Status values were aligned with `requirements.xlsx`. `server/scripts/migrateStatuses.js` converts data created before that change; it has not been run on any existing database, so old data may still hold the previous values until it is (`--dry-run` first).
- **Card payments use Stripe test mode.** Extra-hours card payments go through **Stripe Checkout** in test mode (`STRIPE_SECRET_KEY` in `server/.env`; calling checkout without a key returns `503`). The legacy simulated gateway endpoint (`POST /api/extra-hours/:id/pay`) remains in place for existing integration tests.
- **Email needs credentials.** Invitations, password resets and reminders use Gmail SMTP (`GMAIL_USER`, `GMAIL_APP_PASSWORD`); without them those emails fail while the rest of the app works. Google Calendar sync needs a Google OAuth client.
- **Audit entries.** `POST /api/activity` lets staff create audit entries by hand, although audit entries should only be created by the system.
- **Styling debt.** `styles/legacy-aliases.css` and some `!important` declarations remain to be retired page by page.
- **First test run is slow**: `mongodb-memory-server` downloads a MongoDB binary once.

All 37 backend bugs found while writing the tests are fixed; see `university-advising-system/testing/BUG_REPORT.md`.

## 🎨 Code Style
- **Language**: JavaScript (ES2022). Backend uses CommonJS (`require` / `module.exports`); the client uses ES modules and function components with hooks.
- **Backend files** are camelCase with a layer suffix: `<feature>Controller.js`, `<feature>Routes.js`, `<feature>Service.js`, `<name>Middleware.js`, `<feature>Validator.js`. Models are PascalCase (`models/ExtraHoursRequest.js`); utilities are named for what they do (`utils/otp.js`, `utils/password.js`).
- **Layering**: route -> controller -> service -> model. Controllers handle HTTP only; business rules live in services; shared status values live in `server/constants/statuses.js` and are written only through `setWorkflowStatus`.
- **Comments**: every file starts with `// Requirements: <numbers> - <topic>` and controller handlers carry `// Req. <numbers>`, so each piece of code traces back to `requirements.xlsx`.
- **Responses** always use `{ success, message, data }` through `server/utils/response.js`.
- **Client**: components and pages are PascalCase (`StudentsPage.jsx`) with a `<Name>.css` next to them; shared colors, spacing and type are CSS tokens in `styles/tokens.css`; no inline styles.
- **Tests**: named after the test-case IDs of the test workbook (`TC-123: ...`).

## 📸 Screenshots
Captured from the seeded demo data (accounts in `docs/testing/SEED_DATA_SUMMARY.md`).

| | |
| :---: | :---: |
| ![Login](docs/screenshots/login.png)<br>Login | ![Coordinator dashboard](docs/screenshots/coordinator-dashboard.png)<br>Coordinator dashboard |
| ![Academic terms](docs/screenshots/admin-academic-terms.png)<br>Administrator: academic terms | ![Group schedules](docs/screenshots/coordinator-schedule-templates.png)<br>Coordinator: group schedule templates |
| ![Advisor schedule builder](docs/screenshots/advisor-schedule-builder.png)<br>Advisor: schedule builder | ![Weekly schedule](docs/screenshots/student-weekly-schedule.png)<br>Student: weekly schedule |
| ![Schedule swaps](docs/screenshots/student-schedule-swaps.png)<br>Student: schedule swaps | |

## 🛠 Tech Stack
- **MERN stack**: MongoDB (Mongoose ODM), Express.js, React 18 and Node.js.
- **Frontend**: Vite 5, React Router 6, Axios, Socket.IO Client, React Context API for state, plain CSS built on shared design tokens.
- **Backend**: Socket.IO (live notifications), JWT authentication, bcryptjs (password hashing), Multer and csv-parser (CSV import), PDFKit (transcripts and receipts), Nodemailer (email).
- **Integrations**: Google Calendar over OAuth 2.0 (with `.ics` export) and **Stripe Checkout** (test mode via the `stripe` Node SDK).
- **Testing**: Jest, Supertest and mongodb-memory-server.

## 🚀 Features
- **Student**: weekly schedule and registered courses; whole-schedule swaps and single-slot change requests; advising schedule review; graduation plan and exit-exam status; transcripts (JSON and PDF); wallet, extra-hours payment (wallet, card or installment deferral) and refund history; Google Calendar sync and `.ics` export; live notifications.
- **Advisor**: advisee roster with workflow status; schedule builder with clash, capacity, prerequisite and credit-limit checks; mandatory-course removal requests (one open request per course; a removed course can be put back); extra-hours requests; bachelor project with eligibility reasons and a saved Winter/Spring decision; scheduling preferences; graduation plans and exit-exam requests; advising-deadline reminders.
- **Coordinator**: student list, search and filters; advisor management and student-advisor assignment; group schedule templates and assigning normal students; approvals for extra hours, mandatory removals (or removing a mandatory course directly), slot changes, graduation plans and exit exams; financial reversals; activity history.
- **Administrator**: academic term lifecycle (dates and deadlines); course catalogue with CSV import; course offerings; user accounts.
- **System**: role-based access control, immediate loss of access when an account is deactivated, requirement-driven status values, audit trail, probation evaluation and warnings, email and in-app notifications.

## 💻 Code Examples

**1. JWT authentication that also rejects deactivated accounts** (`server/middleware/authMiddleware.js`)
```js
const user = await User.findById(decoded.id).select('status').lean();
if (!user || user.status !== 'ACTIVE') {
  return res.status(401).json({ success: false, message: 'Account is deactivated or no longer exists' });
}
req.user = decoded;
next();
```

**2. Role-based access control** (`server/middleware/roleMiddleware.js`)
```js
const roleMiddleware = (allowedRoles = []) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: `Forbidden: Requires one of [${allowedRoles.join(', ')}] permissions` });
  }
  next();
};
// usage: router.post('/', auth, role(['ADMINISTRATOR']), controller.create);
```

**3. Atomic seat reservation: all seats or none** (`server/services/templateAssignmentService.js`)
```js
async function reserveSeats(slotIds, n = 1) {
  const results = await Promise.all(slotIds.map((id) =>
    CourseSlot.updateOne(
      { _id: id, $expr: { $lte: [{ $add: ['$assignedCount', n] }, '$maxCapacity'] } },
      { $inc: { assignedCount: n } })));
  const ok = results.map((r) => r.modifiedCount === 1);
  if (ok.every(Boolean)) return true;
  await Promise.all(slotIds.filter((_, i) => ok[i]).map((id) =>
    CourseSlot.updateOne({ _id: id }, { $inc: { assignedCount: -n } })));
  return false;
}
```

**4. Single writer for student workflow status** (`server/utils/workflowStatus.js`)
```js
const setWorkflowStatus = (student, status) => {
  let allowed = ALL_WORKFLOW_STATUSES;
  if (student.studentType === 'NORMAL') allowed = NORMAL_WORKFLOW_STATUSES;
  if (student.studentType === 'ADVISING') allowed = ADVISING_WORKFLOW_STATUSES;
  if (!allowed.includes(status)) throw new Error(`Invalid workflow status "${status}" for a ${student.studentType} student`);
  student.workflowStatus = status;
  return student;
};
```

**5. Academic term date validation** (`server/controllers/termController.js`)
```js
if (d.termEnd <= d.termStart) return 'The term must end after it starts';
if (d.teachingStart < d.termStart || d.teachingEnd > d.termEnd) return 'Teaching dates must fall inside the term';
if (d.advisingDeadline < d.termStart || d.advisingDeadline > d.termEnd) return 'The advising deadline must fall inside the term';
```

**6. Mandatory-course removal reasons** (`server/services/advisingService.js`)
```js
if (/first\s+makeup/.test(text)) return { valid: true };
if (/second\s+makeup/.test(text)) {
  const failed = new Set(records.filter((r) => r.status === 'FAILED' && r.course).map((r) => r.course.courseCode));
  if (failed.size < 1 || failed.size > 2) return { valid: false, message: 'Second makeup eligibility requires one or two failed courses' };
  return { valid: true };
}
```

## ⚙️ Installation & Setup
Run every `npm` command below from the `university-advising-system/` folder (the npm workspace root).

### Prerequisites
- Node.js 18 or newer and npm
- A MongoDB instance (local or Atlas)
- Optional: a Gmail app password (email), a Google OAuth web client (calendar sync), a Stripe test secret key (card payments)

### Setup Steps
1. **Clone the repository** and open its root folder.
2. **Install dependencies** (installs the root, client and server workspaces):
   ```bash
   cd university-advising-system
   npm install
   ```
3. **Configure the environment.** Copy `university-advising-system/server/.env.example` to `server/.env` and fill in at least:
   ```env
   PORT=5000
   MONGO_URI=your_mongodb_connection_string
   JWT_SECRET=your_secure_random_secret
   ```
   Optional email: `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `EMAIL_FROM`. Optional Stripe test mode (`server/.env`):
   ```env
   STRIPE_SECRET_KEY=sk_test_your_key_here
   CLIENT_URL=http://localhost:5173
   ```
   Optional calendar sync:
   ```env
   GOOGLE_CLIENT_ID=your_google_oauth_client_id
   GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
   GOOGLE_REDIRECT_URI=http://localhost:5173/student/calendar/callback
   UNIVERSITY_TIMEZONE=Africa/Cairo
   ```
   The client reads `VITE_API_URL` from `client/.env` (the API base URL, for example `http://localhost:5000/api`).
4. **Seed demo data** (optional; it empties the collections it seeds first, so never run it against data you want to keep; accounts are listed in `docs/testing/SEED_DATA_SUMMARY.md`):
   ```bash
   npm run seed
   ```
5. **Run the application** (API on port 5000, client on port 5173):
   ```bash
   npm run dev
   ```
   Build the client for production with `npm run build`.

## 📖 API Reference
All routes are under `/api`, use JSON and need `Authorization: Bearer <token>` except login. Responses are `{ success, message, data }`. The complete contract is in `docs/api/`.

| Method | Route | Role | Purpose |
| :--- | :--- | :--- | :--- |
| POST | `/api/auth/login` | public | Log in with a GUC email and password; returns a JWT and the role |
| GET | `/api/auth/me` | any | Profile of the logged-in user |
| GET | `/api/students` | Coordinator, Administrator | Student list with workflow status, advisor and study group |
| PATCH | `/api/students/:id/advisor` | Coordinator | Assign an advisor to an advising student |
| GET | `/api/advisors/students/:id/profile` | Advisor | Profile of an advising student |
| POST | `/api/terms` | Administrator | Create an academic term with its dates and deadlines |
| POST | `/api/courses/import-csv` | Administrator | Bulk import courses from a CSV file |
| POST | `/api/schedules/slots/request` | Student | Ask to change one slot of a schedule under review |
| POST | `/api/slot-changes/advising-requests/:id/decision` | Advisor, Coordinator | Approve or reject a slot-change request |
| POST | `/api/extra-hours` | Advisor | Request extra credit hours for an assigned advising student |
| PUT | `/api/extra-hours/:id` | Coordinator | Approve or reject an extra-hours request |
| POST | `/api/extra-hours/:id/pay` | Student | Pay with the wallet or the simulated gateway |
| POST | `/api/extra-hours/:id/checkout` | Student | Create a Stripe Checkout session (test mode) for an approved extra-hours request |
| GET | `/api/extra-hours/checkout/:sessionId/confirm` | Student | Confirm a paid Stripe Checkout session and activate approved extra hours |
| POST | `/api/graduation/:id/submit` | Advisor | Submit a graduation plan draft to the coordinator |

Example:
```http
POST /api/auth/login
{ "email": "mina.abdelmassih@guc.edu.eg", "password": "<seed password>" }
```

## 🧪 Tests
All backend tests are in `university-advising-system/testing/` (Jest + Supertest). They run against an in-memory MongoDB seeded with `server/seed/seed.js`, so no real data is touched and no `.env` values are needed.
```bash
npm test
```
Result: 51 suites, 949 tests. `testing/TEST_MASTER.xlsx` lists every test case with its data; `docs/testing/README.md` is the full guide. Run the Stripe Checkout unit tests (7 tests, mocked Stripe/DB) from `university-advising-system/server` with `npm run test:stripe` (`server/tests/stripeCheckout.unit.test.js`). Examples:

| Test | What it checks | File |
| :--- | :--- | :--- |
| TC-001 | An active student logs in and receives a token and the STUDENT role | `university-advising-system/testing/integration/auth/authentication.test.js` |
| TC-350 | A token issued before deactivation stops working afterwards | `university-advising-system/testing/integration/auth/authentication.test.js` |
| TC-240 | A full group refuses further students | `university-advising-system/testing/integration/catalogue/templates.test.js` |
| TC-392 | Another student cannot withdraw my slot-change request | `university-advising-system/testing/integration/schedules/slotChanges.test.js` |
| TC-436 | An extra-hours request that was already decided cannot be decided again | `university-advising-system/testing/integration/finance/extraHoursRules.test.js` |
| TC-193 | An exit exam is only allowed for a student with exactly one failed course | `university-advising-system/testing/integration/graduation/graduationPlanRules.test.js` |
| X-01 / X-02 | Every route is reachable only by the roles the requirements name | `university-advising-system/testing/integration/security/rbac.test.js` |

## 🤝 Contribute
1. Fork the repository and create a branch (`git checkout -b feature/short-description`).
2. Read `docs/file_structure/` and the API docs for the area you change, and keep the file naming, layering and `// Requirements:` comments described in Code Style.
3. Add or update Jest tests; `npm test` must pass.
4. Keep the documentation in `docs/` in step with the code.
5. Open a pull request describing what changed and which requirements it covers.

Bug reports are welcome. Please include the steps, the role used and the expected result.

## 🙏 Credits
- Official documentation of React, Vite, React Router, Express, Mongoose, MongoDB, Socket.IO, Jest, Supertest, PDFKit, Nodemailer and the Google Calendar API.
- [Stripe Checkout](https://docs.stripe.com/payments/checkout) and [Stripe Testing](https://docs.stripe.com/testing) documentation.
- AI assistants helped with code review, test writing and documentation; the conversation logs are in `ai-chat-logs/`.
- Course material and the project specification of DMET 706 (`ACL Project Information`, `requirements.xlsx`).

## 📜 License
Developed for educational purposes in the DMET 706 course. The project uses third-party services and open-source packages under their own licenses:
- **Stripe**: Stripe Checkout integration (Apache 2.0 license; the `stripe` Node package is MIT licensed).
- **MIT**: React, Vite, Express, Mongoose, Socket.IO, Axios, Jest, Supertest, bcryptjs, jsonwebtoken, Multer and PDFKit.
- **MIT-0**: Nodemailer.
- **Google API Terms of Service**: Google Calendar API.
- **SSPL**: MongoDB Server.

## 🎨 Frontend Architecture
The client (`university-advising-system/client/src`) is organized so that look and behavior live in one place each:

- **One layout for every role**: `components/layout/AppShell.jsx` renders the sidebar, top bar, account menu and logout dialog. A small config per role (`components/layout/roles/`) supplies the navigation, page titles and back behavior.
- **Centralized styles**: `styles/tokens.css` defines colors, type, radius, shadow and spacing; `styles/components/` holds the shared buttons, tables, filter bar, filter drawer and dialogs. Each page or component keeps only its layout in a `<Name>.css` next to it.
- **No inline styles**: values that come from data are passed as CSS custom properties.
- **Shared building blocks**: `Table`, `SearchBar`, `Filter`, `FilterDrawer` and `Modal` in `components/common/`.

See [docs/frontend/styling.md](docs/frontend/styling.md) for the conventions, [docs/frontend/page_map.md](docs/frontend/page_map.md) for every route with its components and services, and `agents/UI_UX_DESIGN_GUIDELINES.md` for the design rules.

## 📂 Project Structure
```text
.
├── AGENTS.md                   # Instructions for AI agents (no git commands, keep docs updated)
├── agents/                     # UI/UX design guidelines referenced by AGENTS.md
├── docs/                       # Comprehensive Technical Documentation
│   ├── api/                    # Detailed REST API specifications
│   ├── file_details/           # Deep dive into client and server logic
│   ├── file_structure/         # Visual maps of the codebase
│   ├── screenshots/            # Screenshots used in this README
│   ├── frontend/               # Page map and styling conventions
│   └── testing/                # Verification and seeding guides
└── university-advising-system/ # Main Application Root
    ├── client/                 # React frontend (Vite)
    │   └── src/                # components, pages, routes, services, styles, context, hooks, utils
    ├── server/                 # Node.js/Express backend API
    └── testing/                # Jest tests, test master workbook and bug report
```

