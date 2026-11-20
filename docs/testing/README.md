# Testing Guide

This document describes how to verify the functionality of the University Advising System using standalone test scripts and seeding utilities.

## Overview

The system includes a suite of verification tests written in native Node.js. These tests use the `http` and `assert` modules to validate the API endpoints against the project requirements.

## Prerequisites

1.  **Server Running**: The backend server must be active and listening on `http://localhost:5000` (or the port specified in `.env`).
2.  **Database**: MongoDB must be running and accessible.
3.  **Environment**: A `.env` file must exist in `university-advising-system/server/` containing:
    - `MONGO_URI`: Connection string for MongoDB.
    - `JWT_SECRET`: Secret key used for signing tokens.

## Data Seeding (Preparing the Environment)

Most tests require specific data (users, notifications, transcripts) to be present in the database. These are handled by seeding scripts.

**Location**: `university-advising-system/server/seed/helping-scripts/`

### Available Seed Scripts:
- `seed_profiles.js`: Creates test students and advisors and generates JWT tokens. **Run this first.**
- `seed_notifications.js`: Populates test notifications for seeded users.
- `seed_transcripts.js`: Generates a set of `AcademicRecord` entries for transcript testing.
- `seed_wallet.js`: Initializes test wallets and transactions.
- `seed_testing_student.js`: Creates a specific student persona for edge-case testing.
- `reset_advising_reminder_demo.js`: Resets the advising-deadline reminder demo (open advising workflow, delivery pointers, notifications) so it can be re-fired.

### How to Seed:
Run the scripts using Node.js:
```bash
node university-advising-system/server/seed/helping-scripts/seed_profiles.js
node university-advising-system/server/seed/helping-scripts/seed_notifications.js
node university-advising-system/server/seed/helping-scripts/seed_transcripts.js
node university-advising-system/server/seed/helping-scripts/seed_wallet.js
```

**Crucial**: `seed_profiles.js` prints `STUDENT_TOKEN` and `ADVISOR_TOKEN` to the console. You must export these to your environment for the tests to authenticate:
```bash
export STUDENT_TOKEN="your_token_here"
export ADVISOR_TOKEN="your_token_here"
```

## Running the Tests

Tests are located in the `tests/` folder at the root of the project.

### Calendar Sync (Req. 116) specifics

