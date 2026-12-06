# Calendar Synchronization API

Connect an account to a third-party calendar using OAuth 2.0 (Req. 116, 153). Students synchronize their **processed** schedule as recurring events for the teaching period; students, advisors and coordinators receive their meetings (see the [Meetings API](meetings.md)).

## General Information
- **Base URL**: `/api/calendar`
- **Auth Header**: `Authorization: Bearer <token>` required on every endpoint.
- **Access Control**: `STUDENT`, `ADVISOR` and `COORDINATOR` for `status`, `connect` and `disconnect`; `sync` and `export` are `STUDENT` only. Administrators receive `403`.
- **Provider**: Google Calendar (OAuth 2.0 Authorization Code with `access_type=offline`).
- **Password policy**: the platform never requests, transmits or stores a calendar password. Only Google's access/refresh tokens are stored, AES-256-GCM encrypted, and they are excluded from every query and response.
- **Response Format**: `{ "success": boolean, "data": any, "message": string }`.

### Required server configuration

| Variable | Purpose |
| :--- | :--- |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 Web client ID from Google Cloud Console. |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 client secret. |
| `GOOGLE_REDIRECT_URI` | Optional. Defaults to `<CLIENT_URL>/student/calendar/callback`. |
| `UNIVERSITY_TIMEZONE` | Optional IANA zone. Defaults to `Africa/Cairo`. |
| `CALENDAR_TOKEN_SECRET` | Optional AES-256-GCM key. Falls back to `JWT_SECRET`. |

Google Cloud setup: enable **Google Calendar API**, configure the OAuth consent screen, add the redirect URI above, and request the `calendar.events` scope. When `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are missing, `GET /connect/:provider` answers `503` and the SPA falls back to the `.ics` download.

---

## Endpoints

### 1. `GET /status`
Returns the connection state, provider availability and a preview of the schedule that would be synchronized.

- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "message": "Calendar synchronization status fetched",
    "data": {
      "provider": {
        "id": "google",
        "label": "Google Calendar",
        "scopes": ["openid", "email", "https://www.googleapis.com/auth/calendar.events"],
        "configured": true,
        "redirectUri": "http://localhost:5173/student/calendar/callback",
        "timezone": "Africa/Cairo"
      },
      "connected": true,
      "status": "CONNECTED",
      "providerAccountEmail": "student@gmail.com",
      "calendarId": "primary",
      "timezone": "Africa/Cairo",
      "lastSyncedAt": "2026-10-31T19:22:38.152Z",
      "lastSyncStatus": "SUCCESS",
      "lastSyncError": null,
      "syncedEventCount": 6,
      "meetingEventCount": 2,
      "schedulePreview": {
        "term": "6abf8000c872370a0ea11700",
        "termName": "Winter 2026",
        "studyGroup": "1",
        "scheduleStatus": "Processed",
        "slotCount": 6,
        "teachingStart": "2026-09-05T00:00:00.000Z",
        "teachingEnd": "2026-12-17T00:00:00.000Z",
        "readyToSync": true,
        "reason": null
      }
    }
  }
  ```
- **Notes**: `lastSyncedAt`, `lastSyncStatus` and `syncedEventCount` describe the class schedule synchronization only; `meetingEventCount` is the number of meetings that have an event in this account's calendar (Req. 153). `status` is `CONNECTED`, `NEEDS_REAUTH` or `DISCONNECTED`. `lastSyncStatus` is `NEVER`, `SUCCESS` or `FAILED`. `schedulePreview` is `null` when no schedule exists. `reason` explains why `readyToSync` is `false` (draft status, missing term, no slots).

### 2. `GET /connect/:provider`
Returns the provider consent URL. The SPA redirects the browser to it; the backend never sees the user's Google credentials.

- **Path**: `provider` = `google` (the only supported provider).
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "data": {
      "provider": "google",
      "providerLabel": "Google Calendar",
      "authorizationUrl": "https://accounts.google.com/o/oauth2/v2/auth?client_id=...&state=...",
      "redirectUri": "http://localhost:5173/student/calendar/callback",
      "scopes": ["openid", "email", "https://www.googleapis.com/auth/calendar.events"]
    }
  }
  ```
- **State**: a signed, 10-minute JWT (`purpose: calendar_oauth`, `sub: <userId>`, one-time nonce) protects the callback against CSRF and account mixing.
- **Error Codes**:
  - `400 Bad Request`: unsupported provider (`outlook` is reserved but not implemented).
  - `503 Service Unavailable`: Google OAuth is not configured on the server.

### 3. `POST /connect`
Exchanges the authorization code returned to the client callback route for encrypted tokens.

- **Request Body**:
  ```json
  { "code": "4/0AVGzR1...", "state": "eyJhbGciOi..." }
  ```
- **Response**: `200 OK` with the same payload as `GET /status` (`message: "Google Calendar connected"`).
- **Behavior**:
  - Verifies the signed state belongs to the authenticated user.
  - Exchanges the code at `https://oauth2.googleapis.com/token` (`grant_type=authorization_code`).
  - Requires a refresh token so later syncs work without the student present.
  - Resolves the linked account email through Google userinfo (falls back to the ID token payload).
  - Encrypts and stores the access/refresh tokens; resets `status` to `CONNECTED` and clears `lastSyncError`.
  - Adds the account's upcoming meetings to the calendar (Req. 153); the returned status already counts them.
