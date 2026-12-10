# University Advising System

An academic advising and course-scheduling platform that connects students, advisors, coordinators and administrators. Built for the CSEN704/DMET706 course (University Scheduling Management System).

## 🎯 Motivation
Managing academic schedules and degree audits by hand is error-prone and slow. This project automates the scheduling of "Normal" students through study-group templates and gives "Advising" students a structured pipeline: the advisor builds a draft, the student reviews it, the coordinator approves extra hours and graduation plans, and the schedule is processed. A virtual wallet for extra-hours payments, live notifications and an audit trail keep every decision visible.

## 🚧 Build Status
The backend builds and all **1047 Jest tests in 58 suites pass** (`npm test`, in-memory MongoDB). The client builds with `npm run build`. There is no such thing as a perfect project, so these are the known issues:

- **Client has no automated tests.** The UI was checked by hand and with screenshot comparisons during the style refactor; the payment receipt screen (`PaymentReceipt.jsx`) was not covered by those comparisons.
- **Coordinator "Financial Records" page** (`/coordinator/financials`) is a placeholder heading; the real financial records are in the extra-hours pages.
- **Stored statuses.** Status values were aligned with `requirements.xlsx`. `server/scripts/migrateStatuses.js` converts data created before that change; it has not been run on any existing database, so old data may still hold the previous values until it is (`--dry-run` first).
- **Card payments use Stripe test mode.** Extra-hours and Summer course card payments go through **Stripe Checkout** in test mode (`STRIPE_SECRET_KEY` in `server/.env`; calling checkout without a key returns `503`). The legacy simulated gateway endpoint (`POST /api/extra-hours/:id/pay`) remains in place for existing integration tests.
- **Email needs credentials.** Invitations, password resets and reminders use Gmail SMTP (`GMAIL_USER`, `GMAIL_APP_PASSWORD`); without them those emails fail while the rest of the app works. Google Calendar sync and online meetings need a Google OAuth client; the Google Meet creation is tested against a mock only.
- **No Stripe webhook.** A card payment is confirmed when the student returns to the application from Stripe Checkout.
- **Large client bundle.** The main JavaScript file is about 1 MB and the build warns about its size; it is not code-split.
- **Test warnings.** Jest passes but force-exits a worker and prints "Cannot log after tests are done" warnings.
- **Styling debt.** `styles/legacy-aliases.css`, a number of `!important` declarations and a few inline styles remain to be retired page by page.
- **No linter or formatter** is configured, and a few files do not follow the conventions in Code Style.
- **First test run is slow**: `mongodb-memory-server` downloads a MongoDB binary once.

Bugs fixed since the Summer term work, and any open ones, are listed in `university-advising-system/testing/BUG_REPORT.md`.

## 🎨 Code Style
- **Language**: JavaScript (ES2022). Backend uses CommonJS (`require` / `module.exports`); the client uses ES modules and function components with hooks.
- **Formatting**: 2-space indentation, semicolons and single-quoted strings.
- **Naming**: variables and functions are camelCase (`reserveSeats`), constants are UPPER_SNAKE_CASE (`MIN_PASSWORD_LENGTH`) and CSS classes follow a block, element, modifier pattern (`filter-bar__field--grow`).
- **Backend files** are camelCase with a layer suffix: `<feature>Controller.js`, `<feature>Routes.js`, `<feature>Service.js`, `<name>Middleware.js`, `<feature>Validator.js`. Models are PascalCase (`models/ExtraHoursRequest.js`); utilities are named for what they do (`utils/otp.js`, `utils/password.js`).
- **Layering**: route -> controller -> service -> model. Controllers handle HTTP only; business rules live in services; shared status values live in `server/constants/statuses.js` and are written only through `setWorkflowStatus`.
- **Comments**: backend files start with `// Requirements: <numbers> - <topic>` and controller handlers carry `// Req. <numbers>`, so each piece of code traces back to `requirements.xlsx`.
- **Responses** always use `{ success, message, data }` through `server/utils/response.js`.
- **Client**: components and pages are PascalCase (`StudentsPage.jsx`) with a `<Name>.css` next to them; shared colors, spacing and type are CSS tokens in `styles/tokens.css`; inline styles are avoided.
- **Tests**: named after the test-case IDs of the test workbook (`TC-123: ...`).

