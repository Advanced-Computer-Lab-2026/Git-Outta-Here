# System Infrastructure & Notifications

This section covers the cross-cutting concerns of the system, including activity auditing, user notifications, calendar integrations, and the core backend infrastructure.

## Related Files

### 1. Routes
#### `notificationRoutes.js`
Handles the delivery and management of system notifications.
- `GET /` $\rightarrow$ `notificationController.getMine` (Fetches notifications for the authenticated user. Query: `unreadOnly`, `type`, `since`, `limit`; response includes `unreadCount`).
- `PATCH /:id/read` $\rightarrow$ `notificationController.markAsRead` (Marks a specific notification as read).
- `POST /read-all` $\rightarrow$ `notificationController.markAllAsRead` (Marks all notifications for the user as read).

#### `activityRoutes.js`
Handles the auditing of system activities (e.g., advisor assignments).
- `GET /`, `GET /student/:studentId`, `GET /:activityId` → `activityController` (audit-log list, per-student history, one entry). Entries cannot be created through the API.

#### `calendarRoutes.js` (Req. 116, 153)
Handles third-party calendar connection and schedule synchronization. All routes are authenticated; `status`, `connect` and `disconnect` are for students, advisors and coordinators, `sync` and `export` for students. Meeting events are described in [office_hours.md](office_hours.md).
- `GET /status` $\rightarrow$ `calendarController.getStatus` (connection state + schedule preview)
- `GET /connect/:provider` $\rightarrow$ `calendarController.getConnectUrl` (returns the Google consent URL)
- `POST /connect` $\rightarrow$ `calendarController.connect` (exchanges the authorization code for tokens)
- `POST /sync` $\rightarrow$ `calendarController.sync` (creates recurring events for the processed schedule)
- `POST /disconnect` $\rightarrow$ `calendarController.disconnect` (deletes events, revokes the token)
- `GET /export` $\rightarrow$ `calendarController.exportIcs` (returns `text/calendar` with an `.ics` attachment)

