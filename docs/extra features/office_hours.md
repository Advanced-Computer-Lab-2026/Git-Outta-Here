# Office Hours and Meetings Requirements (149–155, 184–190)

These requirements continue the numbering after 148 (and 184–190 after 183, the last number used by the other features), are also listed in `requirements.xlsx`, and describe office hours and meetings as the system behaves.

## Workflow

1. An **Advisor** or **Coordinator** publishes office hour times (online, in person, or both) in **Office Hours → My Availability**.
2. An **Advising Student** books a time of their assigned advisor; an **Advisor** books a time of a coordinator. They choose the mode and give a reason.
3. The system adds the meeting to the connected Google Calendars (with a Google Meet link when online) and tells both sides.
4. Before the meeting, either side may cancel, reschedule to another open time of the host, or switch the mode when the time offers both. Every change takes effect at once and the other side is told.
5. Both sides are reminded at the times each of them chose.
6. From the start time, the **host** records attendance or a no-show, notes and follow-up actions.
7. The student sees their meeting history and follow-up actions, and submits an action once it is done.
8. The advisor (or the coordinator, for an advisor's action) accepts it, rejects it with a new action, or asks for another meeting.

## Shared rules

- **Who meets whom:** an Advising Student with their assigned advisor; an Advisor with a coordinator. Normal Students and Administrators have no meetings. Coordinators do not book.
- **One time, one meeting:** a published time has any start and end up to 1 hour, is never on a Friday, and takes one booking.
- **Timezone:** times are entered and shown in university time (`UNIVERSITY_TIMEZONE`, default `Africa/Cairo`).
- **Online needs the host's Google Calendar:** publishing, booking, rescheduling, and switching to an online meeting all require it, because the Meet link is created in that calendar. A link is only ever the one Google returned. If Google fails, the booking stays with the link pending and is retried (at most 5 times).
- **Privacy:** notes are seen by coordinators and the student's assigned advisor only. A student meeting stays with the student's current advisor.

## Requirements

| Req | Depends on | As a | I should be able to | Rules |
| :--- | :--- | :--- | :--- | :--- |
| 149 | 1 | Advisor / Coordinator | publish my available office hour times, specifying if they are online, in person, or both | In-person times need an office location. At most 1 hour, in the future, not on a Friday, not overlapping my other times. A weekly repeat covers at most 26 weeks. An unbooked time can be edited or withdrawn. |
| 150 | 116, 149 | Advising Student | book an available office hour slot, choose between online or in-person mode, and provide a reason | An online booking creates a calendar event with a Google Meet link; an in-person booking creates an event with the office location and no link. Overlapping meetings are refused. Advisors book coordinator times in the same way. |
| 151 | 150 | Advising Student / Advisor / Coordinator | reschedule, cancel, or switch a booking between online and in-person | Every change takes effect at once and the other party is notified (in app and by email). A host must give a reason when cancelling. A reschedule moves the meeting to another open time of the same host. A switch is only possible when the time was published as both online and in person. Deactivating an account, removing an advisor or reassigning the student cancels the upcoming meeting. |
| 152 | 150 | Advising Student / Advisor / Coordinator | set my own flexible email reminder preferences for upcoming meetings | Default 24 hours and 1 hour. Up to 5 reminders, from 5 minutes to 7 days before; an empty list turns them off. Sent by email and in app, once each. A reminder whose time had passed when the meeting time or the preference was set is skipped. |
| 153 | 116 | Advising Student / Advisor / Coordinator | receive calendar reminders via a connected Google Calendar, or download a calendar file | Connected on **Calendar Sync**. The events carry my reminder times and follow every change; disconnecting removes them. The `.ics` file of each meeting works with no Google account; the file of a cancelled meeting cancels the earlier entry. |
| 154 | 149, 150 | Advisor / Coordinator | record notes, follow-up actions, attendance and no-shows for office hour and coordinator meetings | The host only, from the start time, never for a cancelled meeting. Attendance is Attended or No-show and cannot be changed once recorded. Follow-ups have a text and an optional due date, which cannot be set in the past, and start Open (their later statuses are in 184–190). The record changes open actions only. |
| 155 | 150 | Advising Student | view my meeting history and any follow-up actions assigned to me | Past, upcoming and cancelled meetings, and my follow-ups. Notes are not shown. |
| 184 | 154, 155 | Advising Student / Advisor | submit a follow-up action assigned to me, with an optional note, so it can be reviewed | Only whoever it was assigned to, only while Open. Note at most 500 characters. It becomes Under Review and the reviewer is notified in app. |
| 185 | 154, 184 | Advisor / Coordinator | view the follow-up actions I am responsible for in one tab, with those awaiting review at the top | An advisor reviews their assigned students and also sees what a coordinator assigned to them; a coordinator reviews the actions of advisors. |
| 186 | 184, 185 | Advisor / Coordinator | accept a follow-up action | It becomes Completed; the other person is notified in app. This also works on an Open action that was not submitted. |
| 187 | 184, 185 | Advisor / Coordinator | reject a follow-up action and assign a new one | The new action needs a text, may have a due date and starts Open; the old one stays as Rejected. Feedback is optional. Notified in app and by email. |
| 188 | 150, 184, 185 | Advisor / Coordinator | ask for a meeting to discuss a follow-up action | It becomes Needs Meeting; the other person is notified in app and by email to book one of my open times. I then accept or reject it. |
| 189 | 184, 188 | Advising Student / Advisor | choose one of my advisor's or coordinator's open times from a follow-up action that needs a meeting, or submit it as done | The open times of the reviewer are offered on the action, with the reason filled in as "Required follow up meeting". Booking one, here or on the booking tab, sets every action waiting for it to Under Review with that note. The time can be changed to another open one before the meeting starts. Cancelling the meeting returns the action to Needs Meeting. The person assigned may also submit it as done without a meeting. |
| 190 | 152, 154 | Advising Student / Advisor / Coordinator | be reminded of follow-up actions before their due date and choose when | Email and in-app, at the hour and minute the person chooses (default 9:00 AM), up to 5 times from 1 to 30 days before (default 1 day), set under the meeting reminders in Calendar Sync. The person assigned is reminded while the action is Open or Needs Meeting; the reviewer while it is Under Review. Actions without a due date get none. |

## Known limits

- The Google calls are mocked in the tests; a real Google account and Meet link were not exercised. If the Google OAuth consent screen is in testing mode, staff accounts have to be listed as test users.
- Reminders, expiries, cancellations after account changes and calendar retries run once a minute while the server is running.
