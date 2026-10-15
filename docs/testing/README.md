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

### Test Matrix

| Feature | Test Script | Seed Required | Verification Goal |
| :--- | :--- | :--- | :--- |
| **Authentication** | `tests/login_test.js` | `seed_profiles.js` | Validates login, JWT issuance, and role-based profiles. |
| **Password Recovery**| `tests/password_recovery_test.js` | `seed_profiles.js` | Validates OTP generation, email trigger, and reset logic. |
| **Session Mgmt** | `tests/logout_test.js` | `seed_profiles.js` | Verifies semantic logout. |
| **User Profiles** | `tests/profile_test.js` | `seed_profiles.js` | Validates `/auth/me` and role-conditional data. |
| **Notifications** | `tests/notification_test.js` | `seed_profiles.js`, `seed_notifications.js` | Verifies fetching, marking as read, and scoping. |
| **Offerings** | `tests/offering_test.js` | `seed_profiles.js` | Tests offering creation, room conflict detection, and slotting. |
| **Email Service** | `tests/email_test.js` | `seed_profiles.js` | Verifies the SMTP/Console fallback for emails. |

### Example Execution:
```bash
node tests/notification_test.js
```

## Troubleshooting

- **Invalid JWT Token**: The tokens expire. Re-run `seed_profiles.js` and export the new tokens.
- **403 Forbidden**: Ensure the token you are using matches the role required by the endpoint (e.g., don't use `STUDENT_TOKEN` for an admin-only route).
- **404 Not Found**: Check that the server is running and that the API paths in the test scripts match the current implementation in `server/routes`.
- **Connection Refused**: Verify the server is running and the port in the test script matches your `.env` port.
