# Authentication & User Onboarding
This section covers the frontend logic for accessing the system, identity verification, and user session management.

## Related Files

### 1. Routes: `AppRoutes.jsx`
Defines the application's navigation graph and access guards.
- `/login` $\rightarrow$ `LoginPage`
- `/forgot-password` $\rightarrow$ `ForgotPasswordPage`
- `/reset-password` $\rightarrow$ `ResetPasswordPage`
- **Guard**: `ProtectedRoute` wraps all internal pages to ensure the user is authenticated.
- **Guard**: `RoleRoute` wraps specific blocks (e.g., `/student/*`, `/advisor/*`) to ensure the user has the correct role.

### 2. Pages & Components
- **`LoginPage.jsx`**: The entry view that renders the `LoginForm`.
- **`LoginForm.jsx`**: Handles the submission of email/password and triggers the `login` method from `AuthContext`.
- **`ForgotPasswordPage.jsx` / `ResetPasswordPage.jsx`**: UI flows for account recovery.

### 3. State Management: `AuthContext.jsx` & `useAuth.js`
- **`AuthProvider`**: 
  - **`user` State**: Stores the current authenticated user object.
  - **`loading` State**: Prevents flicker by tracking if the initial token check is complete.
  - **`useEffect`**: On mount, checks `localStorage` for a token and calls `authService.getCurrentUser()` to restore the session.
- **`login(email, password)`**: Calls `authService`, saves the JWT to `localStorage`, and updates the `user` state.
- **`logout()`**: Clears `localStorage` and resets the `user` state to `null`.
- **`useAuth()`**: Custom hook providing easy access to `user`, `login`, and `logout` across any component.

### 4. Service: `authService.js`
Abstraction over the Axios API client.
- `login(email, password)` $\rightarrow$ `POST /auth/login`
- `getCurrentUser()` $\rightarrow$ `GET /auth/me`
- `forgotPassword(email)` $\rightarrow$ `POST /auth/forgot-password`
- `resetPassword(token, password)` $\rightarrow$ `POST /auth/reset-password`

## Functionality
Manages the entry point of the application:
- **Login Flow**: Capturing credentials and storing the authentication token.
- **Session Persistence**: Using `AuthContext` to maintain the user's logged-in state across page refreshes.
- **Password Recovery**: UI flows for requesting and submitting password resets.
- **Route Guarding**: Using `ProtectedRoute` and `RoleRoute` to prevent unauthorized users or wrong roles from accessing specific pages.
