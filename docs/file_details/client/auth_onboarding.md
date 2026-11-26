# Authentication & User Onboarding

This section covers the frontend logic for accessing the system, identity verification, and user session management.

## Related Files

### 1. Routes: `AppRoutes.jsx`
Defines the application's navigation graph and access guards.
- `/login` $\rightarrow$ `LoginPage`
- `/forgot-password` $\rightarrow$ `ForgotPasswordPage`
- `/reset-password` $\rightarrow$ `ResetPasswordPage`
- `/setup-password` $\rightarrow$ `SetupPasswordPage` (Activation for new advisors)
- **Guard**: `ProtectedRoute` wraps all internal pages to ensure the user is authenticated.
- **Guard**: `RoleRoute` wraps specific blocks (e.g., `/student/*`, `/advisor/*`) to ensure the user has the correct role.

### 2. Pages & Components
- **`LoginPage.jsx` / `LoginForm.jsx`**: The entry view that handles the submission of credentials and triggers the `login` method from `AuthContext`.
- **`ForgotPasswordPage.jsx` / `ForgotPasswordForm.jsx`**: Interface for requesting a password reset OTP.
- **`ResetPasswordPage.jsx` / `ResetPasswordForm.jsx`**: Interface for submitting the OTP and setting a new password.
  - Client validation mirrors `server/validators/authValidator.js` (`resetPasswordSchema`) with identical messages: GUC email (trimmed and lowercased first), 6-digit reset code, password of at least 6 characters (`MIN_PASSWORD_LENGTH`), plus a client-only "confirm password" match. If the server rule changes, update the constants at the top of `ResetPasswordForm.jsx` too.
  - Each error shows under its own field (`.fieldError` in `AuthPage.module.css`, 12px danger text) and clears when that field is edited. Server `errors.{email, token, newPassword}` map to the email, code and password fields; wrong, invalid or expired reset codes (400/401) show under the code field. Only network or server failures use the general error box above the button.
- **`SetupPasswordPage.jsx`**: Activation page for newly invited staff to set their first password.

### 3. State Management: `AuthContext.jsx` & `useAuth.js`
- **`AuthProvider`**: 
  - **`user` State**: Stores the current authenticated user object (including role and student details).
  - **`loading` State**: Prevents UI flicker by tracking if the initial token check is complete.
  - **`useEffect`**: On mount, checks `localStorage` for a token and calls `authService.getCurrentUser()` to restore the session.
- **`login(email, password)`**: Calls `authService`, saves the JWT to `localStorage`, and updates the `user` state.
- **`logout()`**: Clears `localStorage` and resets the `user` state to `null`.
- **`useAuth()`**: Custom hook providing easy access to `user`, `login`, and `logout` across any component.

### 4. Services
- **`authService.js`**: Abstraction over the API.
  - `login(email, password)` $\rightarrow$ `POST /auth/login`
  - `getCurrentUser()` $\rightarrow$ `GET /auth/me`
  - `forgotPassword(email)` $\rightarrow$ `POST /auth/forgot-password`
  - `resetPassword(token, password)` $\rightarrow$ `POST /auth/reset-password`
- **`authStorage.js`**: Utility for reading/writing the JWT and user data (per-tab `sessionStorage`, moving any legacy `localStorage` copy over). `clearAuthSession` also clears saved list filters (`clearListState`).

## Functionality
Manages the entry point of the application:
- **Login Flow**: Capturing credentials, obtaining a JWT, and initializing the global user state.
- **Session Persistence**: Using `AuthContext` to maintain the user's logged-in state across page refreshes.
- **Account Activation**: Providing a specialized flow for new staff members to activate their accounts.
- **Password Recovery**: Multi-page UI flow for requesting and submitting password resets.
- **Route Guarding**: Using `ProtectedRoute` and `RoleRoute` to prevent unauthorized access.
