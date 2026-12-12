# Office Hours and Meetings API

Publishing office hours, booking, changes, reminders, calendar files and records (Req. 149-155, 184-190). The requirements and shared rules are in [../extra features/office_hours.md](../extra%20features/office_hours.md). Connecting a Google Calendar is part of the [Calendar API](calendar.md).

## General Information
- **Base URL**: `/api/meetings`
- **Auth Header**: `Authorization: Bearer <token>` on every endpoint.
- **Roles**: `STUDENT` (Advising Students only; a Normal Student gets `403`), `ADVISOR` (active), `COORDINATOR`. Administrators get `403`.
- **Controller**: `meetingController.js`. **Models**: `OfficeHourSlot`, `Meeting`, `ReminderPreference`.
- **Responses**: `{ "success": true, "data": ... }`; a refused action returns `{ "success": false, "message": "...", "details": [] }`.
- **Common errors**: `400` invalid input, `403` not allowed for this account, `404` unknown id (or a time you may not book), `409` the action does not fit the current state.

## Office hour times

| # | Method and path | Roles | Input | Returns |
| :-- | :--- | :--- | :--- | :--- |
| 1 | `GET /slots/mine` (149) | Advisor, Coordinator | none | `{ calendarConnected, timezone, slots: [{ id, startsAt, endsAt, modes, location, status, repeats, meetingId, bookedBy }] }`: my times that have not ended and are not withdrawn. |
| 2 | `POST /slots` (149) | Advisor, Coordinator | `{ date: "YYYY-MM-DD", startTime: "HH:mm", endTime, mode: "online" \| "in_person" \| "both", location, repeatUntil? }` | `201`, the created times. |
| 3 | `PATCH /slots/:slotId` (149) | Advisor, Coordinator | as above, without a repeat | The changed time. Only an own, open, future time. |
| 4 | `DELETE /slots/:slotId` (149) | Advisor, Coordinator | none | `{ id, status: "Withdrawn" }`. Only an own, open, future time. |
| 5 | `GET /slots/available` (150) | Advising Student, Advisor | none | `{ hasHost, timezone, slots: [{ ...time, modes, host: { id, name, role } }] }`. A student gets the assigned advisor's times, an advisor the coordinators'. `online` is offered only while the host is connected. A time that overlaps a scheduled meeting of the host or of the person asking is left out, since booking it would be refused. |

**Publish rules**: end after start, at most 60 minutes, in the future, not a Friday, a location when in person is offered, a connected calendar when online is offered (`409`), no overlap with own times (`409`), weekly repeat up to 26 weeks.

**Time statuses**: `Open`, `Booked`, `Withdrawn` (`Held` only on data from when a reschedule waited for approval; the meeting jobs free it).

## Meetings

