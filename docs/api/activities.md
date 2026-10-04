# Activity Audit API

Endpoints for tracking and auditing advising activities.

## Endpoints

### 1. `GET /api/activities`
Fetches all activity audit logs.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": [], "message": "Fetched successfully" }`

### 2. `GET /api/activities/:id`
Fetches a specific activity log entry.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { "id": "..." }, "message": "Fetched record" }`

### 3. `POST /api/activities`
Creates a new activity log entry.
- **Request Body**: Log details (User, Action, Timestamp, etc.).
- **Response**:
  - **Status**: `201 Created`
  - **Body**: `{ "success": true, "data": { ...activity }, "message": "Created successfully" }`

### 4. `PUT /api/activities/:id`
Updates an activity record.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...updatedActivity }, "message": "Updated successfully" }`

### 5. `DELETE /api/activities/:id`
Removes an activity record.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { "id": "..." }, "message": "Removed successfully" }`
