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
| Advisor | Book a Meeting, Meetings, Follow-up Actions, My Availability |
| Coordinator | My Availability, My Meetings, Follow-up Actions, Advising Meetings (every student meeting, read-only) |

## Components (`components/meetings/`)
| File | What it does |
| :--- | :--- |
| `AvailabilityTab.jsx` | My upcoming times in the shared table; **Publish** (and, while not connected, **Connect Google Calendar**) sits on the tab row. Publish and edit in a dialog (date, start and end with the shared `DatePicker` and `TimePicker`, two mode checkboxes In person and Online, location, weekly repeat); edit and withdraw icons in the Actions column. It is the first tab of a coordinator, who books nobody, so it starts with **Upcoming meetings**. |
| `BookingTab.jsx` | The first tab of a student and an advisor: **Upcoming meetings**, then **Open times** with a book icon. The booking dialog asks for a reason, and for the mode only when the time offers both. |
| `UpcomingMeetings.jsx` | My scheduled meetings that have not started, nearest first; hidden when there are none. |
| `MeetingsTab.jsx` | Search, the filter drawer (When, Status, Mode), filter tags, rows that open a meeting. |
| `FollowUpsTab.jsx` | The Follow-up Actions tab of all three roles. A student sees their own, what needs them first, with a submit icon; when a meeting was asked for, also an icon listing the reviewer's open times (booking sends it to review by itself), and once booked an icon to change the time. An advisor or coordinator sees the actions to review, those under review at the top; an advisor always gets two sections, **Assigned to me** (from a coordinator) first, then **From my students**. |
| `FollowUpTimeDialog.jsx` | Picks the discussion time of a follow-up action from the reviewer's open times, with the reason filled in as "Required follow up meeting"; also moves a booked discussion to another time. |
| `FollowUpActions.jsx` | The submit, review and meeting-time icons and dialogs, shared by the tab and the meeting page. Every unsettled action offers the reviewer accept, reject or a follow-up meeting; in the meeting record an Open one also has edit and remove icons. |
| `MeetingDetails.jsx` | Meeting card (name, status and the icons reschedule, switch mode, calendar file and cancel on one row; facts), record card, history card with a vertical timeline: numbered bubbles below each other, each with its action, detail, person and time beside it in aligned columns (stacked on a phone). |
| `RescheduleView.jsx` | Open times of the host; a row or its icon opens a confirmation, which asks for the mode only when the time offers both. |
| `MeetingDialogs.jsx` | Cancel and switch dialogs. |
| `MeetingRecordCard.jsx` | The host's record form (Notes; open follow-ups editable, submitted and reviewed ones listed with their icons); read-only notes for other staff; follow-ups with their status and icons for whoever booked. |
| `ReminderPreferencesCard.jsx` | One card with **Meeting reminders** (24 hours, 1 hour, custom) and beside it **Follow-up reminders** (3 days, 1 day, custom days, and the hour and minute to send them), in a wider column, stacked on narrow screens, with one Save icon at the top right. In each section the reminder times are on one line and the fields for a new one on the next; follow-ups have "Send at" beside their reminder times, since it sets when those are sent. The follow-up note is kept short, to fit one desktop line; shown on Calendar Sync, which every role with meetings reaches from the sidebar. |
| `LoadState.jsx` | Shared loading and retry states (`useLoad`). |
| `meetings.css` | Styles of these views. |

## Buttons
The main buttons of these views are olive (`.btn.meetings__primary`); row and card actions are icon buttons (`components/common/Icons`). Calendar Sync keeps its Google Calendar title, status and buttons on one row.

## Service and utility
- `services/meetingService.js`: the calls of [`docs/api/meetings.md`](../../api/meetings.md).
- `utils/meetingFormat.js`: dates in university time, mode and status labels, reminder labels, saving the calendar file.
