# Authentication & User Management
This section covers the logic for user accounts, authentication, and identity management.

## Related Files

### 1. Routes: `authRoutes.js`
Maps incoming HTTP requests to controller methods.
- `POST /login` $\rightarrow$ `authController.login` (Validates via `loginSchema`)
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

### 4. Model: `User.js` (Mongoose Schema)
- **Fields**: 
  - `fullName` (String), `email` (String, unique), `password` (String, hidden), `role` (Enum: STUDENT, ADVISOR, COORDINATOR, ADMINISTRATOR), `status` (Enum: ACTIVE, INACTIVE), `setupToken` (Hidden).
- **Timestamps**: Enabled (`createdAt`, `updatedAt`).

### 5. Middleware & Validators
- `authMiddleware.js`: Verifies JWT in the `Authorization` header.
- `authValidators.js`: Exports `loginSchema` to ensure `email` and `password` are present.

## Functionality
Handles the entire identity lifecycle:
- **Registration & Login**: Validating credentials and issuing JWT tokens.
- **Password Management**: Handling "Forgot Password" and "Reset Password" flows via OTP.
- **Profile Management**: Updating user personal information and roles.
- **Access Control**: Ensuring only authenticated users can reach protected endpoints via the `authMiddleware`.