`tests/calendar_test.js` has two halves:
- **Part A** (no server, no database): builds recurring events and the `.ics` file directly from `server/services/calendarService.js`. It proves the teaching-period `RRULE`, the university-timezone conversion, and that each event carries the course code/name, slot type, time, room and instructor.
- **Part B** (server required): checks the HTTP contract — `401` without a JWT, `403` for staff, the status payload, the OAuth consent URL (`503` when `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are unset), rejection of unsupported providers and forged OAuth state, sync refusal without a connection, and the `.ics` download headers.

A real Google sync requires valid OAuth credentials and a connected account; without them the sync endpoint correctly answers `409`. The configuration variables are listed in [`docs/api/calendar.md`](../api/calendar.md).

### Probation warnings (Req. 118) specifics

`tests/probation_warning_test.js` has two halves:

- **Part A** (no server, no database): checks `parseTermOrdinal` / `termNameFromOrdinal` (consecutive terms differ by exactly 1), the consecutive-streak walk (good-standing term and ledger gaps break the streak, three terms keep the original streak start), per-streak de-duplication, plus the exact notification and email wording rendered by `emailService.render` — no mail is sent.
- **Part B** (server required): checks `401` without a JWT, the dry-run evaluation of the active term (must not stamp), dry-run idempotency, `404` for an unknown term, and `GET /api/probation/status`. Export `COORDINATOR_TOKEN` before running it.

The real end-of-term evaluation runs automatically from the server scheduler once a term's `termEnd` passes. For a manual demo, `POST /api/probation/evaluate { "term": "Winter 2026" }` as a coordinator: the seeded `sara.hassan@student.guc.edu.eg` already has a `Summer 2026` probation entry, so the warning fires on the first real run and does not repeat on re-runs.

To run the demo more than once, reset the evaluation (reverts the `Winter 2026` ledger entry, the warning stamp and the `PROBATION_WARNING` notification for Sara, and clears the term stamp):

```bash
node university-advising-system/server/seed/helping-scripts/reset_probation_demo.js
node university-advising-system/server/seed/helping-scripts/reset_probation_demo.js --term "Winter 2026" --email sara.hassan@student.guc.edu.eg
```

To print the exact email without sending it, add `--show-email` to Part A:

```bash
node tests/probation_warning_test.js --show-email
```

### Advising deadline reminders (Req. 121) specifics

`tests/advising_reminder_test.js` has two halves:

- **Part A** (no server, no database): checks the reminder due math (`isReminderDue` — a deadline inside the lead window before the advising deadline is due, beyond it or already passed is not), the open-schedule state (`isScheduleOpen` — advising workflows that remain open vs a finalized `Processed` schedule), the per-channel, per-term de-duplication pointers, the notification copy (`ADVISOR_DEADLINE_REMINDER / REMINDER`) and the rendered email copy (`ADVISOR_DEADLINE_REMINDER`) — no mail is sent.

- **Part B** (server required): checks the HTTP contract of `POST /api/schedules/reminders/evaluate` — unauthenticated reminder evaluation is rejected (`401`), a dry run against a known term returns the evaluation summary (`200` with `dryRun: true` and the resolved term), and an unknown term returns `404`. Export `COORDINATOR_TOKEN` before running it.

The scheduler itself (`server/services/advisingReminderService.js`) sweeps terms whose advising deadline is within the reminder lead window (`ADVISING_DEADLINE_REMINDER_LEAD_DAYS`, default 7 days) ahead of the current time, and delivers the reminder as a mail + in-app notification pair for every active advising student whose assigned schedule remains open.

After seeding, the requirement is testable exactly like the Req. 118 probation warning: the seeded advising student (`sara.hassan@student.guc.edu.eg`) owns the open advising workflow (`workflowStatus: "Draft"`), and the seeded `ACTIVE` term (`Winter 2026`) carries an advising deadline (`2026-11-18`) inside the reminder lead window. Shortly after the server boots, the scheduler therefore sends the `ADVISOR_DEADLINE_REMINDER` mail + notification pair automatically (kickoff ~30 seconds after launch).

To re-run the demo without re-seeding, reset the reminder state first:

```bash
node university-advising-system/server/seed/helping-scripts/reset_advising_reminder_demo.js
node university-advising-system/server/seed/helping-scripts/reset_advising_reminder_demo.js --term "Winter 2026" --email sara.hassan@student.guc.edu.eg
```

Then re-run `POST /api/schedules/reminders/evaluate { "term": "Winter 2026" }` (or reboot the server) to send the reminder again.

### Test Matrix

| Feature | Test Script | Seed Required | Verification Goal |
| :--- | :--- | :--- | :--- |
| **Authentication** | `tests/login_test.js` | `seed_profiles.js` | Validates login, JWT issuance, and role-based profiles. |
| **Password Recovery**| `tests/password_recovery_test.js` | `seed_profiles.js` | Validates OTP generation, email trigger, and reset logic. |
| **Session Mgmt** | `tests/logout_test.js` | `seed_profiles.js` | Verifies semantic logout. |
| **User Profiles** | `tests/profile_test.js` | `seed_profiles.js` | Validates `/auth/me` and role-conditional data. |
| **Notifications** | `tests/notification_test.js` | `seed_profiles.js`, `seed_notifications.js` | Verifies fetching, marking as read, and scoping. |
| **Notification Events (Reqs 117 / 119 / 120 / 121)** | `tests/notification_events_test.js` | `seed_profiles.js` (HTTP part only) | Verifies every student, advisor and coordinator notification template (assignment, advisee submission/withdrawal, graduation-plan/exit-exam/mandatory-removal/extra-hours action requests, financial reversal, advising-deadline reminder), plus the `type` / `since` / `limit` filters and `unreadCount`. |
| **Notification Realtime (Req. 117)** | `server/tests/notificationRealtime.test.js` (Jest) | `seed_profiles.js` | Verifies audience gating (normal vs advising), per-user scoping, and Socket.IO JWT auth + room isolation. |
| **Offerings** | `tests/offering_test.js` | `seed_profiles.js` | Tests offering creation, room conflict detection, and slotting. |
| **Calendar Sync** | `tests/calendar_test.js` | `seed_profiles.js` (HTTP part only) | Verifies recurring-event generation, the `.ics` export, OAuth state rejection, and that no calendar password is ever requested. |
| **Email Service** | `tests/email_test.js` | `seed_profiles.js` | Verifies the SMTP/Console fallback for emails. |
| **Probation Warnings (Req. 118)** | `tests/probation_warning_test.js` | `seed_profiles.js` (HTTP part only) | Verifies term ordinals, consecutive-streak math, per-streak de-duplication, email/notification wording, and the idempotent `dryRun` evaluation. |
| **Advising Deadline Reminders (Req. 121)** | `tests/advising_reminder_test.js` | `seed_profiles.js` (HTTP part only) | Verifies the reminder due math, open-schedule state, per-channel de-duplication, notification and email wording, and the `POST /api/schedules/reminders/evaluate` dry-run contract. |

### Example Execution:
```bash
node tests/notification_test.js
node tests/notification_events_test.js          # Part A needs no server; Part B needs STUDENT_TOKEN
node tests/probation_warning_test.js            # Part A needs no server; Part B needs COORDINATOR_TOKEN
node tests/advising_reminder_test.js           # Part A needs no server; Part B needs COORDINATOR_TOKEN
```

Run the realtime suite from the server workspace:

```bash
cd university-advising-system/server
npx jest tests/notificationRealtime.test.js --detectOpenHandles --forceExit
```

> Req. 117 delivery requires `socket.io` (server) and `socket.io-client` (client). If they are not installed the suite skips the Socket.IO block and the API still boots (the dependency is required lazily).

## Troubleshooting

- **Invalid JWT Token**: The tokens expire. Re-run `seed_profiles.js` and export the new tokens.
- **403 Forbidden**: Ensure the token you are using matches the role required by the endpoint (e.g., don't use `STUDENT_TOKEN` for an admin-only route).
- **404 Not Found**: Check that the server is running and that the API paths in the test scripts match the current implementation in `server/routes`.
- **Connection Refused**: Verify the server is running and the port in the test script matches your `.env` port.
