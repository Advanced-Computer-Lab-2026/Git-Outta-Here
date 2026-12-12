# Office Hours and Meetings Frontend (Req. 149-155, 184-189)

## Routes
| Route | Component | Role |
| :--- | :--- | :--- |
| `/student/office-hours`, `/advisor/office-hours`, `/coordinator/office-hours` | `components/meetings/OfficeHoursView.jsx` | tabs, selected by `?tab=` |
| `/<role>/office-hours/:meetingId` | `components/meetings/MeetingDetails.jsx` | one meeting |
| `/<role>/office-hours/:meetingId/reschedule` | `components/meetings/RescheduleView.jsx` | the host's open times; picking one moves the meeting |
| `/advisor/calendar`, `/coordinator/calendar`, `/student/calendar` | `pages/student/CalendarSyncPage.jsx` | connection and reminders |
| `/student/calendar/callback` | `routes/CalendarCallback.jsx` | forwards Google's one return address to the signed-in role's Calendar Sync page, keeping the query |

**Office Hours** is in the sidebar of advising students, advisors and coordinators; **Calendar Sync** was added for advisors and coordinators.

## Tabs
| Role | Tabs |
| :--- | :--- |
| Advising Student | Book a Meeting, My Meetings, Follow-up Actions |
| Advisor | Book a Meeting, My Meetings, Follow-up Actions, My Availability |
| Coordinator | My Availability, My Meetings (with a Type column: Office hours or Report), Follow-up Actions, Advising Meetings (every student meeting, read-only) |

The Coordinator meetings about advisor problem reports (Reqs. 160, 161) are tabs here, not pages of their own: the old
addresses `/student/meetings`, `/advisor/meetings` and `/coordinator/meetings` forward to `?tab=book` (student,
advisor) or `?tab=meetings` (Coordinator), and the sidebar has no separate item for them. A booked Coordinator meeting is in My
Meetings with the type Report; the Notes box on its Meeting record tab is the outcome (labelled Outcome), saved and edited with the record; its Meeting details tab shows Type.