## 📸 Screenshots
Captured from the seeded demo data (accounts in `docs/testing/SEED_DATA_SUMMARY.md`).

| | |
| :---: | :---: |
| ![Login](docs/screenshots/login.png)<br>Login | ![Coordinator dashboard](docs/screenshots/coordinator-dashboard.png)<br>Coordinator dashboard |
| ![Course offering details](docs/screenshots/admin-offering-details.png)<br>Administrator: course offering details | ![Academic records](docs/screenshots/coordinator-academic-records.png)<br>Coordinator: student academic records |
| ![Mandatory courses](docs/screenshots/advisor-mandatory-courses.png)<br>Advisor: choosing mandatory courses | ![Weekly schedule](docs/screenshots/student-weekly-schedule.png)<br>Student: weekly schedule |
| ![Pending work](docs/screenshots/coordinator-pending-work.png)<br>Coordinator: pending work | |

## 🛠 Tech Stack
- **MERN stack**: MongoDB (Mongoose ODM), Express.js, React 18 and Node.js.
- **Frontend**: Vite 5, React Router 6, Axios, Socket.IO Client, React Context API for state, jsPDF (schedule PDF download), plain CSS built on shared design tokens and the Inter Tight font from Google Fonts.
- **Backend**: Socket.IO (live notifications), JWT authentication, bcryptjs (password hashing), CORS, dotenv, Multer and csv-parser (CSV import), PDFKit (transcripts and receipts), Nodemailer (email).
- **Integrations**: Google Calendar over OAuth 2.0 (with `.ics` export) and **Stripe Checkout** (test mode via the `stripe` Node SDK).
- **Testing**: Jest, Supertest and mongodb-memory-server.
- **Development tools**: Nodemon and concurrently.

## 🚀 Features
- **All users**: log in with a GUC email, log out, password setup and reset; role dashboard, account details and live notifications.
- **Student**: weekly schedule (with PDF download) and registered courses; whole-schedule swaps (normal students) and single-slot change requests (advising students); advising schedule review and scheduling preferences; advisor rating once per term and feedback or problem reports about the advisor (advising students); Coordinator meetings to accept or reschedule; graduation plan and exit-exam status; academic records and transcripts (JSON and PDF); wallet, extra-hours payment (wallet, card or installment deferral), receipts and refund history; Google Calendar sync and `.ics` export.
- **Advisor**: advisee roster with workflow status and academic records; schedule builder with clash, capacity, prerequisite and credit-limit checks, including processing and reopening schedules; mandatory-course removal requests (one open request per course; a removed course can be put back); slot-change decisions; extra-hours requests; bachelor project with eligibility reasons and a saved Winter/Spring decision; graduation plans and exit-exam requests; advising-deadline reminders; Coordinator meetings to accept or reschedule.
- **Coordinator**: pending work overview; student list, search and filters; advisor management and student-advisor assignment; advising schedules; group schedule templates and assigning normal students; approvals for extra hours, mandatory removals (or removing a mandatory course directly), slot changes, graduation plans and exit exams; extra-hours financial records and reversals; activity history. Advisor feedback (Reqs 153-160): ratings dashboard with averages, advisor measures, Needs attention flags and a trend across terms; feedback review and flagging; meetings with an advisor or a student; and an advisor history with Improved, No change or Worse results.
- **Administrator**: academic term lifecycle (dates and deadlines); course catalogue with CSV import; course offerings and their slots (publishing and duplication); user account activation and deactivation; student list and schedules; activity history and extra-hours financials.
- **Summer term** (Req. 129-148): the administrator configures voting and registration and publishes courses with enough votes; advising students vote, register (the system picks a clash-free group, with seat holds and waiting lists), pay by wallet or card, and may request a course above the credit limit; the coordinator finalizes (cancelling and refunding courses below their minimum) and the advisor or coordinator finalizes paid schedules. See [docs/extra features/summer_term.md](docs/extra%20features/summer_term.md).
- **Office hours and meetings** (Req. 149-155, 184-190): advisors and coordinators publish online or in-person times; advising students book their advisor and advisors book coordinators; online bookings get a Google Meet link; reschedules and mode switches take effect at once; each person chooses reminder times and may connect Google Calendar or download a calendar file; hosts record attendance, notes and follow-ups; follow-ups are submitted by whoever got them and then accepted, rejected with a new action, or taken to another meeting. See [docs/extra features/office_hours.md](docs/extra%20features/office_hours.md).
- **System**: role-based access control, immediate loss of access when an account is deactivated, requirement-driven status values, audit trail, probation evaluation and warnings, email and in-app notifications.

