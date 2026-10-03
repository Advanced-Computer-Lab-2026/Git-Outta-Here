# Academic Terms API

Endpoints for managing academic terms (e.g., Fall 2025, Spring 2026).

## Endpoints

### 1. `GET /api/terms`
Fetches all academic terms.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": [ { "id": "...", "name": "...", "startDate": "...", "endDate": "..." } ], "message": "Fetched successfully" }`

### 2. `GET /api/terms/:id`
Fetches a specific academic term.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...termDetails }, "message": "Fetched record" }`
- **Possible Status Codes**: `404 Not Found`

### 3. `POST /api/terms`
Creates a new academic term.
- **Request Body**: `{ "name": "Fall 2025", "startDate": "2025-09-01", "endDate": "2025-12-20" }`
- **Response**:
  - **Status**: `201 Created`
  - **Body**: `{ "success": true, "data": { ...newTerm }, "message": "Academic term created successfully" }`

### 4. `PUT /api/terms/:id`
Updates an existing academic term.
- **Request Body**: `{ "name": "Updated Term Name", ... }`
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...updatedTerm }, "message": "Updated successfully" }`
- **Possible Status Codes**: `404 Not Found`

### 5. `DELETE /api/terms/:id`
Deletes an academic term.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { "id": "..." }, "message": "Removed successfully" }`
- **Possible Status Codes**: `404 Not Found`
