# Authentication API

Handles user authentication, JWT lifecycle, account activation, and password recovery.

## General Information
- **Base URL**: `/api/auth`
- **Auth Header**: Most endpoints are public. Protected endpoints require `Authorization: Bearer <token>`.
- **Response Format**: All responses follow the standard format: `{ "success": boolean, "data": any, "message": string }`.

---

## Endpoints

### 1. `POST /login`
Authenticates a user and returns a JWT token and a role-conditional profile.
- **Request Body**:
  ```json
  {
    "email": "user@guc.edu.eg",
    "password": "YourPassword123"
  }
  ```
- **Response**:
  - **Status**: `200 OK`
  - **Body**:
    ```json
    {
      "success": true,
      "data": {
        "token": "eyJhbGci...",
        "user": {
          "id": "USER_ID",
          "name": "Full Name",
          "email": "user@guc.edu.eg",
          "role": "student | advisor | coordinator | administrator",
          "studentId": "XX-XXXX", // Only for students
          "major": "CS | DMET",   // Only for students
          "advisor": { "name": "...", "email": "..." } // Only for students
        }
      },
      "message": "Login successful"
    }
    ```
- **Error Codes**:
  - `400 Bad Request`: Missing email or password.
  - `401 Unauthorized`: Invalid email or password, or email domain doesn't match role.
  - `403 Forbidden`: Account is deactivated (User or Student status is not `ACTIVE`).

### 2. `POST /setup-password`
Activates a new advisor account via a university invitation token.
- **Request Body**:
  ```json
  {
    "email": "staff@guc.edu.eg",
    "token": "INVITATION_TOKEN",
    "newPassword": "SecurePassword123"
  }
  ```
- **Response**:
  - **Status**: `200 OK`
  - **Body**:
    ```json
    {
      "success": true,
      "data": { "email": "staff@guc.edu.eg" },
      "message": "Password set successfully. Your account is now active."
    }
    ```
- **Error Codes**:
  - `400 Bad Request`: Invalid/expired token, password too short, or missing fields.
  - `409 Conflict`: An account with this email already exists.

### 3. `POST /forgot-password`
Initiates password recovery by emailing a 6-digit OTP.
- **Request Body**:
  ```json
  { "email": "user@guc.edu.eg" }
  ```
- **Response**:
  - **Status**: `200 OK`
  - **Body**:
    ```json
    {
      "success": true,
      "data": {},
      "message": "If an account with that email exists, a password reset code has been sent."
    }
    ```
- **Behavior**:
  - The response is **identical** regardless of whether the email exists (prevents account enumeration).
  - An OTP is emailed only if the account exists and is `ACTIVE`.
  - The OTP is valid for **10 minutes**.

### 4. `POST /reset-password`
Completes password reset using the OTP.
- **Request Body**:
  ```json
  {
    "email": "user@guc.edu.eg",
    "token": "123456",
    "newPassword": "NewSecurePassword123"
  }
  ```
- **Response**:
  - **Status**: `200 OK`
  - **Body**:
    ```json
    {
      "success": true,
      "data": { "email": "user@guc.edu.eg" },
      "message": "Password reset successfully"
    }
    ```
- **Error Codes**:
  - `400 Bad Request`: Missing fields, invalid email/OTP format, or expired token.
  - `401 Unauthorized`: Incorrect reset code.

### 5. `GET /me`
Returns the current authenticated user's profile.
- **Auth**: Required (JWT)
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { "user": { ...profile } }, "message": "Current user fetched" }`

### 6. `POST /logout`
Semantic logout (stateless JWT).
- **Auth**: Required (JWT)
- **Response**: `200 OK`

## Profile and user accounts

### `GET /api/profile/me` (Req. 4)
The logged-in user's own profile, built by `userProfileService.buildProfile` (the same payload as `GET /api/auth/me` and the login response). There is no id parameter, so a user can only read their own profile.
- **Response**: `200 OK` `{ "data": { "user": { "id", "name", "email", "role" (lower case), "accountStatus", "memberSince", ... } } }`; students also receive their academic fields and advisor. The student fields include `advisingReason`; the student sidebar shows Graduation Plan only when `currentSemester` is 9 or more or `advisingReason` is `Graduation`.
- **Errors**: `404` when the user no longer exists.

### `GET /api/users` (ADMINISTRATOR, Req. 10)
Every account with `fullName`, `email`, `role` and `status` (used by the administrator's Users page). `403` for other roles.

### `PUT /api/users/status` (ADMINISTRATOR, Req. 10)
Activates or deactivates an account.
- **Body**: `{ "id": "<user _id>", "status": "ACTIVE" | "INACTIVE" }`.
- **Effect**: a deactivated user cannot log in and every token they hold stops working immediately (see the next section).
- **Students**: for a `STUDENT` user the same value is also written to `Student.enrollmentStatus`, which the student details pages (administrator, coordinator, advisor) display and login checks. Both fields always change together, so a deactivated student shows as Inactive everywhere and reactivation restores login.
- **Response**: `200 OK` with the updated user. **Errors**: `400` missing fields or invalid status; `404` unknown user; `403` for other roles.

## Account status on every request

Every protected route answers `401` (`Account is deactivated or no longer exists`) when the token's user is deleted or its `status` is not `ACTIVE`, even if the token itself is still valid.
