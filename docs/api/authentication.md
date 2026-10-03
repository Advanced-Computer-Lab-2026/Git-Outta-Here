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
Initiates password recovery.
- **Request Body**: `{ "email": "user@guc.edu.eg" }`
- **Status**: `200 OK`

### 4. `POST /api/auth/reset-password`
Completes password reset.
- **Request Body**: `{ "token": "...", "password": "..." }`
- **Status**: `200 OK`
