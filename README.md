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
- **Frontend**: React.js, Vite, Axios, Socket.IO Client, React Context API (State Management).
- **Backend**: Node.js, Express.js, Socket.IO, JWT (Authentication), Multer (CSV Uploads).
- **Database**: MongoDB (Mongoose ODM).
- **Utilities**: Bcrypt (Password Hashing), JSON Web Tokens, PDFKit (Transcript generation).

## 📂 Project Structure
```text
.
├── docs/                       # Comprehensive Technical Documentation
│   ├── api/                    # Detailed REST API specifications
│   ├── file_details/           # Deep dive into client and server logic
│   ├── file_structure/         # Visual maps of the codebase
│   ├── frontend/              # Page maps and UI architecture
│   └── testing/                # Verification and seeding guides
└── university-advising-system/ # Main Application Root
    ├── client/                 # React frontend application
    └── server/                 # Node.js/Express backend API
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
4. **Run the application**:
   ```bash
   npm run dev
   ```

## 🧪 Testing & Verification
The system includes a standalone test suite to verify core requirements.
1. **Seed the database**:
   ```bash
   node university-advising-system/server/seed/helping-scripts/seed_profiles.js
   ```
2. **Export tokens** provided in the console output.
3. **Run a test script**:
   ```bash
   node tests/notification_test.js
   ```
For a full list of tests, refer to `docs/testing/README.md`.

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