## 💻 Code Examples

**1. JWT authentication that also rejects deactivated accounts** (`server/middleware/authMiddleware.js`)
```js
const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authorization token missing or invalid' });
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Session expired or token invalid' });
  }

  try {
    const user = await User.findById(decoded.id).select('status').lean();
    if (!user || user.status !== 'ACTIVE') {
      return res.status(401).json({ success: false, message: 'Account is deactivated or no longer exists' });
    }
  } catch (err) {
    return next(err);
  }

  req.user = decoded;
  next();
};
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

  if (status === null && student.studentType !== 'ADVISING') {
    student.workflowStatus = null;
    return student;
  }
  if (!allowed.includes(status)) {
    throw new Error(`Invalid workflow status "${status}" for a ${student.studentType} student`);
  }
  student.workflowStatus = status;
  return student;
};
```

**5. Academic term date validation** (`server/controllers/termController.js`)
```js
function validateTermDates(t) {
  const d = {};
  for (const key of ['termStart', 'termEnd', 'teachingStart', 'teachingEnd', 'advisingDeadline', 'scheduleSwapDeadline']) {
    if (t[key] === undefined || t[key] === null || t[key] === '') return null; // missing dates are reported by the schema
    d[key] = new Date(t[key]);
    if (Number.isNaN(d[key].getTime())) return `${key} is not a valid date`;
  }
  if (d.termEnd <= d.termStart) return 'The term must end after it starts';
  if (d.teachingEnd <= d.teachingStart) return 'Teaching must end after it starts';
  if (d.teachingStart < d.termStart || d.teachingEnd > d.termEnd) return 'Teaching dates must fall inside the term';
  if (d.advisingDeadline < d.termStart || d.advisingDeadline > d.termEnd) return 'The advising deadline must fall inside the term';
  if (d.scheduleSwapDeadline < d.termStart || d.scheduleSwapDeadline > d.termEnd) return 'The schedule swap deadline must fall inside the term';
  return null;
}
```

**6. Mandatory-course removal reasons** (`server/services/advisingService.js`)
```js
const validateRemovalReason = async (student, reason) => {
  const text = String(reason || '').toLowerCase();
  if (/first\s+makeup/.test(text)) return { valid: true };

  const records = await AcademicRecord.find({ student: student._id }).populate('course', 'courseCode creditHours').lean();

  if (/second\s+makeup/.test(text)) {
    const failed = new Set(records.filter((r) => r.status === 'FAILED' && r.course).map((r) => r.course.courseCode));
    if (failed.size < 1 || failed.size > 2) {
      return { valid: false, message: 'Second makeup eligibility requires one or two failed courses' };
    }
    return { valid: true };
  }

  if (/restricted\s+pair/.test(text)) return { valid: true };

  if (/deferral|157/.test(text)) {
    const done = new Map();
    records.forEach((r) => {
      if (r.status === 'COMPLETED' && r.course) done.set(r.course.courseCode, r.course.creditHours || 0);
    });
    const hours = [...done.values()].reduce((a, b) => a + b, 0);
    if (hours <= DEFERRAL_HOURS_THRESHOLD) {
      return { valid: false, message: `A deferral needs more than ${DEFERRAL_HOURS_THRESHOLD} completed credit hours (student has ${hours})` };
    }
    return { valid: true };
  }

  return { valid: false, message: 'The reason must be first makeup, second makeup, or a deferral (more than 157 completed hours or a restricted pair)' };
};
```

## ⚙️ Installation & Setup
Run every `npm` command below from the `university-advising-system/` folder (the npm workspace root).

