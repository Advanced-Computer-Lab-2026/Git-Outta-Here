# System Infrastructure API

Handles system-wide notifications and audit logs.

## General Information
- **Base URL**: `/api/notifications` and `/api/activity`
- **Auth Header**: Required (JWT)

---

## Notifications Endpoints (`/api/notifications`)

### 1. `GET /`
Fetches notifications for the authenticated user.
- **Query Parameters**:
  - `unreadOnly` (`true` | `false`): If true, returns only unread alerts.
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "notifications": [
        { "title": "...", "message": "...", "isRead": false, ... },
        ...
      ]
    }
  }
  ```

### 2. `PATCH /:id/read`
Marks a specific notification as read.
- **Response**: `200 OK` with the updated notification.

### 3. `POST /read-all`
Marks all notifications for the authenticated user as read.
- **Response**: `200 OK` with the count of updated records.

---

## Activity & Audit Endpoints (`/api/activity`)

### 1. Generic CRUD
- `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`
- **Purpose**: Provides an audit trail of critical system changes (e.g., advisor assignments).

---

## Other Infrastructure Endpoints

### `/api/calendar`
Google Calendar OAuth connection, schedule synchronization and `.ics` export. See [`docs/api/calendar.md`](./calendar.md) for the full contract.