| # | Method and path | Roles | Input | Returns / behaviour |
| :-- | :--- | :--- | :--- | :--- |
| 6 | `POST /` (150) | Advising Student, Advisor | `{ slotId, mode, reason }` (reason up to 500 characters) | `201`, the meeting. Takes the time, updates the calendars, tells both sides. `409` taken, overlapping, or online without a connected host. Follow-up actions that were waiting for this meeting become `Under Review` (189). |
| 7 | `GET /` (151, 154, 155) | all three | `scope=students` (Coordinator only) | Summaries, newest first. A student: own meetings. An advisor: meetings they booked and those of currently assigned students. A coordinator: meetings they host. Each row also has `isHost`, `canChange` and `switchOption` (as in Detail) for the table icons. |
| 8 | `GET /:meetingId` (151) | participants, assigned advisor, coordinators | none | The detail below. |
| 9 | `GET /follow-ups` (155, 185) | Student, Advisor, Coordinator | none | `{ assigned: [row], toReview: [row] }`, a row being `{ id, meetingId, meetingStartsAt, withName, text, dueDate, status, note, feedback, submittedAt, linkedMeetingId, linkedMeetingAt, reviewerId }`. `reviewerId` is the person whose open times the discussion of the action is booked from. |
| 10 | `GET /:meetingId/reschedule-slots` (151) | participants | none | Open times of the same host that neither side has a meeting at (the meeting being moved does not count). |
| 11 | `POST /:meetingId/cancel` (151) | participants | `{ reason }` (required from the host) | Cancels at once. A time the student gives up reopens; one the host gives up is withdrawn. |
| 12 | `POST /:meetingId/change-requests` (151) | participants | `{ type: "RESCHEDULE", slotId, mode? }` or `{ type: "SWITCH", mode }` | `201`. Takes effect at once and notifies the other person. A reschedule reopens the old time, or withdraws it when the host moved the meeting. A switch needs a time published with both modes, otherwise `409`; in person uses the office of the time. `409` also when the time is taken or online is not available. |
| 13 | `PUT /:meetingId/record` (154) | the host | `{ attendance: "Attended" \| "No-show" \| null, notes, followUps: [{ id?, text, dueDate }] }` | From the start time, not when cancelled. Attendance cannot change once set (`409`). A new or changed due date, here or when rejecting an action, cannot be in the past (`400`). New follow-ups notify the guest in app. |
| 14 | `POST /:meetingId/follow-ups/:followUpId/submit` (184, 189) | whoever it was assigned to | `{ note? }` | The meeting detail. `409` unless the action is `Open` or `Needs Meeting`. |
| 15 | `POST /:meetingId/follow-ups/:followUpId/review` (186-188) | the student's current advisor, or the coordinator host | `{ decision: "accept" \| "reject" \| "meeting", feedback?, nextText?, nextDueDate? }` | The meeting detail. `reject` needs `nextText`. `accept` and `reject` from `Open`, `Under Review` or `Needs Meeting`; `meeting` from `Open` or `Under Review`; otherwise `409`. |
| 17 | `GET /:meetingId/calendar.ics` (153) | participants | none | `text/calendar` attachment with the caller's reminders as alarms; `METHOD:CANCEL` for a cancelled meeting. |
| 17a | `GET /calendar.ics` (153) | Advisor, Coordinator | none | `text/calendar` attachment with all the caller's upcoming meetings, hosted and booked; `409` when there are none. |

Changes (11–14) need a `Scheduled` meeting that has not started.

**Summary**: `{ id, startsAt, endsAt, mode, location, reason, status, displayStatus, host: { id, name, role }, guest: { id, name, role, studentId }, withName }`. `status` is `Scheduled` or `Cancelled`; `displayStatus` is `Scheduled`, `Awaiting record`, `Attended`, `No-show` or `Cancelled`.

**Detail** adds: `timezone, meetLink, meetStatus` (`None`, `Pending`, `Ready`), `cancelledByName, cancelReason`, `switchOption` (`{ mode, available, reason }`, or `null` when the meeting cannot be changed or its time offers one mode only), `attendance`, `notes` (absent for students), `followUps`, `history`, `permissions` (`isHost, isParticipant, canChange, canRecord, canSubmitFollowUps, canReviewFollowUps, canSeeNotes`).

## Reminder preferences (152, 190)

| # | Method and path | Input | Returns |
| :-- | :--- | :--- | :--- |
| 18 | `GET /reminder-preferences` | none | `{ minutes, limits: { min: 5, max: 10080, count: 5 }, followUpDays, followUpLimits: { min: 1, max: 30, count: 5 }, followUpTime }`; default `[1440, 60]`, `[1]` and `"09:00"`. |
| 19 | `PUT /reminder-preferences` | `{ minutes?: [..], followUpDays?: [..], followUpTime?: "HH:mm" }`, at least one; whole numbers, minutes 5 to 10080, days 1 to 30, at most 5 of each; `[]` turns that kind off, anything left out stays as it was | As above. Upcoming calendar events are updated when `minutes` is sent. |

## Timed jobs

`meetingReminderService` runs once a minute (not in tests): cancels upcoming meetings made invalid by a deactivation, a removed advisor or a reassignment; closes change requests left from when changes waited for approval; retries failed calendar updates (up to 5 times); sends due meeting reminders once each, and follow-up reminders at each person's chosen time (university time) on the chosen days before the due date: to the person assigned while `Open` or `Needs Meeting`, to the reviewer while `Under Review`.

## Notifications

Type `MEETING`: booked, cancelled, rescheduled, mode switched, and meeting and follow-up reminders go in app and by email (template `MEETING_NOTICE`); new follow-up actions, submissions and acceptances go in app only; a rejection or a request to meet also goes by email.
