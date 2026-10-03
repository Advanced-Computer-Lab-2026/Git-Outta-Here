# Authentication API

Handles user authentication, JWT lifecycle, and account activation.

## Endpoints

### 1. `POST /api/auth/login`
Authenticates a user and returns a JWT token.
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
          "role": "STUDENT | ADVISOR | COORDINATOR | ADMINISTRATOR"
        }
      },
      "message": "Login successful"
    }
    ```
- **Possible Status Codes**:
  - `400 Bad Request`: Missing email or password.
  - `401 Unauthorized`: Invalid email or password.
  - `403 Forbidden`: Account is deactivated.

### 2. `POST /api/auth/setup-password`
Activates a new advisor account via an invitation token.
- **Request Body**:
  ```json
  {
    "email": "staff@guc.edu.eg",
    "token": "6-digit-otp",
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
- **Possible Status Codes**:
  - `400 Bad Request`: Invalid token, expired token, or missing fields.

 ### 3. `POST /api/auth/forgot-password`
-Initiates password recovery.
-- **Request Body**: `{ "email": "user@guc.edu.eg" }`
-- **Status**: `200 OK`
+Initiates password recovery by emailing a 6-digit one-time password to the user's GUC email.
+- **Request Body**:
+  ```json
+  { "email": "user@guc.edu.eg" }
+  ```
+- **Response**:
+  - **Status**: `200 OK`
+  - **Body**:
+    ```json
+    {
+      "success": true,
+      "data": {},
+      "message": "If an account with that email exists, a password reset code has been sent."
+    }
+    ```
+- **Behaviour**:
+  - The response is **identical** whether the email is unknown, inactive, or valid — to prevent account enumeration.
+  - An OTP is emailed only if the account exists **and** is active (`User.status === 'ACTIVE'`). Inactive accounts receive no email but the same success response.
+  - The OTP is valid for **10 minutes** and is stored hashed (never in plaintext).
+  - In development (no SMTP env vars configured), the OTP is printed to the server console instead of being emailed. Production requires SMTP.
+  - There is **no rate limiting** on this endpoint (consistent with `/login`). To be revisited later.
+- **Possible Status Codes**:
+  - `400 Bad Request`: Missing email or invalid email format.
+  - The response for "unknown email", "no reset requested", "wrong OTP", and "expired OTP" is the **same 400** with message `"Invalid or expired reset code"` — no information about which part failed is leaked.

 ### 4. `POST /api/auth/reset-password`
-Completes password reset.
-- **Request Body**: `{ "token": "...", "password": "..." }`
-- **Status**: `200 OK`
+Completes password reset using the OTP emailed by `/forgot-password`.
+- **Request Body**:
+  ```json
+  {
+    "email": "user@guc.edu.eg",
+    "token": "123456",
+    "newPassword": "NewSecurePassword123"
+  }
+  ```
+  - `email`: must be a valid GUC email (`@guc.edu.eg` or `@student.guc.edu.eg`).
+  - `token`: the 6-digit OTP from the reset email.
+  - `newPassword`: minimum 6 characters (same rule as login).
+- **Response**:
+  - **Status**: `200 OK`
+  - **Body**:
+    ```json
+    {
+      "success": true,
+      "data": {},
+      "message": "Password reset successfully"
+    }
+    ```
+- **Possible Status Codes**:
+  - `400 Bad Request`: Missing fields, invalid email format, invalid OTP format, or expired/incorrect OTP.
+
+> **Note**: The OTP is single-use. After a successful reset, the token and its expiry are cleared from the account. A new OTP must be requested for any subsequent reset.