# Identity & Access Management

This section covers the logic for user accounts, authentication, identity management, and role-based access control.

## Related Files

### 1. Routes: `authRoutes.js`
Maps incoming HTTP requests to controller methods.
- `POST /login` $\rightarrow$ `authController.login` (Validates via `loginSchema`)
- `POST /forgot-password` $\rightarrow$ `authController.forgotPassword` (Validates via `forgotPasswordSchema`)
- `POST /reset-password` $\rightarrow$ `authController.resetPassword` (Validates via `resetPasswordSchema`)
- `POST /setup-password` $\rightarrow$ `authController.setupPassword` (Activation for new staff)
- `GET /me` $\rightarrow$ `authController.getCurrentUser` (Protected: returns role-conditional profile)
- `POST /logout` $\rightarrow$ `authController.logout` (Protected)
- **Generic User CRUD** (Protected):
    - `GET /` $\rightarrow$ `authController.getAll`
    - `GET /:id` $\rightarrow$ `authController.getById`
    - `POST /` $\rightarrow$ `authController.create`
    - `PUT /:id` $\rightarrow$ `authController.update`
    - `DELETE /:id` $\rightarrow$ `authController.remove`

### 2. Controller: `authController.js`
Orchestrates the request/response cycle for identity operations.
- `login(req, res, next)`
  - **Input**: `req.body { email, password }`
  - **Action**: Calls `authService.login`.
  - **Returns**: `200 OK` with JWT token and user profile.
- `setupPassword(req, res, next)`
  - **Input**: `req.body { email, token, newPassword }`
  - **Action**: 
    1. Hashes the provided token and checks against `RegisteredStaff` (invitation flow) or `User` (legacy flow).
    2. Validates token expiration.
    3. Hashes `newPassword` and sets `User.status` to `ACTIVE`.
    4. If new staff, creates both `User` (role: `ADVISOR`) and `Advisor` records.
  - **Returns**: `200 OK` on successful account activation.
- `forgotPassword(req, res, next)`
  - **Input**: `req.body { email }`
  - **Action**: Calls `authService.forgotPassword`.
  - **Returns**: `200 OK` with a generic message (prevents account enumeration).
- `resetPassword(req, res, next)`
  - **Input**: `req.body { email, token, newPassword }`
  - **Action**: Calls `authService.resetPassword` to verify OTP and update password.
  - **Returns**: `200 OK` on success.
- `getCurrentUser(req, res, next)`
  - **Action**: Uses `userProfileService.buildProfile(req.user.id)` to fetch a consolidated profile.
  - **Returns**: `200 OK` with a role-specific profile.

### 3. Services
#### `authService.js`
The core security logic.
- `async login(rawEmail, password)`
  - **Logic**: 
    1. Validates GUC email domain against the user's role (Staff vs Student).
    2. Verifies hashed password using `comparePassword`.
    3. Enforces `User.status === 'ACTIVE'`.
    4. If student, verifies `Student.enrollmentStatus === 'ACTIVE'`.
    5. Generates a JWT containing `id`, `email`, and `role`.
  - **Returns**: `{ token, user: profile }`.
- `async forgotPassword(rawEmail)`
  - **Logic**: 
    1. Verifies account exists and is active.
    2. Generates a 6-digit OTP $\rightarrow$ hashes it $\rightarrow$ stores in `User.passwordResetToken`.
    3. Sends OTP via `emailService`.
  - **Returns**: `{ sent: boolean }` (silently).
- `async resetPassword({ email, token, newPassword })`
  - **Logic**: 
    1. Verifies OTP exists and is not expired.
    2. Validates OTP using `comparePassword`.
    3. Hashes and stores `newPassword`, then clears the reset token.
  - **Returns**: `{ email }`.

#### `userProfileService.js`
Consolidates data from multiple models into a single profile object.
- `async buildProfile(userId)`
  - **Logic**: 
    1. Fetches basic `User` data.
    2. If role is `STUDENT`, fetches the corresponding `Student` record and populates the assigned `Advisor`.
    3. Computes `scheduleStatus` by checking the latest `ProcessedSchedule`.
  - **Returns**: A profile object (lowercase role, advisor details for students, etc.).

### 4. Models
- **`User.js`**: Core identity schema.
  - **Key Fields**: `email` (unique), `password` (hidden), `role` (`STUDENT`, `ADVISOR`, `COORDINATOR`, `ADMINISTRATOR`), `status` (`ACTIVE`, `INACTIVE`), `passwordResetToken` (hashed OTP).
- **`RegisteredStaff.js`**: Registry for staff invited to the system.
  - **Key Fields**: `email`, `setupInvitationTokenHash` (hashed activation token), `setupInvitationExpiresAt`.

### 5. Middleware & Validators
- **`authMiddleware.js`**: Verifies the JWT from the `Authorization` header, loads the user and answers 401 if the account no longer exists or is not `ACTIVE`, then attaches the decoded token to `req.user`.
- **`authValidator.js`**: Defines `loginSchema`, `forgotPasswordSchema`, and `resetPasswordSchema` (requires 6-digit OTP and minimum password length).
- **`password.js`**: Provides `hashPassword` and `comparePassword` (bcrypt).
- **`otp.js`**: Generates a cryptographically secure 6-digit numeric string.

## Functionality Summary
This system implements a "Closed-Loop" identity model:
- **No Self-Registration**: Accounts are provisioned via `RegisteredStaff` invitations or admin creation.
- **Strict Domain Validation**: Users must use a valid GUC email matching their assigned role.
- **Secure Password Recovery**: Uses time-limited (10 min), single-use, hashed OTPs delivered via email.
- **Role-Based Profiles**: The profile logic dynamically expands the data returned based on whether the user is a student or staff member.
