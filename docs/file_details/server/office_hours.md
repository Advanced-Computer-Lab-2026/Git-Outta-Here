# Office Hours and Meetings (Req. 149-155, 184-189)

Contract: [`docs/api/meetings.md`](../../api/meetings.md). Requirements and workflow: [`docs/extra features/office_hours.md`](../../extra%20features/office_hours.md).

## Related Files

### 1. Route and controller
- `routes/meetingRoutes.js` (`/api/meetings`): slot routes for staff, booking for students and advisors, follow-up lists, submissions and reviews, records for staff.
- `controllers/meetingController.js`: one `handle()` action per route; `downloadCalendarFile` sends the `.ics` text.

### 2. Services
| File | What it holds |
| :--- | :--- |
| `services/meetingRules.js` | Shared rules: `loadActor` (refuses Normal Students, Administrators and removed advisors), `bookableHostIds`, `isBusy`, date and text helpers. |
| `services/officeHourService.js` | `listMine`, `publish`, `update`, `withdraw`, `openSlots` (online only while the host is connected), `listAvailable`. |
| `services/meetingService.js` | Access rules, lists and detail views, `book` (atomic claim of the time), `cancel`, `followUps`, `submitFollowUp`, `reviewFollowUp` (184-189), `changeMeeting` (`reschedule` claims the new time and moves the meeting; `switchMode` changes the mode; both at once), `closeLeftoverRequests`, `cancelInvalid`, `record`, `followUps`, `calendarFile`.. Req. 161 (Coordinator meetings): `book` takes a fourth argument `{ allowHostIds }` that only server code passes (`advisorFeedbackService.chooseTime`), so an advisor or student can book the Coordinator's time for a Coordinator meeting request; a Coordinator hosting a student meeting is its host in `accessOf`; `invalidReason` checks the assigned advisor only for meetings an advisor hosts. |
| `services/meetingCalendarService.js` | `syncMeeting` (never throws; the host's event holds the Meet link), `retryPending`, `syncUserMeetings`, `removeUserEvents`, `buildIcs`. |
| `services/meetingReminderService.js` | `getPreferences`, `setPreferences`, `sendReminders` and `sendFollowUpReminders` (each claimed before sending), `runMeetingJobs(now)`; `startScheduler` runs it every minute (never in tests). |
| `services/meetingNotificationService.js` | `toUser`: in-app notice, and email unless turned off; failures are logged, never thrown. |

### 3. Models
- `models/OfficeHourSlot.js`: `host`, `hostRole`, `startsAt`, `endsAt`, `modes[]`, `location`, `seriesId`, `status` (`OFFICE_SLOT_STATUSES`), `meeting`.
- `models/Meeting.js`: `slot`, `host`, `guest`, `student`, times, `mode`, `location`, `reason`, `status`, `changeRequest`, cancellation fields, `attendance`, `notes`, `followUps[]` (`text`, `dueDate`, `status`, `note`, `submittedAt`, `feedback`, `reviewedAt`, `linkedMeeting`, `reminders`), `meetLink`, `meetStatus`, `calendarEvents[]`, `calendarPending`, `calendarAttempts`, `revision`, `timeSetAt`, `reminders[]`, `history[]`.
- `models/ReminderPreference.js`: one per user, `minutes[]`, `followUpDays[]`, `followUpTime`.

### 4. Changed shared files
- `constants/statuses.js`: office slot, meeting, mode, attendance, follow-up and change-request values.
- `services/calendarService.js`: `isConnected`, `openCalendar`, `saveEvent` (conference data for Meet), `removeEvent`, and the shared iCalendar writer (alarms, sequence, cancellation).
- `routes/calendarRoutes.js` and `controllers/calendarController.js`: staff can connect; connecting adds upcoming meetings and disconnecting removes them.
- `utils/notificationEvents.js`, `services/notificationTemplates.js`, `services/emailService.js`: the `MEETING` notices.
- `server.js`: mounts the routes and starts the meeting scheduler.
- `seed/seed.js` (`seedOfficeHours`) with `seed/data/officeHours.json`.
