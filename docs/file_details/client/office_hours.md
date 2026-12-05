# Office Hours and Meetings Frontend (Req. 149-155)

## Routes
| Route | Component | Role |
| :--- | :--- | :--- |
| `/student/office-hours`, `/advisor/office-hours`, `/coordinator/office-hours` | `components/meetings/OfficeHoursView.jsx` | tabs, selected by `?tab=` |
| `/<role>/office-hours/:meetingId` | `components/meetings/MeetingDetails.jsx` | one meeting |
| `/advisor/calendar`, `/coordinator/calendar`, `/student/calendar` | `pages/student/CalendarSyncPage.jsx` | connection and reminders |
| `/student/calendar/callback` | `routes/CalendarCallback.jsx` | forwards Google's one return address to the signed-in role's Calendar Sync page, keeping the query |

**Office Hours** is in the sidebar of advising students, advisors and coordinators; **Calendar Sync** was added for advisors and coordinators.

## Tabs
| Role | Tabs |
| :--- | :--- |
| Advising Student | Book a Meeting, My Meetings, Follow-up Actions |
| Advisor | Meetings, My Availability, Book a Coordinator |
| Coordinator | My Meetings, My Availability, Advising Meetings (every student meeting, read-only) |

## Components (`components/meetings/`)
| File | What it does |
| :--- | :--- |
| `AvailabilityTab.jsx` | My upcoming times in the shared table; publish and edit in a dialog (date, start and end with the shared `DatePicker` and `TimePicker`, mode, location, weekly repeat); edit and withdraw icons in the Actions column. |
| `BookingTab.jsx` | Open times; the booking dialog asks for the mode and a reason. |
| `MeetingsTab.jsx` | Search, the filter drawer (When, Status, Mode), filter tags, rows that open a meeting. |
| `FollowUpsTab.jsx` | The student's follow-up actions, open ones first. |
| `MeetingDetails.jsx` | Meeting card (facts, pending request, calendar file, cancel, switch, reschedule, accept, decline, withdraw), record card, history card. |
| `MeetingDialogs.jsx` | Cancel, reschedule, switch and accept-with-location dialogs. |
| `MeetingRecordCard.jsx` | The host's record form; read-only notes for other staff; follow-ups for the student. |
| `ReminderPreferencesCard.jsx` | 24 hours, 1 hour and custom times; shown on Calendar Sync. |
| `LoadState.jsx` | Shared loading and retry states (`useLoad`). |
| `meetings.css` | Styles of these views. |

## Service and utility
- `services/meetingService.js`: the calls of [`docs/api/meetings.md`](../../api/meetings.md).
- `utils/meetingFormat.js`: dates in university time, mode and status labels, reminder labels, saving the calendar file.
