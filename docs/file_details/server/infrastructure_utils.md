# System Infrastructure & Notifications

This section covers the cross-cutting concerns of the system, including activity auditing, user notifications, calendar integrations, and the core backend infrastructure.

## Related Files

### 1. Routes
#### `notificationRoutes.js`
Handles the delivery and management of system notifications.
- `GET /` $\rightarrow$ `notificationController.getMine` (Fetches notifications for the authenticated user. Query: `unreadOnly`).
- `PATCH /:id/read` $\rightarrow$ `notificationController.markAsRead` (Marks a specific notification as read).
- `POST /read-all` $\rightarrow$ `notificationController.markAllAsRead` (Marks all notifications for the user as read).

#### `activityRoutes.js`
Handles the auditing of system activities (e.g., advisor assignments).
- `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` $\rightarrow$ `activityController` (Standard CRUD for audit logs).

#### `calendarRoutes.js`
Handles the export of schedules to external calendar formats.
- `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` $\rightarrow$ `calendarController` (Standard CRUD for calendar integrations).

#### `advisorRoutes.js` (Infrastructure endpoints)
- `GET /lookup` $\rightarrow$ `advisorController.lookup` (Search for user by email).
- `GET /registered-staff` $\rightarrow$ `advisorController.getUnlinkedRegisteredStaff` (Coordinator only: finds staff in the registry who don't have User accounts yet).

### 2. Controllers
#### `notificationController.js`
Orchestrates notification retrieval. Every handler is strictly scoped by `req.user.id` to prevent users from accessing each other's notifications.
#### `activityController.js`
Standard CRUD for the `ScheduleActivity` model.
#### `calendarController.js`
Handles the logic for exporting student schedules to ICS/iCal formats.

### 3. Services
#### `notificationService.js`
The logic for dispatching and retrieving alerts.
- `create({ userId, type, title, message })`: Internal-only method used by other services to trigger notifications.
- `listForUser(userId, { unreadOnly })`: Retrieves a sorted list of notifications for a user.
- `markAsRead(userId, notificationId)`: Updates the `isRead` status and sets `readAt` timestamp.
#### `activityService.js`
Logic for tracking and retrieving system-wide activities.
#### `calendarService.js`
Logic for interfacing with external calendar APIs.
#### `emailService.js`
The central utility for sending transactional emails (Invitations, OTPs, etc.) via SMTP.

### 4. Models
- **`Notification.js`**: Alert records.
  - **Fields**: `userId` (ref), `type`, `title`, `message`, `isRead` (boolean), `readAt` (Date).
- **`ScheduleActivity.js`**: Audit log for schedule-related changes.
  - **Fields**: `name` (e.g., `ADVISOR_ASSIGNMENT`), `status`, `metadata` (Mixed object containing old/new values).
- **`CalendarIntegration.js`**: User preferences for external calendar sync.
- **`Advisor.js`**: The advisor profile linked to a `User`.
  - **Fields**: `user` (ref), `status` (`ACTIVE` | `REMOVED`).

### 5. Core Infrastructure
- **`config/db.js`**: MongoDB connection logic.
- **`config/env.js`**: Environment variable management (JWT secrets, port, etc.).
- **`middleware/authMiddleware.js`**: JWT verification and user attachment to `req.user`.
- **`middleware/roleMiddleware.js`**: Role-based access control (RBAC) for specific endpoints.
- **`middleware/errorMiddleware.js`**: Centralized error handling that formats `httpError` responses.
- **`utils/responseUtils.js`**: Standardizes `successResponse` and `errorResponse` formats.
- **`utils/emailValidator.js`**: Logic for validating GUC staff vs student email domains.

## Functionality Summary
The infrastructure layer provides the "glue" that holds the feature modules together:
1.  **Secure Communication**: All requests are validated via JWT and role-checks before reaching controllers.
2.  **Auditable Changes**: Critical actions (like changing an advisor) are logged in `ScheduleActivity` for transparency.
3.  **Asynchronous Alerts**: The `notificationService` allows any part of the system to alert a user without knowing about the HTTP request/response cycle.
4.  **Standardized API**: Every endpoint follows a consistent response structure, making the frontend integration predictable.
