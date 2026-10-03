# Authentication & User Management
This section covers the logic for user accounts, authentication, and identity management.

## Related Files

### 1. Routes: `authRoutes.js`
Maps incoming HTTP requests to controller methods.
- `POST /login` $\rightarrow$ `authController.login` (Validates via `loginSchema`)
- `POST /forgot-password` $\rightarrow$ `authController.forgotPassword` (Validates via `forgotPasswordSchema`)
- `POST /reset-password` $\rightarrow$ `authController.resetPassword` (Validates via `resetPasswordSchema`)
- `POST /setup-password` $\rightarrow$ `authController.setupPassword`
- `GET /` $\rightarrow$ `authController.getAll` (Protected)
- `GET /:id` $\rightarrow$ `authController.getById` (Protected)
- `POST /` $\rightarrow$ `authController.create` (Protected)
- `PUT /:id` $\rightarrow$ `authController.update` (Protected)
- `DELETE /:id` $\rightarrow$ `authController.remove` (Protected)

### 2. Controller: `authController.js`
Handles the request/response cycle.
- `login(req, res, next)`
  - **Input**: `req.body { email, password }`
  - **Action**: Calls `authService.login`
  - **Returns**: `200 OK` with JWT token and user profile on success.
- `setupPassword(req, res, next)`
  - **Input**: `req.body { email, token, newPassword }`
  - **Action**: Validates activation token, hashes password, and sets user status to `ACTIVE`.
  - **Returns**: `200 OK` on successful account activation.
- `forgotPassword(req, res, next)`
  - **Input**: `req.body { email }`
  - **Action**: Calls `authService.forgotPassword` to generate an OTP and email it.
  - **Returns**: `200 OK` with a generic message, **identical** whether or not the email exists (prevents account enumeration).
- `resetPassword(req, res, next)`
  - **Input**: `req.body { email, token, newPassword }`
  - **Action**: Calls `authService.resetPassword` to verify the OTP and update the password.
  - **Returns**: `200 OK` with `{ email }` on success; `400 Bad Request` (`"Invalid or expired reset code"`) on any failure.
- `getAll`, `getById`, `create`, `update`, `remove`
  - **Standard CRUD**: Generic handlers for user management (Protected).

### 3. Service: `authService.js`
Contains the core business logic.
- `async login(rawEmail, password)`
  - **Input**: `(string, string)`
  - **Logic**: 
    1. Trims and lowercases email.
    2. Validates domain against role (Staff vs Student).
    3. Verifies password using `comparePassword`.
    4. Checks `User.status === 'ACTIVE'`.
    5. For students, verifies `Student.enrollmentStatus === 'ACTIVE'`.
    6. Generates a JWT token containing `id`, `email`, and `role`.
  - **Returns**: `{ token, user: { id, name, email, role } }`
  - **Throws**: `httpError` (400, 401, or 403) based on failure reason.
- `async forgotPassword(rawEmail)` *(Req 2.0)*
  - **Input**: `(string)`
  - **Logic**:
    1. Trims and lowercases email.
    2. Looks up the user. If the user does not exist **or** is inactive, returns `{ sent: false }` silently — no email, no leak.
    3. Generates a 6-digit OTP via `generateOtp(6)`.
    4. Hashes it with `hashPassword` and stores it on `passwordResetToken`, with `passwordResetExpires = now + 10 minutes`.
    5. Calls `emailService.execute({ template: 'PASSWORD_RESET_OTP', ... })`.
  - **Returns**: `{ sent: boolean }`
  - **Constants**: `RESET_OTP_LENGTH = 6`, `RESET_OTP_TTL_MS = 10 * 60 * 1000`.

- `async resetPassword({ email, token, newPassword })` *(Req 2.0)*
  - **Input**: `({ string, string, string })`
  - **Logic**:
    1. Trims and lowercases email; trims OTP.
    2. Loads the user with `+passwordResetToken +passwordResetExpires`.
    3. If the user has no token or the token is expired → throws `400 "Invalid or expired reset code"`.
    4. Verifies the OTP with `comparePassword`.
    5. Hashes and stores `newPassword`.
    6. Clears `passwordResetToken` and `passwordResetExpires` (OTP is single-use).
  - **Returns**: `{ email }`
  - **Throws**: `httpError(400, 'Invalid or expired reset code')` for all failure modes (unknown email, missing/expired token, wrong OTP).

### 4. Model: `User.js` (Mongoose Schema)
- **Fields**: 
  - `fullName` (String), `email` (String, unique, lowercase), `password` (String, hidden, `select: false`), `role` (Enum: STUDENT, ADVISOR, COORDINATOR, ADMINISTRATOR), `status` (Enum: ACTIVE, INACTIVE).
  - `setupToken` (String, hidden), `setupTokenExpires` (Date, hidden) — used by the advisor-invitation flow.
  - `passwordResetToken` (String, hidden) — **bcrypt hash** of the current reset OTP.
  - `passwordResetExpires` (Date, hidden) — when the current reset OTP stops being valid.
  - `registeredStaff` (ObjectId, ref: RegisteredStaff) — links a `User` to the university staff registry.
- **Timestamps**: Enabled (`createdAt`, `updatedAt`).

### 5. Middleware & Validators
- `authMiddleware.js`: Verifies JWT in the `Authorization` header.
- `authValidators.js`: Exports `MIN_PASSWORD_LENGTH`, `loginSchema`, `forgotPasswordSchema`, and `resetPasswordSchema`.
  - `loginSchema` — requires a valid GUC email and a password of at least `MIN_PASSWORD_LENGTH` (6) characters.
  - `forgotPasswordSchema` — requires a valid GUC email.
  - `resetPasswordSchema` — requires a valid GUC email, a 6-digit `token`, and a `newPassword` of at least 6 characters.
  - All schemas share a single `passwordError` helper so the password rule lives in one place.

## Functionality
Handles the entire identity lifecycle:
- **Login**: Validating credentials, enforcing role/domain and active-account rules, and issuing JWT tokens. There is no self-service sign-up; accounts are provisioned externally.
- **Password Management**: Handling "Forgot Password" and "Reset Password" flows via a 6-digit OTP emailed to the user's GUC address. The OTP is valid for 10 minutes and is single-use.
 - **Profile Management**: Updating user personal information and roles.
 - **Access Control**: Ensuring only authenticated users can reach protected endpoints via the `authMiddleware`.
