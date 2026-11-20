# University Advising System

An enterprise-grade academic advising and course scheduling platform designed to streamline the interaction between students, advisors, and administrators in higher education institutions.

## 🎯 Motivation
Managing academic schedules and degree audits manually is error-prone and time-consuming. This project aims to automate the scheduling process—particularly for "Normal" students via template-based assignment—and provide a structured approval pipeline for "Advising" students. By integrating a virtual wallet for extra-hours payments and a robust audit trail, the system ensures transparency and efficiency in academic administration.

## 🚀 Features
- **Student Portal**: 
    - Automated weekly schedule visualization and registered course tracking.
    - Slot swap requests and change petitions.
    - Real-time graduation progress auditing and transcript generation (JSON/PDF).
    - Digital wallet for managing extra-hours payments and fee history.
    - Google Calendar synchronization over OAuth (recurring weekly class events) plus `.ics` export.
    - Live notifications over Socket.IO for swaps, schedule review/processing, slot-change and extra-hours decisions, payments, deferrals, refunds, graduation plans and exit exams.
- **Advisor Workspace**: 
    - Comprehensive advisee roster with workflow status tracking.
    - Live notifications when an advising student is assigned, or when an assigned student submits or withdraws a slot-change request.
    - Email + in-app reminders (advising-deadline reminders) before the advising deadline for assigned schedules that remain open (Req. 121).
    - Interactive schedule builder with real-time conflict detection.
    - Approval queues for course removals and graduation plans.
- **Coordinator Dashboard**: 
    - Advisor-student assignment management.
    - Department-wide financial records and extra-hours approval flow.
    - Live notifications when a graduation plan is submitted or an exit-exam, mandatory-removal, extra-hours or financial-reversal request needs action.
    - Email + in-app advising-deadline reminders before the advising deadline for assigned schedules that remain open (Req. 121).
    - System-wide activity history for auditing.
- **Administrator Console**: 
    - Academic term lifecycle management (start/end dates, deadlines).
    - Master course catalog configuration with bulk CSV import.
    - User account provisioning and role management.

## 🛠 Tech Stack
- **Frontend**: React 18, Vite 5, React Router 6, Axios, Socket.IO Client, React Context API (State Management). Plain CSS organized around shared design tokens (see [Frontend Architecture](#-frontend-architecture)).
- **Backend**: Node.js, Express.js, Socket.IO, JWT (Authentication), Multer (CSV Uploads).
- **Database**: MongoDB (Mongoose ODM).
- **Utilities**: Bcrypt (Password Hashing), JSON Web Tokens, PDFKit (Transcript generation).

## 🎨 Frontend Architecture
The client (`university-advising-system/client/src`) is organized so that look and behavior live in one place each:

- **One layout for every role**: `components/layout/AppShell.jsx` renders the sidebar, top bar, account menu and logout dialog. A small config per role (`components/layout/roles/`) supplies the navigation, page titles and back behavior.
- **Centralized styles**: `styles/tokens.css` defines colors, type, radius, shadow and spacing; `styles/components/` holds the shared buttons, tables, filter bar, filter drawer and dialogs. Each page or component keeps only its layout in a `<Name>.css` next to it.
- **No inline styles**: values that come from data are passed as CSS custom properties.
- **Shared building blocks**: `Table`, `SearchBar`, `Filter`, `FilterDrawer` and `Modal` in `components/common/`.

See [docs/frontend/styling.md](docs/frontend/styling.md) for the conventions, [docs/frontend/page_map.md](docs/frontend/page_map.md) for every route with its components and services, and `university-advising-system/UI_UX_DESIGN_GUIDELINES.md` for the design rules.

## 📂 Project Structure
```text
.
├── docs/                       # Comprehensive Technical Documentation
│   ├── api/                    # Detailed REST API specifications
│   ├── file_details/           # Deep dive into client and server logic
│   ├── file_structure/         # Visual maps of the codebase
│   ├── frontend/               # Page map and styling conventions
│   └── testing/                # Verification and seeding guides
└── university-advising-system/ # Main Application Root
    ├── client/                 # React frontend (Vite)
    │   └── src/                # components, pages, routes, services, styles, context, hooks, utils
    ├── server/                 # Node.js/Express backend API
    ├── testing/                # Jest tests, test master workbook, bug and status reports
    ├── UI_UX_DESIGN_GUIDELINES.md  # Design system and UX rules
    └── refactor-reference/     # Screenshots and tooling used to verify the frontend refactor
```

## ⚙️ Installation & Setup

### Prerequisites
- Node.js (v16+ recommended)
- MongoDB instance (local or Atlas)

### Setup Steps
1. **Clone the repository** and navigate to the root.
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Configure Environment**:
   Create a `.env` file in `university-advising-system/server/` with the following:
   ```env
   PORT=5000
   MONGO_URI=your_mongodb_connection_string
   JWT_SECRET=your_secure_random_secret
   ```
   Optional third-party calendar sync: add a Google OAuth 2.0 Web client and the matching redirect URI.
   ```env
   GOOGLE_CLIENT_ID=your_google_oauth_client_id
   GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
   GOOGLE_REDIRECT_URI=http://localhost:5173/student/calendar/callback
   UNIVERSITY_TIMEZONE=Africa/Cairo
   ```
4. **Seed demo data** (optional, from the repository root; it empties the collections it seeds before inserting, so do not run it against data you want to keep; accounts are listed in `docs/testing/SEED_DATA_SUMMARY.md`):
   ```bash
   npm run seed
   ```
5. **Run the application** (API on port 5000, client on port 5173):
   ```bash
   npm run dev
   ```
   Build the client for production with `npm run build`.

## 🧪 Testing & Verification
All backend tests are in `university-advising-system/testing/` (Jest). They run against an in-memory MongoDB seeded with `server/seed/seed.js`, so no real data is touched and no `.env` values are needed.
```bash
npm --prefix university-advising-system/server run test
```
`university-advising-system/testing/TEST_MASTER.xlsx` lists every test case with the accounts and data to use, and `testing/BUG_REPORT.md` lists the backend bugs the tests found. See `docs/testing/README.md` for the full guide.

## 📖 API Reference
Full API documentation, including endpoint signatures and request/response schemas, is available in the `docs/api/` directory.

## 🤝 Contributing
1. Fork the project.
2. Create your feature branch (`git checkout -b feature/AmazingFeature`).
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`).
4. Push to the branch (`git push origin feature/AmazingFeature`).
5. Open a Pull Request.

## 📜 License
This project is developed for educational purposes as part of the DMET 706 course.