#### `advisorRoutes.js` (Infrastructure endpoints)
- `GET /lookup` $\rightarrow$ `advisorController.lookup` (Search for user by email).
- `GET /registered-staff` $\rightarrow$ `advisorController.getUnlinkedRegisteredStaff` (Coordinator only: finds staff in the registry who don't have User accounts yet).

### 2. Controllers
#### `notificationController.js`
Orchestrates notification retrieval. Every handler is strictly scoped by `req.user.id` to prevent users from accessing each other's notifications.
#### `activityController.js`
List, per-student history, detail and create for audit entries.
#### `calendarController.js`
Wraps `calendarService` with a `handle` adapter that emits the standard `{ success, data, message }` envelope and maps `ServiceError.statusCode` to HTTP errors. `exportIcs` streams the calendar file instead of JSON and sets `Content-Disposition`, `X-Calendar-Timezone` and `X-Calendar-Event-Count`.

### 3. Services
#### `notificationService.js`
The logic for dispatching and retrieving alerts. All dispatch helpers are internal-only: exposing them over HTTP would let an authenticated user forge notifications for someone else.
- `notify({ userId, type, title, message, relatedEntity, metadata })`: Creates one notification, pushes `notification:new` to the recipient's socket room, and **never throws** — a failed notification must not roll back the payment/swap/decision that triggered it.
- `resolveRecipient(studentRef)`: Normalises a `Student` document (populated or not) or a Student ObjectId into `{ userId, studentType }`.
- `notifyStudent(studentRef, payload)`: Resolves the recipient, applies the Req. 117 relevance rule (`TYPE_AUDIENCE`), then dispatches. Returns `null` when the student type is not an audience for that event.
- `resolveAdvisorRecipient(advisorRef)`: Normalises an `Advisor` document (populated with `user` or not) or an Advisor ObjectId into `{ userId }`. Returns `null` for missing or non-`ACTIVE` advisors, so a removed advisor stops receiving advisee events.
- `notifyAdvisor(advisorRef, payload)`: Req. 119 dispatch to one advisor's `User` id. Advisor events are not student events, so they bypass `TYPE_AUDIENCE`.
- `notifyStudentAdvisor(studentRef, payload)`: Req. 119 helper that resolves the advisor currently stored on a Student document/ObjectId and dispatches to them. A student with no advisor produces no notification.
- `resolveCoordinatorRecipients()`: Req. 120 helper that returns the `User` ids of every `COORDINATOR` account whose `status` is `ACTIVE`. Inactive coordinators are skipped.
- `notifyCoordinators(payload)`: Req. 120 fan-out to every active coordinator through `notifyMany`. Coordinator events reuse the domain types and bypass `TYPE_AUDIENCE`, which only gates student recipients.
- `notifyMany({ userIds, ... })`: Deduplicated, 50-recipient cap, `insertMany({ ordered: false })`; used for open-swap fan-out and coordinator fan-out.
- `listForUser(userId, { unreadOnly, limit, type, since })`: Sorted list with a 1–200 limit clamp.
- `countUnread(userId)`: Unread badge count returned alongside the list.
- `markAsRead(userId, notificationId)` / `markAllAsRead(userId)`: Scoped mutations.

#### `notificationTemplates.js` (Reqs 117 / 119 / 120 / 121)
Pure builders returning `{ type, title, message, metadata: { event, ... } }`. One builder per event (`scheduleReadyForReview`, `slotChangeApproved`, `advisorAssignedStudent`, `advisorSlotChangeSubmitted`, `advisorSlotChangeWithdrawn`, `advisorPaidCoursesAdded` (`EXTRA_HOURS / PAID` to the student's advisor: the paid courses were added to the draft, pick the slots, or reopen a processed schedule; metadata `courseCodes`, `term`, `processed`), `coordinatorGraduationPlanSubmitted`, `coordinatorExitExamSubmitted`, `coordinatorMandatoryRemovalSubmitted`, `coordinatorExtraHoursSubmitted`, `coordinatorRefundReversalRequested`, `paymentCompleted`, `refundProcessed`, `graduationPlanDecision`, `probationWarning`, `advisorDeadlineReminder`, …). Keeping copy here makes it unit-testable and guarantees student-facing messages never include another student's identity. Advisor- and coordinator-facing messages identify the student by student ID because those staff members are entitled to see the students they manage.

#### `../utils/notificationEvents.js` (Reqs 117 / 119 / 120 / 121)
`TYPE` (coarse category stored on the document), `EVENT` (lifecycle transition stored in `metadata.event`) and `TYPE_AUDIENCE` (which student types may receive each type). Req. 119 adds `ADVISOR_ASSIGNED / ASSIGNED` and the advisor-facing `SLOT_CHANGE / SUBMITTED|WITHDRAWN` transitions. Req. 120 adds `MANDATORY_REMOVAL` and `REVERSAL_REQUESTED`, and reuses `GRADUATION_PLAN`, `EXIT_EXAM`, `EXTRA_HOURS`, `REFUND` and `SUBMITTED` for coordinator action requests. `ADVISOR_ASSIGNED` maps to an empty student audience, so even an accidental `notifyStudent` call cannot deliver it to a student; advisor delivery goes through `notifyAdvisor` instead. Coordinator delivery goes through `notifyCoordinators`, which also bypasses the student audience map. Req. 121 adds `ADVISOR_DEADLINE_REMINDER / REMINDER` (advisor/coordinator advising-deadline reminder for an assigned schedule that remains open before the advising deadline), also mapped to an empty student audience.

#### `../socket.js` (Req. 117)
Socket.IO wiring on the existing HTTP server.
- `initRealtime(httpServer)`: Creates the server, verifies the JWT from `handshake.auth.token`, joins `user:<id>`, and emits `ready`.
- `emitToUser(userId, event, payload)`: Push to one private room; no-op when realtime is not initialised (keeps Jest/supertest isolated).
- `getRealtime()` / `closeRealtime()`: Access and teardown (used by tests).

**Req. 117 / 119 / 120 / 121 emitters** (dispatch happens after the write succeeds):
| File | Function | Type / event |
|---|---|---|
| `services/advisingService.js` | `markScheduleReadyForReview` | `SCHEDULE / READY_FOR_REVIEW` |
| `services/advisingService.js` | `processAdvisingSchedule` | `SCHEDULE / PROCESSED` |
| `services/advisingService.js` | `reopenAdvisingSchedule` | `SCHEDULE / REOPENED` |
| `services/slotChangeService.js` | `decideRequest` | `SLOT_CHANGE / APPROVED\|REJECTED` |
| `controllers/swapController.js` | `submitSlotChange` | `SLOT_CHANGE / SUBMITTED` (assigned advisor, Req. 119) |
| `controllers/swapController.js` | `withdrawSlotRequest` | `SLOT_CHANGE / WITHDRAWN` (assigned advisor, Req. 119) |
| `controllers/studentController.js` | `assignAdvisor` | `ADVISOR_ASSIGNED / ASSIGNED` (new advisor, Req. 119) |
| `controllers/swapController.js` | `createSwapRequest` | `SWAP_REQUEST / OPEN` (owner + eligible matches) |
| `controllers/swapController.js` | `completeSwapRequest` | `SWAP_REQUEST / COMPLETED` (both parties) |
| `controllers/graduationController.js` | `submitPlan` | `GRADUATION_PLAN / SUBMITTED` (all active coordinators, Req. 120) |
| `controllers/exitExamController.js` | `createExitExamRequest` | `EXIT_EXAM / SUBMITTED` (all active coordinators, Req. 120) |
| `controllers/advisorController.js` | `requestMandatoryCourseRemoval` | `MANDATORY_REMOVAL / SUBMITTED` (all active coordinators, Req. 120) |
| `controllers/extraHoursController.js` | `create` | `EXTRA_HOURS / SUBMITTED` (all active coordinators, Req. 120) |
| `controllers/extraHoursController.js` | `cancelRequest` | `REFUND / REVERSAL_REQUESTED` (all active coordinators when a `PAID`/`DEFERRED` request is cancelled, Req. 120) |
| `controllers/extraHoursController.js` | `update` | `EXTRA_HOURS / APPROVED\|REJECTED` |
| `controllers/extraHoursController.js` | `chooseSettlement` | `DEFERRED_CHARGE / DEFERRED` |
| `controllers/extraHoursController.js` | `payRequest` | `PAYMENT / PAID` |
| `controllers/extraHoursController.js` | `refundOrCancel` | `REFUND / REFUNDED\|CANCELLED` |
| `controllers/exitExamController.js` | `updateExitExamDecision` | `EXIT_EXAM / APPROVED\|REJECTED` |
| `controllers/graduationController.js` | `decidePlan` | `GRADUATION_PLAN / ACCEPTED\|REJECTED` (hook ready, endpoint is a handoff) |
| `services/probationService.js` | `evaluateStudent` | `PROBATION_WARNING / WARNING` (Req. 118, once per probation streak) |
| `services/advisingReminderService.js` | `runDueReminders` | `ADVISOR_DEADLINE_REMINDER / REMINDER` (Req. 121, assigned schedule open before the advising deadline) |

#### `calendarService.js` (Req. 116, 150, 153)
Google Calendar OAuth 2.0 integration, recurring-event generation, and the event helpers meetings use (`isConnected`, `openCalendar`, `saveEvent`, `removeEvent`, `buildIcsCalendar`).
- `getAuthorizationUrl(userId, provider)`
  - **Input**: authenticated user id, provider id (`google`).
  - **Logic**: Rejects unsupported providers and unconfigured servers (`503`). Signs a 10-minute JWT state (`purpose: calendar_oauth`, `sub`, one-time nonce) and builds the consent URL with `access_type=offline`, `prompt=consent` and the `calendar.events` scope.
  - **Returns**: `{ provider, providerLabel, authorizationUrl, redirectUri, scopes }`.
- `completeConnection({ userId, code, state })`
  - **Logic**: Verifies the state signature/owner, exchanges the code at Google's token endpoint, resolves the calendar account email through userinfo (ID-token fallback), re-encrypts the access/refresh tokens, and resets the integration to `CONNECTED`. Fails when Google withholds a refresh token, because later syncs would not survive an hour.
  - **Returns**: the same payload as `getStatus`.
- `getStatus(userId)`
  - **Logic**: Reads the `CalendarIntegration` (never selects tokens), plus the latest `ProcessedSchedule` to build `schedulePreview` (`readyToSync`, `reason`, `slotCount`, teaching dates).
  - `meetingEventCount` counts the meetings with an event in this account's calendar; the other sync fields are about the class schedule.
- `syncSchedule({ userId, termId, calendarId })`
  - **Logic**:
    1. Requires a `CONNECTED` integration and a schedule whose `scheduleStatus` is `Processed`.
    2. Resolves the `AcademicTerm` by ObjectId **or** by name, because `ProcessedSchedule.term` is a free string.
    3. Builds one recurring event per weekly slot over `teachingStart → teachingEnd`.
    4. Deletes the previously recorded event IDs, then creates the new batch; a failure rolls back the partial batch and records `lastSyncError`.
    5. Refreshes the access token with the stored refresh token when it is within 60 seconds of expiry; a rejected refresh marks the integration `NEEDS_REAUTH`.
  - **Returns**: `{ provider, providerAccountEmail, calendarId, timezone, term, eventCount, syncedAt, events[] }`.
- `disconnect(userId)`
  - **Logic**: Deletes the recorded events, revokes the Google token, deletes the integration row.
  - **Returns**: `{ disconnected: true, removedEvents }`.
- `buildScheduleExport({ userId, termId })`
  - **Logic**: Builds the same events and renders RFC 5545 iCalendar text (UTC instants, `RRULE:FREQ=WEEKLY;BYDAY=…;UNTIL=…`, 75-octet line folding, deterministic UIDs).
  - **Returns**: `{ filename, ics, eventCount, timezone, term }`.

#### `utils/tokenCrypto.js`
AES-256-GCM envelope (`encrypt` / `decrypt`) for OAuth tokens. The key is `sha256(CALENDAR_TOKEN_SECRET || JWT_SECRET)`, so tokens are never stored in plaintext and the platform never handles a calendar password.
#### `emailService.js`
Summer notices use the `SUMMER_NOTICE` template: the subject and text of the matching in-app notification ([summer_term.md](summer_term.md)).
The central utility for sending transactional emails (Invitations, OTPs, etc.) via SMTP. `render(params)` produces `{ subject, body }` without IO (unit-testable); `execute(params)` renders then sends, or prints the email when Gmail credentials are absent. The optional `extra` object carries template-specific data — Req. 118's `PROBATION_WARNING` uses `{ term, nextTerm, gpa, advisorName }`, and Req. 121's `ADVISOR_DEADLINE_REMINDER` uses `{ term, studentId, advisorName, daysBefore, advisingDeadline }`.

### 4. Models
- **`Notification.js`**: Alert records.
  - **Fields**: `userId` (ref), `type`, `title`, `message`, `isRead` (boolean), `readAt` (Date).
- **`ScheduleActivity.js`**: Audit log for schedule-related changes.
  - **Fields**: `name` (e.g., `ADVISOR_ASSIGNMENT`), `status`, `metadata` (Mixed object containing old/new values).
- **`CalendarIntegration.js`**: The OAuth link between an account and a third-party calendar (Req. 116, 153).
  - **Fields**: `user` (ref, unique per provider), `provider` (`google`), `providerAccountEmail`, `accessToken`/`refreshToken` (encrypted, `select: false`), `tokenExpiresAt`, `scopes`, `status` (`CONNECTED` | `NEEDS_REAUTH` | `DISCONNECTED`), `calendarId`, `timezone`, `lastSyncedAt`, `lastSyncStatus` (`NEVER` | `SUCCESS` | `FAILED`), `lastSyncError`, `lastSyncEventCount`, `syncedEvents[]` (`eventId`, `courseCode`, `componentType`, `day`, `startTime`, `endTime`).
- **`Advisor.js`**: The advisor profile linked to a `User`.
  - **Fields**: `user` (ref), `status` (`ACTIVE` | `REMOVED`).

### 5. Core Infrastructure
- **`config/db.js`**: MongoDB connection logic. After connecting it runs `CourseSlot.syncIndexes()` to drop the old one-slot-per-group unique index from older databases.
- **`config/env.js`**: Environment variable management (JWT secrets, port, Google OAuth client for Req. 116, university timezone, etc.).
- **`middleware/authMiddleware.js`**: JWT verification, active-account check (401 when the user is deactivated or deleted) and user attachment to `req.user`. `middleware/assignedAdvisorMiddleware.js` limits an Advisor to the drafts of their own students on the draft write routes. `middleware/advisingDeadlineMiddleware.js` refuses those routes (`400`) once the term's advising deadline has passed.
- **`middleware/roleMiddleware.js`**: Role-based access control (RBAC) for specific endpoints.
- **`middleware/errorMiddleware.js`**: Centralized error handling that formats `httpError` responses.
- **`utils/response.js`**: Standardizes `successResponse` and `errorResponse` formats.
- **`utils/emailValidator.js`**: Logic for validating GUC staff vs student email domains.

## Functionality Summary
The infrastructure layer provides the "glue" that holds the feature modules together:
1.  **Secure Communication**: All requests are validated via JWT and role-checks before reaching controllers.
2.  **Auditable Changes**: Critical actions (like changing an advisor) are logged in `ScheduleActivity` for transparency.
3.  **Asynchronous Alerts**: The `notificationService` allows any part of the system to alert a user without knowing about the HTTP request/response cycle.
4.  **Standardized API**: Every endpoint follows a consistent response structure, making the frontend integration predictable.
5.  **Calendar Portability**: `calendarService` turns a processed schedule into recurring OAuth events or an `.ics` file, so the same weekly plan can live in Google Calendar, Outlook or any iCalendar client.