### Prerequisites
- Node.js 20.19 or newer and npm
- Git
- A MongoDB instance (local or Atlas)
- Optional: a Gmail app password (email), a Google OAuth web client (calendar sync), a Stripe test secret key (card payments)

### Setup Steps
1. **Clone the repository**:
   ```bash
   git clone https://github.com/Advanced-Computer-Lab-2026/Git-Outta-Here.git
   ```
2. **Install dependencies** (installs the root, client and server workspaces):
   ```bash
   cd Git-Outta-Here/university-advising-system
   npm install
   ```
3. **Configure the environment.** Copy `university-advising-system/server/.env.example` to `server/.env` and fill in at least:
   ```env
   NODE_ENV=development
   PORT=5000
   CLIENT_URL=http://localhost:5173
   MONGO_URI=your_mongodb_connection_string
   JWT_SECRET=your_secure_random_secret
   JWT_EXPIRES_IN=7d
   ```
   Optional email: `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `EMAIL_FROM`. Optional Stripe test mode (`server/.env`):
   ```env
   STRIPE_SECRET_KEY=sk_test_your_key_here
   ```
   Optional calendar sync:
   ```env
   GOOGLE_CLIENT_ID=your_google_oauth_client_id
   GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
   GOOGLE_REDIRECT_URI=http://localhost:5173/student/calendar/callback
   UNIVERSITY_TIMEZONE=Africa/Cairo
   ```
4. **Configure the client.** Create `university-advising-system/client/.env` with the API base URL:
   ```env
   VITE_API_URL=http://localhost:5000/api
   ```
5. **Seed demo data** (optional). **Warning:** this deletes every document in every collection of the database in `MONGO_URI`, so never run it against data you want to keep. Accounts are listed in `docs/testing/SEED_DATA_SUMMARY.md`.
   ```bash
   npm run seed
   ```
6. **Run the application** (API on port 5000, client on port 5173):
   ```bash
   npm run dev
   ```
   Build the client for production with `npm run build`.

## 📖 API Reference
All routes are under `/api`. Login, password reset, password setup and the health check are public; other routes need `Authorization: Bearer <token>`. Requests use JSON (CSV import uses multipart form data). Responses are `{ success, message, data }`. The complete contract is in `docs/api/`.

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
| PUT | `/api/summer/voting` | Student | Cast, change or withdraw a Summer course vote |
| POST | `/api/summer/registrations` | Student | Register for a Summer course or join its waiting list |
| POST | `/api/summer/registrations/:id/pay` | Student | Pay a held Summer seat from the wallet |
| POST | `/api/summer/terms/:termId/finalize` | Coordinator | Cancel and refund under-enrolled Summer courses |
| POST | `/api/meetings/slots` | Advisor, Coordinator | Publish office hour times |
| POST | `/api/meetings` | Advising Student, Advisor | Book an office hour time |
| PUT | `/api/meetings/:meetingId/record` | Advisor, Coordinator | Record attendance, notes and follow-up actions |
| GET | `/api/meetings/follow-ups` | Advising Student, Advisor, Coordinator | Follow-up actions assigned to me and to review |
| POST | `/api/meetings/:meetingId/follow-ups/:followUpId/submit` | Advising Student, Advisor | Submit a follow-up action for review |
| POST | `/api/meetings/:meetingId/follow-ups/:followUpId/review` | Advisor, Coordinator | Accept, reject or ask for a meeting |
| GET | `/api/meetings/calendar.ics` | Advisor, Coordinator | Download all upcoming meetings as a calendar file |

Example:
```http
POST /api/auth/login
{ "email": "mina.abdelmassih@guc.edu.eg", "password": "<seed password>" }
```
Successful response (`200`, user profile shortened):
```json
{
  "success": true,
  "message": "Login successful",
  "data": { "token": "<jwt>", "user": { "...": "..." } }
}
```
Wrong credentials answer `401`; a deactivated account answers `403`.

## 🧪 Tests
All backend tests are in `university-advising-system/testing/` (Jest + Supertest). They run against an in-memory MongoDB seeded with `server/seed/seed.js`, so no real data is touched and no `.env` values are needed.
```bash
npm test
```
Result: 58 suites, 1047 tests. `testing/TEST_MASTER.xlsx` lists every test case with its data; `docs/testing/README.md` is the full guide. Run the Stripe Checkout unit tests (7 tests, mocked Stripe/DB) from `university-advising-system/server` with `npm run test:stripe` (`server/tests/stripeCheckout.unit.test.js`).

Latest `npm test` run:
```text
Test Suites: 58 passed, 58 total
Tests:       1047 passed, 1047 total
```
Example test (`testing/integration/auth/authentication.test.js`):
```js
test('TC-003: a wrong password is rejected and no token is issued', async () => {
  const res = await login(A.ahmed.email, 'wrong-password');
  expect(res.status).toBe(401);
  expect(res.body.message).toMatch(/invalid/i);
  expect(JSON.stringify(res.body)).not.toMatch(/token":"/);
});
```
More examples:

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
- Official documentation of [React](https://react.dev), [Vite](https://vite.dev), [React Router](https://reactrouter.com), [Express](https://expressjs.com), [Mongoose](https://mongoosejs.com), [MongoDB](https://www.mongodb.com/docs/), [Socket.IO](https://socket.io/docs/), [Jest](https://jestjs.io), [Supertest](https://github.com/ladjs/supertest), [PDFKit](https://pdfkit.org), [Nodemailer](https://nodemailer.com) and the [Google Calendar API](https://developers.google.com/calendar).
- [Inter Tight](https://fonts.google.com/specimen/Inter+Tight) font from Google Fonts.
- Article used for the UI design: [How to de-slopify your designs](https://uxdesign.cc/how-to-de-slopify-your-designs-4c40c57c1dc9) (UX Collective).
- [Stripe Checkout](https://docs.stripe.com/payments/checkout) and [Stripe Testing](https://docs.stripe.com/testing) documentation.
- AI assistants helped with code review, test writing and documentation; the conversation logs are in `ai-chat-logs/`.
- Course material and the project specification of CSEN704/DMET706 (`ACL Project Information`, `requirements.xlsx`).

## 📜 License
This project is licensed under the [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0); the full text is in the [LICENSE](LICENSE) file. It was developed for educational purposes in the CSEN704/DMET706 course. Third-party services and open-source packages keep their own licenses:
- **Stripe**: the Stripe Checkout integration in this project is covered by the Apache 2.0 license; the `stripe` Node package is MIT licensed.
- **MIT**: React, React Router, Vite, Express, Mongoose, Socket.IO, Axios, jsPDF, PDFKit, Jest, Supertest, mongodb-memory-server, bcryptjs, jsonwebtoken, Multer, csv-parser, CORS, Nodemon and concurrently.
- **MIT-0**: Nodemailer.
- **BSD-2-Clause**: dotenv.
- **SIL Open Font License**: Inter Tight.
- **Google API Terms of Service**: Google Calendar API.
- **SSPL**: MongoDB Server.

## 🎨 Frontend Architecture
The client (`university-advising-system/client/src`) is organized so that look and behavior live in one place each:

- **One layout for every role**: `components/layout/AppShell.jsx` renders the sidebar, top bar, account menu and logout dialog. A small config per role (`components/layout/roles/`) supplies the navigation, page titles and back behavior.
- **Centralized styles**: `styles/tokens.css` defines colors, type, radius, shadow and spacing; `styles/components/` holds the shared buttons, tables, filter bar, filter drawer and dialogs. Each page or component keeps only its layout in a `<Name>.css` next to it.
- **Data-driven styles**: values that come from data are passed as CSS custom properties where possible.
- **Shared building blocks**: `Table`, `SearchBar`, `Filter`, `FilterDrawer` and `Modal` in `components/common/`.

See [docs/frontend/styling.md](docs/frontend/styling.md) for the conventions, [docs/frontend/page_map.md](docs/frontend/page_map.md) for every route with its components and services, and `agents/UI_UX_DESIGN_GUIDELINES.md` for the design rules.

## 📂 Project Structure
```text
.
├── AGENTS.md                   # Instructions for AI agents (no git commands, keep docs updated)
├── LICENSE                     # Apache License, Version 2.0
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

