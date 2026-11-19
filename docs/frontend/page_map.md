# Application Page Map

This document lists all the available pages in the University Advising System and their corresponding URLs.

## 🔐 Authentication
| Page | URL | Access |
| :--- | :--- | :--- |
| Login | `/login` | Public |
| Forgot Password | `/forgot-password` | Public |
| Reset Password | `/reset-password` | Public |
| Setup Password | `/setup-password` | Public |

## 🎓 Student Portal
| Page | URL | Access |
| :--- | :--- | :--- |
| Student Dashboard | `/student/dashboard` | Student |
| Profile Page | `/student/profile` | Student |
| Courses List | `/student/courses` | Student |
| Weekly Schedule | `/student/schedule` | Student |
| Academic Transcript | `/student/transcript` | Student |
| Graduation Progress | `/student/graduation` | Student |
| My Requests | `/student/requests` | Student |
| Digital Wallet | `/student/wallet` | Student |
| Notifications | `/student/notifications` | Student |
| Calendar Sync | `/student/calendar` | Student |
| Calendar OAuth Callback | `/student/calendar/callback` | Student |

### Notification delivery (Reqs 117 / 119 / 120 / 121)

`NotificationsView` is shared by every portal. Req. 117 events target Normal and Advising students, Req. 119 adds advisor-facing events for student assignments and advisee slot-change submissions/withdrawals, Req. 120 adds coordinator-facing action requests, and Req. 121 adds advisor/coordinator reminders for assigned advising schedules that remain open before the advising deadline.

- **Live updates:** after login, `NotificationContext` opens a Socket.IO connection through `services/realtime.js`, authenticated with the stored JWT. A `notification:new` event prepends the item and updates the bell badge with no refresh; every reconnect refetches `GET /api/notifications` so nothing created while offline is lost.
- **Deep links:** clicking a notification marks it read and navigates by role and `type`:
  | Role | Type | Destination |
  | :--- | :--- | :--- |
  | Student | `SWAP_REQUEST`, `SLOT_CHANGE` | `/student/requests` |
  | Student | `SCHEDULE` | `/student/schedule` |
  | Student | `EXTRA_HOURS` | `/student/extra-hours` |
  | Student | `PAYMENT`, `DEFERRED_CHARGE`, `REFUND` | `/student/finances` |
  | Student | `GRADUATION_PLAN`, `EXIT_EXAM` | `/student/graduation` |
  | Student | `PROBATION_WARNING` | `/student/profile` (shows the current academic standing) |
  | Advisor | `ADVISOR_ASSIGNED` | `/advisor/students` |
  | Advisor | `SLOT_CHANGE` (`SUBMITTED` / `WITHDRAWN`) | `/advisor/requests/slot-changes` |
  | Advisor | `ADVISOR_DEADLINE_REMINDER` | `/advisor/students` (advising roster for open schedules) |
  | Coordinator | `GRADUATION_PLAN` (`SUBMITTED`) | `/coordinator/graduation-plans` |
  | Coordinator | `EXIT_EXAM` (`SUBMITTED`) | `/coordinator/requests/exit-exams` |
  | Coordinator | `MANDATORY_REMOVAL` (`SUBMITTED`) | `/coordinator/requests/mandatory-removal` |
  | Coordinator | `EXTRA_HOURS` (`SUBMITTED`) | `/coordinator/requests/extra-hours` |
  | Coordinator | `REFUND` (`REVERSAL_REQUESTED`) | `/coordinator/extra-hours-financials` |
  | Coordinator | `ADVISOR_DEADLINE_REMINDER` | `/coordinator/pending-work` |
- **Filters:** All / Unread plus one chip per type actually present. Filtering is client-side; the API also supports `?type=` for server-side filtering.

## 👨‍🏫 Advisor Portal
| Page | URL | Access |
| :--- | :--- | :--- |
| Advisor Dashboard | `/advisor/dashboard` | Advisor |
| Students Roster | `/advisor/students` | Advisor |
| Student Details | `/advisor/students/:id` | Advisor |
| Schedule Builder | `/advisor/schedule-builder` | Advisor |
| Pending Requests | `/advisor/requests` | Advisor |
| Graduation Plans | `/advisor/graduation-plans` | Advisor |

