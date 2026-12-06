# System Infrastructure API

Handles system-wide notifications and audit logs.

## General Information
- **Base URL**: `/api/notifications` and `/api/activity`
- **Auth Header**: Required (JWT)

---

## Notifications Endpoints (`/api/notifications`)

Req. 5 provides the storage/read API; **Req. 117** adds the student-facing server-side producers, **Req. 119** adds the advisor-facing ones, **Req. 120** adds the coordinator-facing action requests, and **Req. 121** adds the advisor/coordinator advising-deadline reminders. All endpoints are authenticated and strictly scoped to `req.user.id` — there is no `:userId` path, so an advisor or coordinator reads their own notifications through the same endpoints as every other user.

### 1. `GET /`
Fetches notifications for the authenticated user, newest first.
- **Query Parameters**:
  | Parameter | Type | Description |
  |---|---|---|
  | `unreadOnly` | `true` \| `false` | Return only unread notifications. |
  | `type` | string | Comma-separated type filter, e.g. `SLOT_CHANGE,SCHEDULE`. |
  | `since` | ISO-8601 date | Only notifications created after this instant (used on socket reconnect). |
  | `limit` | integer | 1–200, default `100`. Values outside the range are clamped. |
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "notifications": [
        {
          "_id": "665f...",
          "userId": "665e...",
          "type": "SLOT_CHANGE",
          "title": "Slot-change request approved",
          "message": "Your lecture slot change for CSEN 101 was approved. New slot: Monday 10:00-11:30, room C7.",
          "isRead": false,
          "readAt": null,
          "relatedEntity": { "kind": "SlotChangeRequest", "id": "665d..." },
          "metadata": { "event": "APPROVED", "courseCode": "CSEN 101" },
          "createdAt": "2026-11-11T09:12:00.000Z"
        }
      ],
      "unreadCount": 3
    },
    "message": "Notifications fetched"
  }
  ```

### 2. `PATCH /:id/read`
Marks a specific notification as read. Scoped by `userId`: marking another user's notification returns `404`.
- **Response**: `200 OK` with the updated notification.

### 3. `POST /read-all`
Marks every unread notification for the authenticated user as read.
- **Response**: `200 OK` with `{ "updated": <count> }` (idempotent — a second call returns `0`).

---

## Notification types (Reqs 117 / 119 / 120 / 121)

`type` is the coarse category; `metadata.event` is the exact lifecycle transition.

Summer notices use `SUMMER_VOTING`, `SUMMER_REGISTRATION` and `SUMMER_PAYMENT`; their student audience is Advising students, and the timed ones are listed in [summer.md](summer.md#timed-events).

| Type | Event(s) | Audience | Trigger |
|---|---|---|---|
| `SWAP_REQUEST` | `OPEN`, `COMPLETED` | Normal Student | Swap request published (owner + mutually eligible students) or completed (both participants). |
| `SCHEDULE` | `READY_FOR_REVIEW`, `PROCESSED`, `REOPENED` | Advising Student | Advisor marks, processes or reopens the advising schedule. |
| `SLOT_CHANGE` | `APPROVED`, `REJECTED` | Advising Student | Advisor/coordinator decides a slot-change request. |
| `SLOT_CHANGE` | `SUBMITTED`, `WITHDRAWN` | Advisor | An assigned advising student submits or withdraws a slot-change request (Req. 119). |
| `ADVISOR_ASSIGNED` | `ASSIGNED` | Advisor | A coordinator assigns or reassigns an advising student to this advisor (Req. 119). |
| `GRADUATION_PLAN` | `SUBMITTED` | Coordinator | An advisor submits a finalized graduation plan for review (Req. 120). |
| `EXIT_EXAM` | `SUBMITTED` | Coordinator | An advisor creates a pending exit-exam request (Req. 120). |
| `MANDATORY_REMOVAL` | `SUBMITTED` | Coordinator | An advisor creates a pending mandatory-course removal request (Req. 120). |
| `EXTRA_HOURS` | `SUBMITTED` | Coordinator | An advisor creates a pending extra-hours petition (Req. 120). |
| `REFUND` | `REVERSAL_REQUESTED` | Coordinator | A `PAID` or `DEFERRED` extra-hours request was cancelled and now needs a wallet refund or deferred-charge cancellation (Req. 120). |
| `EXTRA_HOURS` | `APPROVED`, `REJECTED` | Advising Student | Coordinator decides an extra-hours petition. |
| `PAYMENT` | `PAID` | Any student | Extra-hours payment succeeds via wallet or gateway. |
| `DEFERRED_CHARGE` | `DEFERRED` | Any student | Fee deferred to the next installment. |
| `REFUND` | `REFUNDED`, `CANCELLED` | Any student | Wallet refund or deferred-charge cancellation. |
| `GRADUATION_PLAN` | `ACCEPTED`, `REJECTED` | Advising Student | Coordinator decides a submitted plan. **Endpoint declared only** — see below. |
| `EXIT_EXAM` | `APPROVED`, `REJECTED` | Advising Student | Coordinator decides an exit-exam petition. |
| `PROBATION_WARNING` | `WARNING` | Advising Student | Req. 118 end-of-term evaluation: the student stayed on probation for two consecutive semesters. |
| `ADVISOR_DEADLINE_REMINDER` | `REMINDER` | Advisor / Coordinator | Req. 121 advising-deadline reminder: an assigned advising schedule that remains open before the term's advising deadline. Delivered as a mail + in-app notification pair. |

**Relevance rule:** a `NORMAL` student never receives advising-only events, and an `ADVISING` student never receives whole-group swap events. Messages never contain another student's name or student id. Advisor events (`ADVISOR_ASSIGNED`, and `SLOT_CHANGE` with `SUBMITTED` / `WITHDRAWN`) are delivered only to the advisor currently assigned to the student; students with no advisor or a removed advisor produce no notification. Coordinator events are fanned out to every `COORDINATOR` whose account `status` is `ACTIVE`; the `TYPE_AUDIENCE` map does not apply to them because it describes student recipients only. Req. 121 advisor/coordinator deadline reminders reuse the advisor-facing dispatch path (`notifyAdvisor` for the assigned advisor, `notifyCoordinators` when no advisor is assigned).

> **Handoff:** `PUT /api/graduation/:id/decision` is registered and its Req. 117 notification hook is written, but the decision logic is owned by the graduation-plan developer. Until implemented it returns `501`; the contract and the ready-to-enable notification call are documented in `graduationController.decidePlan`.

---

## Realtime delivery (Socket.IO)

Notifications are also pushed over Socket.IO so the bell and list update without a refresh. REST remains the source of truth.

- **URL**: same origin as the API (`http://localhost:5000`), path `/socket.io`.
- **Handshake auth**: `{ auth: { token: '<JWT>' } }`. The server verifies the same `JWT_SECRET`, rejects missing/invalid tokens, and joins the private room `user:<userId>`.
- **Server → client event**: `notification:new` with the full notification document.
- **Client behaviour**: on `connect` (including reconnects) the SPA refetches `GET /api/notifications` so events created while offline are not lost.

---

## Activity & Audit Endpoints (`/api/activity`)

### 1. Routes
- `GET /` (COORDINATOR, ADMINISTRATOR), `GET /student/:studentId` (COORDINATOR, ADMINISTRATOR), `GET /:activityId` (COORDINATOR, ADMINISTRATOR). There is no create, update or delete route: entries are written by the services that process and reopen schedules.
- **Purpose**: Provides an audit trail of critical system changes (e.g., advisor assignments).
- **Who can read it** (Req. 123): the schedule processing and reopening history is for the Coordinator and Administrator only. Advisors and students receive `403` on every read route (including `/api/advisors/students/:studentIdentifier/activity` and `/history`, which only the Coordinator may use). There is no student history endpoint; a student's slot change requests come from `/api/schedules`.

---

## Other Infrastructure Endpoints

### `/api/calendar`
Google Calendar OAuth connection, schedule synchronization and `.ics` export. See [`docs/api/calendar.md`](./calendar.md) for the full contract.
