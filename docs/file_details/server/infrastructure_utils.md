# System Infrastructure & Utilities
This section covers the general server setup, notifications, and shared helper tools.

## Related Files

### 1. Core Entry Point: `server.js`
- Initializes the Express app, connects to MongoDB via `db.js`, and mounts all route modules.

### 2. Routes: `notificationRoutes.js`, `termRoutes.js`, `activityRoutes.js`, `calendarRoutes.js`
- Standard CRUD for notifications, academic terms, audit logs, and calendar settings.

### 3. Controller: `notificationController.js`
- Standard CRUD stubs for managing the notification feed.

### 4. Service: `notificationService.js` & `emailService.js`
- `notificationService.js`: Placeholder for push/in-app alert dispatch.
- `emailService.js`: Handles the actual sending of emails using templates (e.g., `ADVISOR_INVITATION`).

### 5. Middleware & Utilities
- `errorMiddleware.js`: The global error handler that captures `httpError` and sends structured JSON responses.
- `roleMiddleware.js`: Exports `authorizeRoles([roles])` to restrict endpoints to specific groups (e.g., `ADMINISTRATOR`).
- `responseUtils.js`: Exports `successResponse` and `errorResponse` to ensure API consistency.
- `generateOtp.js`: Generates random strings for account setup tokens.

## Functionality
The supporting foundation of the API:
- **Server Initialization**: Setting up Express, middleware, and DB connections.
- **Notifications**: Managing system alerts and sending automated emails via `emailService`.
- **Academic Terms**: Defining the time periods (e.g., Semester 1) that govern offerings.
- **Activity Logging**: Tracking every change to a schedule for audit purposes.
- **Calendar Sync**: Integrating system schedules with external calendars.
- **Standardization**: Using `responseUtils` to ensure all API responses follow the same format.