- **Error Codes**:
  - `400 Bad Request`: missing/invalid code, invalid or expired state, or Google withheld offline access.
  - `403 Forbidden`: state belongs to another account.
  - `503 Service Unavailable`: Google OAuth is not configured.
  - `502 Bad Gateway`: the token endpoint could not be reached.

### 4. `POST /sync`
Creates (or re-creates) the recurring calendar events for the processed schedule.

- **Request Body** (both optional):
  ```json
  { "termId": "6abf8000c872370a0ea11700", "calendarId": "primary" }
  ```
- **Response**: `200 OK`
  ```json
  {
    "success": true,
    "message": "Processed schedule synchronized",
    "data": {
      "provider": "google",
      "providerLabel": "Google Calendar",
      "providerAccountEmail": "student@gmail.com",
      "calendarId": "primary",
      "timezone": "Africa/Cairo",
      "term": { "id": "...", "name": "Winter 2026", "teachingStart": "...", "teachingEnd": "..." },
      "eventCount": 6,
      "syncedAt": "2026-10-31T19:22:38.152Z",
      "events": [
        { "courseCode": "CSEN 101", "courseName": "Introduction to Computer Science", "componentType": "lecture", "day": "Sunday", "startTime": "08:15", "endTime": "09:45", "room": "H13" }
      ]
    }
  }
  ```
- **Event payload**: each weekly slot becomes one recurring event.
  - `summary`: `<courseCode> - <courseName> (<SlotType>)`, e.g. `CSEN 101 - Introduction to Computer Science (Lecture)`
  - `description`: slot type and group, instructor (when available), term, provenance line
  - `location`: room
  - `start`/`end`: wall-clock `dateTime` with `timeZone` = the integration timezone
  - `recurrence`: `RRULE:FREQ=WEEKLY;BYDAY=<day>;UNTIL=<last teaching day 23:59:59 UTC>`
  - `extendedProperties.private`: `source`, `coursecode`, `componenttype`, `day`, `starttime`, `endtime`
- **Idempotency**: previously created event IDs are deleted before the new batch is inserted, so re-syncing never duplicates events. If any creation fails, the partial batch is rolled back and `lastSyncStatus` becomes `FAILED`.
- **Refresh**: an expired access token is refreshed automatically; a rejected refresh marks the integration `NEEDS_REAUTH`.
- **Error Codes**:
  - `401 Unauthorized`: refresh token rejected — the student must reconnect.
  - `404 Not Found`: the account is not a student, or no schedule exists.
  - `409 Conflict`: no calendar connected, schedule not `Processed`, term not found, term without teaching dates, or no slots.
  - `502 Bad Gateway`: Google rejected an event.

### 5. `POST /disconnect`
Deletes the events this account created (schedule and meetings), revokes the Google token, and removes the stored integration.

- **Response**: `200 OK`
  ```json
  { "success": true, "data": { "disconnected": true, "removedEvents": 6 }, "message": "Google Calendar disconnected" }
  ```

### 6. `GET /export`
Downloads the same recurring events as an iCalendar file (no Google account required).

- **Query Parameters**: `termId` (optional; defaults to the latest schedule of the current term: the Summer one while a Summer term is active, otherwise Winter or Spring).
- **Response**: `200 OK`
  - `Content-Type: text/calendar; charset=utf-8`
  - `Content-Disposition: attachment; filename="schedule-winter-2026-70-20001.ics"`
  - `X-Calendar-Timezone: Africa/Cairo`
  - `X-Calendar-Event-Count: 6`
  - Body: `VCALENDAR` with one `VEVENT` per weekly slot.
- **ICS details**: `DTSTART`/`DTEND` are UTC instants computed in the university timezone, `RRULE:FREQ=WEEKLY;BYDAY=<day>;UNTIL=<last teaching day>`, `X-WR-TIMEZONE` labels the calendar, and `UID` is deterministic per term + slot so re-imports update rather than duplicate.
- **Error Codes**: `409 Conflict` when the schedule is not `Processed`, the term is unknown, or the schedule has no slots.

---

## Data Stored

`CalendarIntegration` (one document per user per provider):
- `provider` (`google`), `providerAccountEmail`, `status` (`CONNECTED` | `NEEDS_REAUTH` | `DISCONNECTED`)
- `accessToken`, `refreshToken` (AES-256-GCM, `select: false`), `tokenExpiresAt`, `scopes`
- `calendarId` (default `primary`), `timezone` (default `Africa/Cairo`)
- `lastSyncedAt`, `lastSyncStatus`, `lastSyncError`, `lastSyncEventCount`
- `syncedEvents[]` — `{ eventId, courseCode, componentType, day, startTime, endTime }`

No calendar password, no Google account password, and no student credentials are stored.