## Components (`components/meetings/`)
| File | What it does |
| :--- | :--- |
| `AvailabilityTab.jsx` | My upcoming times in the shared table; a **Publish** icon (and, while not connected, a **Connect Google Calendar** button) sits on the tab row. Publish and edit in a dialog (date, start and end with the shared `DatePicker` and `TimePicker`, two mode checkboxes In person and Online, location, weekly repeat); edit and withdraw icons in the Actions column. A booked time's row opens its meeting; an open time's row opens its edit dialog. It is the first tab of a coordinator, who books nobody, so it starts with **Upcoming meetings**. |
| `BookingTab.jsx` | The first tab of a student and an advisor: **Requested by the Coordinator** (`CoordinatorRequests`, only while a request waits for a time), **Upcoming meetings**, then **Open times** with a book icon. The booking dialog asks for a reason, and for the mode only when the time offers both. When an advisor picks a time of a Coordinator whose request is waiting, the dialog also asks **Is this for the Coordinator's request?** (with the Coordinator's reason; the oldest such request): **Yes** (preselected) books through the request (`chooseMeetingTime`, so it stops waiting and the meeting has the type Report, with the Coordinator's reason), **No** books an ordinary meeting with the typed reason. |
| `CoordinatorRequests.jsx` | The Coordinator's meeting requests waiting for a time and the **Choose a time** dialog (the Coordinator's open times in the shared `Dropdown`, the earliest preselected; the mode sits above it with the office location beside it, as plain text when the time offers one mode and as two buttons when it offers both) (advisor feedback, Reqs. 160, 161). |
| `UpcomingMeetings.jsx` | My scheduled meetings that have not started, nearest first, with date, time, who, mode, location and the meeting icons; hidden when there are none. |
| `MeetingActions.jsx` | The Actions column of meeting tables (Upcoming meetings, My Meetings): reschedule, switch mode (only when the time offers both) and cancel, with their dialogs. |
| `MeetingsTab.jsx` | Date, time, who, mode, status and the meeting icons; search by name or student ID, the filter drawer (When, Status, Mode, and Advisor on the coordinator's Advising Meetings, which has no icons), filter tags, rows that open a meeting. |
| `FollowUpsTab.jsx` | The Follow-up Actions tab of all three roles. A student sees their own, what needs them first, with a submit icon; when a meeting was asked for, also an icon listing the reviewer's open times (booking sends it to review by itself), and once booked an icon to change the time. An advisor or coordinator sees the actions to review, those under review at the top; an advisor always gets two sections, **Assigned to me** (from a coordinator) first, then **From my students**. |
| `FollowUpTimeDialog.jsx` | Picks the discussion time of a follow-up action from the reviewer's open times (in the shared `Dropdown`, each with its mode, the earliest preselected), with the reason filled in as "Required follow up meeting"; also moves a booked discussion to another time. |
| `FollowUpActions.jsx` | The submit, review and meeting-time icons and dialogs, shared by the tab and the meeting page. Every unsettled action offers the reviewer accept, reject or a follow-up meeting. Tables show the feedback and discussion date under an action; the submission note is shown in the review dialog. Due dates cannot be picked in the past. |
| `MeetingDetails.jsx` | One card laid out like the slot change request details: who, status and the calendar file icon (hidden for a no-show) on top, then tabs **Meeting details**, **Meeting record** (staff, once there is something to record or read), **Follow-up actions** and **History** (`?tab=`). History looks like an extra hours financial record's: one list with a dot per step, latest first. The Google Meet address is an underlined olive link. Reschedule, switch and cancel are in the tables, not here. |
| `RescheduleView.jsx` | Open times of the host; a row or its icon opens a confirmation, which asks for the mode only when the time offers both. |
| `MeetingDialogs.jsx` | Cancel and switch dialogs. |
| `MeetingRecordCard.jsx` | The record and follow-up tabs. The host picks **Attended** or **No-show** with a two-choice toggle and writes notes; setting attendance is confirmed because it then locks. Follow-ups are a table; the host adds, edits (Open ones) and removes them in dialogs that save at once. |
| `ReminderPreferencesCard.jsx` | One card with **Meeting reminders** (24 hours, 1 hour, custom) and beside it **Follow-up reminders** (3 days, 1 day, custom days, and the hour and minute to send them), in a wider column, stacked on narrow screens, with one Save icon at the top right. In each section the reminder times are on one line and the fields for a new one on the next; follow-ups have "Send at" beside their reminder times, since it sets when those are sent. The follow-up note is kept short, to fit one desktop line; shown on Calendar Sync, which every role with meetings reaches from the sidebar. |
| `LoadState.jsx` | Shared loading and retry states (`useLoad`). |
| `meetings.css` | Styles of these views. |

## Buttons
The main buttons of these views are olive (`.btn.meetings__primary`); row and card actions are icon buttons (`components/common/Icons`). Calendar Sync keeps its Google Calendar title, status and buttons on one row.

## Service and utility
- `services/meetingService.js`: the calls of [`docs/api/meetings.md`](../../api/meetings.md).
- `utils/meetingFormat.js`: dates in university time, mode and status labels, reminder labels, saving the calendar file.

**Clickable rows and notifications.** Every table row that leads somewhere is clickable (icons inside a row keep their own action): Upcoming meetings, My Meetings, Follow-up Actions (opens the meeting's Follow-up actions tab), booked times, open times and requests from the Coordinator (open the choose-a-time dialog). Stacked tables share column widths (`STACKED_WIDTHS`, `FOLLOW_UP_WIDTHS` through `withWidths` in `meetingFormat.js`) so their columns line up. A meeting notification opens that meeting's details page, in the notification page and in the bell (list and the new-notification popup), through the shared `notificationPath(notification, role)` exported by `NotificationsView.jsx`; follow-up notices open the Follow-up actions tab.