## ⚙️ Coordinator Portal
| Page | URL | Access |
| :--- | :--- | :--- |
| Coordinator Dashboard | `/coordinator/dashboard` | Coordinator |
| Student Management | `/coordinator/students` | Coordinator |
| Advisor Management | `/coordinator/advisors` | Coordinator |
| Global Requests | `/coordinator/requests` | Coordinator |
| Graduation Oversight | `/coordinator/graduation-plans` | Coordinator |
| Financial Records | `/coordinator/financials` | Coordinator |
| Activity History | `/coordinator/activity` | Coordinator |

## 🛠️ Administrator Portal
| Page | URL | Access |
| :--- | :--- | :--- |
| Admin Dashboard | `/admin/dashboard` | Administrator |
| Student Directory | `/admin/students` | Administrator |
| Student Details | `/admin/students/:id` | Administrator |
| User Management | `/admin/users` | Administrator |
| Academic Terms | `/admin/terms` | Administrator |
| Course Catalog | `/admin/courses` | Administrator |
| Course Offerings | `/admin/offerings` | Administrator |
| Create Course Offering | `/admin/offerings/new` | Administrator |
| Offering Details | `/admin/offerings/:id` | Administrator |
| Bulk Course Import | `/admin/import` | Administrator |
| Account Details | `/admin/profile` | Administrator |
| Notifications | `/admin/notifications` | Administrator |
| Student Schedule | `/admin/schedule/:studentId` | Administrator |

## 🧩 Shared List Experience (Unified Search & Filters)

Every list page migrated onto the finished design shares one filter implementation, so the search bar, top card, add-filter side panel, and active-filter chips read as a single system:

- **Top card** — the filter bar is a section with the `sf-toolbar` class: a labeled `type="search` input (`sf-field sf-field--grow`) plus the `StudentFilterTrigger` in the `sf-actions` area.
- **Add-filter panel** — the `StudentFilterDrawer` (right-side side panel) receives `groups` as `[{ key, label, options: [{ label, value }] }]`. Changes are drafts until **Apply Filters** (the button is disabled until `canApply`); closing the panel without applying discards drafts.
- **Active filters** — an `sf-active` row renders one `sf-chip` per applied filter (search, status, advisor, course, date) with a per-chip remove control, followed by an `sf-clear-all` button.
- **Clear all** — resets the search query and every applied filter, and reseeds the drawer drafts.

Pages currently running this unified pattern:

| Portal | Pages |
| :--- | :--- |
| Student | Registered Courses (`/student/registered-courses`) — search-only toolbar with an active-filter chip. |
| Advisor | Exit Exam Requests, Graduation Plans (roster + submitted plans), Extra Hours Requests, Slot Change Requests, Student Registered Courses. |
| Coordinator | Senior Exit Exam Petitions Oversight, Global Requests (slot change), Mandatory Course Removal, Extra Credit Hours Requests, Extra Hours Financials, Schedule Activity History, Graduation Oversight (`SubmittedPlansView`). |

Out of scope for the unified pattern (kept their existing design): notifications filters, course catalog/offerings filters, auth screens, and detail modals.


### Administrator Navigation and Layout

Administrator pages share one application shell with a persistent sidebar, in-app back navigation, notifications, and logout in the top bar. The sidebar groups routes into **Overview**, **People** (students and user accounts), and **Academic** (terms, course catalog, offerings, and bulk import). The signed-in person's name and Administrator role appear at the bottom of the sidebar.

Student and offering rows lead to their dedicated detail pages; the in-app back control returns to the corresponding directory. Offering creation uses a dedicated page, while editing uses a shared modal and slot management remains on the offering details page. The shell uses Inter, an 8px spacing rhythm, and a restrained black, white, and pastel-yellow palette. Destructive actions use custom confirmation UI rather than browser dialogs.
