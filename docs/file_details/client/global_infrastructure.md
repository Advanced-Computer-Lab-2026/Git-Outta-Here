# Global Infrastructure & Common UI

The shared frontend foundation: global state, the app shell used by every role, the centralized styles, and the common components. Styling rules are in [../../frontend/styling.md](../../frontend/styling.md).

## 1. Global state and logic

- **`context/AuthContext.jsx`**: signed-in user and session; `useAuth()` (`hooks/useAuth.js`) exposes `{ user, login(email, password), logout(), loading }`.
- **`context/NotificationContext.jsx`**: alert state and unread counts; subscribes to Socket.IO through `services/realtime.js`.
- **`context/ToastContext.jsx`** with **`components/common/Toast/MessageSlot.jsx`** and **`components/common/Message/Message.jsx`**: one message at a time. `showToast(type, message, title?)`, `showSuccess(message, title?)` and `showError(message, title?)` show a `success` or `error` message (an empty message dismisses it) in the slot at the top of the page content, which `AppShell` renders, so it is as wide as the table below it. A page can render `<MessageSlot inline />` right above its table or card instead (the shell's slot then stays empty), so the message appears next to what caused it. A success hides itself after 7 seconds, an error after 12, `dismissToast` or the × closes it early, and a message older than 1.5 seconds is cleared on a page change. Without a shell (sign in, reset password) `ToastContainer.jsx` shows the same banner at the top of the screen. `Notice` (administrator `ui`) is a wrapper around `Message` for in-page banners.
- **`hooks/useNotifications.js`**: hook for reading and triggering notifications.
- **`hooks/useSessionState.js`**: `useSessionState(key, initial)` is `useState` kept in `sessionStorage` (key prefix `listState:`), so a list keeps its search and filters when the user opens a row and comes back in the same tab. Storage errors fall back to the initial value. `clearListState()` removes every saved list state; `clearAuthSession` calls it on sign-out. An optional third argument wins over the saved value (a `?status=` dashboard link, or filters already in the URL on the activity-history pages). Every list page keeps its applied search and filters this way (drawer drafts open with the applied filters ticked): the student lists (administrator, coordinator, advisor), courses, offerings (also the chosen term), users, terms, advisors, advisor assignment, pending work, slot-change, mandatory-removal, extra-hours, exit-exam and graduation-plan requests, extra-hours financials, activity history, group schedules (major), the advisee picker, notifications, and the student's registered courses and financial hub. Shared components key their state by route, so each role keeps its own.
- **`services/api.js`**: base Axios instance. `baseURL` comes from `VITE_API_URL`; a request interceptor adds `Authorization: Bearer <token>` from `services/authStorage.js`. `vite.config.js` also proxies `/api` to `http://localhost:5000` for development.

## 2. App shell (`components/layout/`)

One layout serves all four roles. `AdminLayout`, `AdvisorLayout`, `CoordinatorLayout` and `StudentLayout` are wrappers of the form `<AppShell config={roleConfig}>{children}</AppShell>`; routes and the coordinator pages that draw their own shell import the wrappers.

**`AppShell.jsx`** (`{ config, children }`)
- Reads the route (`useLocation`) and the user (`useAuth`).
- Renders `AppSidebar`, a top bar (back button, `<h1>` page title, `NotificationBell`, `AccountMenu`), the `<main>` content area and, while open, `LogoutDialog`.
- Sets `data-role="admin|advisor|coordinator|student"` on the root `.app-shell` element.
- The back button is hidden on the dashboard (`pathname === config.homePath`). A page can hold it with `useBackGuard(guard)` (`PageTitleContext.js`, `BackGuardContext`): `guard(proceed)` returns true to take over and calls `proceed()` later (the advising schedule Slots page asks to save the draft first), or false to let Back run at once. The display name is `user.name`, then `fullName`, then `email`, then the role label.
- Logging out calls `logout()` and navigates to `/login` with `replace`.

**Role config** (`components/layout/roles/<role>.js`, default export)

| Field | Meaning |
| :--- | :--- |
| `role`, `roleLabel` | Value of `data-role`; display name ("Administrator", "Advisor", ...). |
| `homePath`, `profilePath` | Dashboard route (brand link, "is dashboard" check) and account details route. |
| `getNavigationGroups(user)` | `[{ key, label, items: [{ to, label, match? }] }]`. The student config returns a longer list for `studentType === 'ADVISING'`. |
| `isItemActive(pathname, item)` | When a link is highlighted. |
| `endPaths` | Links that only match their exact path (NavLink `end`). |
| `syncOpenGroup` | Re-open the active group on every navigation (administrator only). |
| `getPageTitle(pathname)` | Text of the top bar `<h1>`. |
| `onBack({ navigate, pathname, search, locationKey })` | Back button behaviour (administrator: fixed parent routes; advisor: parent route per page; coordinator and student: browser history, falling back to the dashboard). Inside a student's advising schedule builder, advisor and coordinator both use `roles/scheduleBuilderBack.js`: Slots → Eligible courses → Mandatory courses → the advisee list; from a processed schedule (`&page=processed`) Back goes straight to the advisee list. |
| `backLabel` | `aria-label` of the back button. |
| `showTopbar(pathname)` | Optional: return false to hide the top bar on a page that draws its own. No role uses it now. |
| `getMenuRoleLabel(user)` | Optional. The student config returns "Advising Student" or "Normal Student". |

**Other files**
- `AppSidebar.jsx`: brand link, navigation groups (one open at a time; a toggle opens or closes the group), and the identity link to the profile page.
- `AccountMenu.jsx`: avatar button; closes on Escape or an outside click; "Account Details" navigates to `profilePath`, "Log out" calls `onLogoutClick`.
- `ConfirmDialog` (`components/common/ConfirmDialog/ConfirmDialog.jsx`) has an optional `showClose` prop: an x at the top right of the dialog (32px, 6px radius, hover tint, as the Filters panel x; its centre sits on the eyebrow line) that calls `onDismiss`; with `cancelLabel` and `confirmLabel` both null no button row is drawn and the x is the only way out. Only the schedule builder's "Fix before sending" dialog uses it so far.
- `LogoutDialog.jsx` (`{ idPrefix, roleLabel, onCancel, onConfirm }`): renders the shared `ConfirmDialog` with the eyebrow "<role> Account", the title "Log out?" and a danger confirm; Escape, a backdrop click or Cancel call `onCancel`.
- `layoutUtils.js`: `getInitials(name)` returns the first letter of the first and last word, upper-cased.

## 3. Centralized styles (`styles/`)

`styles/main.css` is imported first in `main.jsx` and loads, in order, `tokens.css`, `components/button.css`, `components/filter-bar.css`, `components/filter-drawer.css`. The other shared sheets are imported by the component that uses them (for example `Table.jsx` imports `table.css`, `AppShell.jsx` imports the shell, account-menu and confirm-dialog sheets).

| File | Contents |
| :--- | :--- |
| `tokens.css` | Colours (two families: neutral and warm), type scale, radius, shadow, spacing. |
| `legacy-aliases.css` | The old `--admin-*` variables defined once on `.app-shell` from the tokens. Delete a line once no stylesheet reads it. |
| `layout/app-shell.css` | Sidebar, navigation, top bar, content area; administrator-only differences are scoped with `[data-role='admin']`. |
| `components/button.css` | `.btn` with `--primary`, `--secondary`, `--accent`, `--danger`, `--success`, sizes `--sm` and `--xs`; `.chip` (`is-active`); `.icon-btn` (`--lg`, `is-danger`). Ends with one shared hover rule for every olive button (Apply Filters, Save / Create / Next, Offer Course, dialog primary confirm) that sets `--color-primary-hover`; add a new olive button's selector there. |
| `components/table.css` | `.data-table` and the `data-table--card` variant. |
| `components/filter-bar.css` | `.filter-bar`, its fields and `.active-filters`. |
| `components/filter-drawer.css` | `.filter-drawer`, `.drawer-group`, `.drawer-option`, `.filter-trigger`. |
| `components/account-menu.css`, `confirm-dialog.css`, `search-field.css`, `select-filter.css` | The matching components. |
| `themes/` | Material 3 exports (light, dark, contrast). Not imported; see `themes/README.md`. |

## 4. Common components (`components/common/`)

- **Table** (`Table/Table.jsx`): `{ columns, data, keyField = 'id', minWidth, className, onRowClick, rowClassName, rowTitle, emptyMessage }`. `rowTitle` (a string or `(row) => string`) sets each row's hover tooltip; `onRowHover(row)` is called when the pointer enters a row. Each column is `{ key, title, render?(value, row), nowrap?, minWidth?, align? }`; `align: 'center'` centres the column's header and cells (`data-table__cell--center`). Renders an empty-state row when `data` is empty. A row with `onRowClick` is focusable and activates on click, Enter or Space, except when the click lands on a button, link or input inside the row. Dynamic sizes are passed as CSS variables (`--table-min-width`, `--cell-min-width`).
- **SearchBar** (`{ value, onChange, placeholder, id }`) and **Filter** (`{ options, selected, onChange, label, className }`): search input and labelled dropdown; both use their own stylesheet.
- **FilterDrawer** (`FilterDrawer/FilterDrawer.jsx`): default export `FilterDrawer({ isOpen, onClose, groups, selected, onToggle, onApply, onClear, canApply })` and named export `FilterTrigger({ count, onClick })`, an icon-only button (the funnel `FilterIcon` from `Icons/Icons.jsx`, tooltip and aria-label "Filters", grey like the other icons (#7c7767); the count of applied filters is a small olive circle (the primary colour) on its top right corner, placed like the unread count on the notification bell) used on every administrator, coordinator, advisor and student filter bar. Groups with more than six options get a search box and a "Show all" toggle.
- **Feedback**: `Loading`, `StatusBadge` (colour per status), `Modal`, `NotificationBell`.
- **Notifications**: `NotificationsView` renders the shared bell/list page for every portal. Clicking an item marks it read and deep-links by role: students use `STUDENT_ROUTES`; advisors use `ADVISOR_ROUTES` for Req. 119 events (`ADVISOR_ASSIGNED` → `/advisor/students`, `SLOT_CHANGE` → `/advisor/requests/slot-changes`) and Req. 121 advising-deadline reminders (`ADVISOR_DEADLINE_REMINDER` → `/advisor/students`, the advising roster for open schedules); coordinators use `COORDINATOR_ROUTES` for Req. 120 action requests and Req. 121 reminders (`ADVISOR_DEADLINE_REMINDER` → `/coordinator/pending-work`). The page's filters are the shared `chip` (the same as the Academic Terms status filter) and "Mark all as read" is the same button as Create Term (black, 40px, 6px radius, 14px text); both toolbars align to the list edges. The bell popup's close button (`notification-bell__overlay-close`) is styled like the Filters panel's (`filter-drawer__close`): 32px, 6px radius, tinted hover.
- **Specialized**: `StudentManagement` (student records list for administrator and coordinator: search, filters and filter chips over a table of Full Name, Email, Student ID and Student Type; clicking a row opens the student details page). The search and applied filters are saved per role with `useSessionState`, so returning from a student shows the same filtered list. The advisor list (`pages/advisor/StudentsPage.jsx`) does the same with its search, Major/Advisor filters and drawer filters; a `?advisor=<id>` link from an advisor profile replaces them with a fresh list for that advisor.
- **Coordinator student details** (`pages/coordinator/StudentDetailsPage.jsx`, Req. 6, 9, 14, 59): the same account card, tabs and schedule card as the administrator page, plus what only the Coordinator does. The details card has no buttons and there is no separate advisor card. For advising students, the *Advising details* tab shows the assigned advisor with a small pencil icon beside the name. The icon opens the advisor assignment page (`/coordinator/students/:id/advisor`, `pages/coordinator/AdvisorAssignmentPage.jsx`, Req. 14): a search box and a table of the active advisors (name, email, action) with an Assign / Reassign button per row (the current advisor's button reads "Assigned" and is disabled; a confirmation in the shared `ConfirmDialog` comes first, and the schedule, requests, plans and advisor history are kept), then, under a horizontal line, the advisor history table (current and former advisors with assigned and removed dates). The page has no headings of its own. Its top bar reads "Advisor Assignment · <student>" and Back returns to the student. The schedule card header holds icons: **Academic records** (advising students only, opens `/coordinator/students/:id/academic-records`) and the scheduling history icon, which opens `/coordinator/students/:id/history`, the same page as the administrator's (its details links stay in the coordinator portal). Back goes to the page the user came from (the coordinator shell uses the browser history, so a page reached from Pending Work, a list, a notification or another student page returns there). Only a page opened directly, with no history, goes up one level: history, academic records and advisor assignment to the student, a student to the list, an advisor to the advisors list, a financial record's history to its details and then to the list, a removal request to its list.
- **Coordinator Pending Work** (`pages/coordinator/PendingWorkDashboard.jsx`, Req. 122): one row per request or plan waiting for the Coordinator, with the student's name, ID and type, an **Awaiting your action** column in plain text (slot change, extra hours, course removal, exit exam, graduation plan, or financial reversal for a cancelled request that was paid or deferred). A course removal reads "Course removal · CSEN 301" so two removals of one student can be told apart. Everything listed is waiting, so there is no status column, workflow status or blocking step. A student with two requests has two rows. A row opens that request (or the financial record), not the student. The search box and the *Group by* select (student type, request type, advisor) work like the other filters: each shows as a bubble with a x under the bar, plus **Clear All**; grouping splits the table into sections with a plain title (no count), 12px above its table and 24px between sections. Pages opened from here are given `from: /coordinator/pending-work` in the router state, so the sidebar keeps Pending Work highlighted and Back returns to it; the same pages opened from the sidebar lists return to their list. It loads through `coordinatorService.getPendingWork()`; if one source fails, the rest still shows and a message names the failed one.
- **Schedules never show the instructor.** The shared `ScheduleGrid` cell holds the course code, course name, type, room and (when asked) the group; it has no instructor option.
- **Coordinator advisors** (`pages/coordinator/AdvisorsPage.jsx`, Req. 11, 12): the same design as the administrator Users page (filter bar with search and status, status text, a switch in the Action column). Turning a switch on adds the advisor or sends the invitation; turning an active one off asks first in the shared `ConfirmDialog`. Success and error messages appear above the table. Clicking a row opens the advisor details page (`/coordinator/advisors/:id`, `pages/coordinator/AdvisorDetailsPage.jsx`): the same account card as the advisor's own profile (name, email, status, role, current term, member since) with the students assigned to that advisor in a table under it; a student row opens the student's details.
- **Administrator student details** (`pages/administrator/StudentDetailsPage.jsx`, Requirement 6 and 59): one account-style card with the name, email and active status on top and four tabs: *Account details* (student type, student since, current term), *Academic details* (student ID, major, current semester, study group, academic standing), *Workflow details* (workflow status, blocking step, last update with time) and, for advising students only, *Advising details* (assigned advisor, advisor email, advisor since, advising reason, credit-hour allowance, bachelor-project eligibility, loaded from `GET /students/advising-details/:id`). Below it the schedule card (shared `ScheduleGrid`), titled by the schedule's own state, with the scheduling history icon. The workflow status is the system-calculated `workflowStatus`, not the schedule's state; a status inside a field is coloured text with no dot, like Academic standing (the header's Active keeps its dot).

## 5. Utils

- **`utils/dateUtils.js`**: formatting for academic terms and timestamps.
- **`utils/formatUtils.js`**: string, currency and sidebar-name formatting (`formatSidebarName`).

## Functionality

1. **Unified API layer**: every service uses `api.js`, so authentication and error handling are the same.
2. **Real-time notifications**: the bell updates through Socket.IO on every page.
3. **Consistent UI**: all roles share the shell, tables, buttons, filters and dialogs from sections 2 to 4, so the portals look and behave the same.
