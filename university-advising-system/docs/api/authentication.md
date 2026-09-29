# Authentication API

Handles user authentication, JWT lifecycle, and role permissions.

## Endpoints

### 1. `POST /api/auth/login`
Authenticates a user and returns a JWT token.
- **Request Body**:
  ```json
  {
    "email": "student@university.edu",
    "password": "Password123!"
  }
  ```
- **Response**:
  ```json
  {
    "token": "eyJhbGciOi...",
    "user": {
      "id": "u123",
      "name": "Jane Doe",
      "role": "student"
    }
  }
  ```

### 2. `POST /api/auth/forgot-password`
Initiates password recovery email.

### 3. `POST /api/auth/reset-password`
Completes password reset with verification token.
