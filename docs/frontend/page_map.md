# Application Page Map

Every route of the client, generated from `client/src/routes/AppRoutes.jsx`. For each page the table shows the layout wrapper, the page component, the shared components it renders (found by following imports) and the services it calls (Page → Component → Service → API). The endpoints behind each service are listed at the end.

Access: **Public** needs no sign-in; the portals use `ProtectedRoute` (valid session) plus `RoleRoute` (role check). Student, advisor, coordinator and administrator layouts are all `AppShell` with a role configuration (see [styling.md](styling.md) and `components/layout/`).

## Authentication

| Route              | Access | Page component       | Layout | Shared components    | Services      |
| :----------------- | :----- | :------------------- | :----- | :------------------- | :------------ |
| `/login`           | Public | `LoginPage`          | –      | `LoginForm`          | –             |
| `/forgot-password` | Public | `ForgotPasswordPage` | –      | `ForgotPasswordForm` | `authService` |
| `/reset-password`  | Public | `ResetPasswordPage`  | –      | `ResetPasswordForm`  | `authService` |
| `/setup-password`  | Public | `SetupPasswordPage`  | –      | –                    | `authService` |

## Student

| Route                                           | Access  | Page component                                  | Layout          | Shared components                                                                                                          | Services                                           |
| :---------------------------------------------- | :------ | :---------------------------------------------- | :-------------- | :------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------- |
| `/student/dashboard`                            | Student | `StudentDashboard`                              | `StudentLayout` | `AccountProfileView`, `ProfileSchedule`, `ProfileView`                                                                     | `profileService`, `scheduleService`, `termService` |
| `/student/profile`                              | Student | `ProfilePage`                                   | `StudentLayout` | `AccountProfileView`, `ProfileSchedule`, `ProfileView`                                                                     | `profileService`, `scheduleService`, `termService` |
| `/student/courses`                              | Student | `CoursesPage`                                   | `StudentLayout` | –                                                                                                                          | `authStorage`                                      |
| `/student/academic-records`                     | Student | `StudentAcademicRecordsView` (`studentId="me"`) | `StudentLayout` | –                                                                                                                          | `authStorage`                                      |
| `/student/schedule`                             | Student | `WeeklySchedule`                                | `StudentLayout` | `Modal`, `SlotChangeStatus`, `SlotRequestDetailsModal`, `Table`, `ToastContainer`, `WeeklySchedule`                        | `scheduleService`                                  |
| `/student/swaps`                                | Student | `StudentSwaps`                                  | `StudentLayout` | `AdminCard`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `Table`, `ToastContainer`                                | `scheduleService`                                  |
| `/student/swaps/request`                        | Student | `StudentRequestSwap`                            | `StudentLayout` | `AdminCard`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `SwapScheduleCarousel`, `ToastContainer`                 | `scheduleService`                                  |
| `/student/registered-courses`                   | Student | `StudentRegisteredCourses`                      | `StudentLayout` | `SearchBar`, `Table`                                                                                                       | `scheduleService`                                  |
| `/student/registered-courses/:courseCode`       | Student | `StudentRegisteredCourseSlots`                  | `StudentLayout` | –                                                                                                                          | `scheduleService`                                  |
| `/student/registered-courses/:courseCode/slots` | Student | `StudentRegisteredCourseSlots`                  | `StudentLayout` | –                                                                                                                          | `scheduleService`                                  |
| `/student/transcript`                           | Student | `TranscriptPage`                                | `StudentLayout` | –                                                                                                                          | `authStorage`                                      |
| `/student/graduation`                           | Student | `GraduationPage`                                | `StudentLayout` | –                                                                                                                          | `graduationService`                                |
| `/student/requests`                             | Student | `StudentRequestsPage`                           | `StudentLayout` | `Modal`, `Payment`, `PaymentReceipt`, `SlotChangeStatus`, `SlotRequestDetailsModal`, `Table`, `ToastContainer`             | `extraHoursService`, `scheduleService`             |
| `/student/preferences`                          | Student | `PreferencesPage`                               | `StudentLayout` | `Modal`, `ToastContainer`                                                                                                  | `api`, `scheduleService`                           |
| `/student/calendar`                             | Student | `CalendarSyncPage`                              | `StudentLayout` | `AdminCard`, `Loading`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `ToastContainer`                              | `calendarService`                                  |
| `/student/calendar/callback`                    | Student | `CalendarSyncPage`                              | `StudentLayout` | `AdminCard`, `Loading`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `ToastContainer`                              | `calendarService`                                  |
| `/student/notifications`                        | Student | `NotificationsView`                             | `StudentLayout` | `NotificationsView`                                                                                                        | –                                                  |
| `/student/finances`                             | Student | `StudentFinancialHub` (`mode="wallet"`)         | `StudentLayout` | `AdminCard`, `ExtraHoursDecisionHistory`, `Notice`, `PageHeading`, `Payment`, `PaymentReceipt`, `PillButton`, `StateBlock` | `api`, `extraHoursService`                         |
| `/student/wallet`                               | Student | `StudentFinancialHub` (`mode="wallet"`)         | `StudentLayout` | `AdminCard`, `ExtraHoursDecisionHistory`, `Notice`, `PageHeading`, `Payment`, `PaymentReceipt`, `PillButton`, `StateBlock` | `api`, `extraHoursService`                         |
| `/student/extra-hours`                          | Student | `StudentFinancialHub` (`mode="extra-hours"`)    | `StudentLayout` | `AdminCard`, `ExtraHoursDecisionHistory`, `Notice`, `PageHeading`, `Payment`, `PaymentReceipt`, `PillButton`, `StateBlock` | `api`, `extraHoursService`                         |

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

## Advisor

| Route                                       | Access  | Page component                        | Layout          | Shared components                                                                                                                                                                                                                                  | Services                                          |
| :------------------------------------------ | :------ | :------------------------------------ | :-------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ |
| `/advisor/dashboard`                        | Advisor | `AdvisorDashboard`                    | `AdvisorLayout` | –                                                                                                                                                                                                                                                  | –                                                 |
| `/advisor/students`                         | Advisor | `AdvisorStudentsPage`                 | `AdvisorLayout` | `Filter`, `FilterDrawer`, `SearchBar`, `Table`                                                                                                                                                                                                     | `authStorage`                                     |
| `/advisor/students/:id`                     | Advisor | `AdvisorStudentDetailsPage`           | `AdvisorLayout` | `ProfileView`, `ToastContainer`                                                                                                                                                                                                                    | `authStorage`, `profileService`, `studentService` |
| `/advisor/students/:id/academic-records`    | Advisor | `AdvisorStudentAcademicRecordsPage`   | `AdvisorLayout` | –                                                                                                                                                                                                                                                  | `authStorage`                                     |
| `/advisor/schedule-builder`                 | Advisor | `ScheduleBuilderPage`                 | `AdvisorLayout` | `AdviseePicker`, `BachelorProjectCard`, `ConfirmRemovalDialog`, `CoursesScreen`, `CreditHoursCard`, `Filter`, `Notice`, `ProcessedScheduleScreen`, `RemovalRequestDialog`, `ScheduleBuilder`, `SearchBar`, `SlotsScreen`, `Table`, `TemplateGrid`, `ToastContainer`, `WeeklySchedule` | `advisorService`, `studentService`, `termService` |
| `/advisor/schedule/:studentId`              | Advisor | `WeeklySchedule`                      | `AdvisorLayout` | `Modal`, `SlotChangeStatus`, `SlotRequestDetailsModal`, `Table`, `ToastContainer`, `WeeklySchedule`                                                                                                                                                | `scheduleService`                                 |
| `/advisor/requests`                         | Advisor | `AdvisorRequestsPage`                 | `AdvisorLayout` | –                                                                                                                                                                                                                                                  | –                                                 |
| `/advisor/requests/slot-changes`            | Advisor | `AdvisorSlotChangeRequestsPage`       | `AdvisorLayout` | `AdminCard`, `FilterDrawer`, `Notice`, `PageHeading`, `PillButton`, `SlotChangeRequestsPage`, `SlotChangeStatus`, `StateBlock`                                                                                                                     | `advisorService`                                  |
| `/advisor/requests/slot-changes/:requestId` | Advisor | `AdvisorSlotChangeRequestDetailsPage` | `AdvisorLayout` | `AdminCard`, `CourseSlotSchedule`, `Notice`, `PageHeading`, `PillButton`, `SlotChangeRequestDetails`, `SlotChangeStatus`, `StateBlock`                                                                                                             | `advisorService`                                  |
| `/advisor/graduation-plans`                 | Advisor | `AdvisorGraduationPlansPage`          | `AdvisorLayout` | `FilterDrawer`, `PlanDetailsDrawer`, `SubmittedPlansView`                                                                                                                                                                                          | `advisorService`, `graduationService`             |
| `/advisor/requests/exit-exams`              | Advisor | `AdvisorExitExamRequestsPage`         | `AdvisorLayout` | `FilterDrawer`                                                                                                                                                                                                                                     | `advisorService`                                  |
| `/advisor/requests/extra-hours`             | Advisor | `AdvisorExtraHoursRequestsPage`       | `AdvisorLayout` | `AdminCard`, `ExtraHoursDecisionHistory`, `FilterDrawer`, `Loading`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `Table`                                                                                                                  | `advisorService`, `extraHoursService`             |
| `/advisor/profile`                          | Advisor | `AdvisorProfilePage`                  | `AdvisorLayout` | `AccountProfileView`, `AdvisorStudentsCard`, `ProfileView`                                                                                                                                                                                         | `advisorService`, `profileService`, `termService` |
| `/advisor/notifications`                    | Advisor | `NotificationsView`                   | `AdvisorLayout` | `NotificationsView`                                                                                                                                                                                                                                | –                                                 |

## Coordinator

| Route                                                | Access      | Page component                                    | Layout              | Shared components                                                                                                                                                                                                                                  | Services                                                                                                                                  |
| :--------------------------------------------------- | :---------- | :------------------------------------------------ | :------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| `/coordinator/dashboard`                             | Coordinator | `CoordinatorDashboard`                            | –                   | `AdminCard`, `Notice`, `NotificationBell`, `NotificationsView`, `PageHeading`, `PillButton`, `StateBlock`                                                                                                                                          | `adminService`, `coordinatorService`                                                                                                      |
| `/coordinator/students`                              | Coordinator | `CoordinatorStudentsPage`                         | `CoordinatorLayout` | `Filter`, `FilterDrawer`, `SearchBar`, `StatusBadge`, `StudentManagement`, `Table`                                                                                                                                                                 | `studentService`                                                                                                                          |
| `/coordinator/students/:id`                          | Coordinator | `CoordinatorStudentDetailsPage`                   | `CoordinatorLayout` | `ConfirmDialog`, `ScheduleGrid`                                                                                                                                                                                                                    | `scheduleService`, `studentService`, `termService` |
| `/coordinator/students/:id/history`                  | Coordinator | `StudentScheduleHistoryPage` (shared with administrator) | `CoordinatorLayout` | `Filter`, `SearchBar`, `Table` | `activitylogService`, `studentService` |
| `/coordinator/students/:id/academic-records`         | Coordinator | `AdvisorStudentAcademicRecordsPage`               | `CoordinatorLayout` | –                                                                                                                                                                                                                                                  | `authStorage`                                                                                                                             |
| `/coordinator/advisors`                              | Coordinator | `CoordinatorAdvisorsPage`                         | –                   | `ConfirmDialog`, `MessageSlot`, `Table`                                                                                                                                                                                                            | `coordinatorService`                                                                                                                      |
| `/coordinator/advisors/:id` | Coordinator | `AdvisorDetailsPage` | `CoordinatorLayout` | `StatusText`, `Table` | `coordinatorService`, `termService` |
| `/coordinator/pending-work`                          | Coordinator | `CoordinatorPendingWorkDashboard`                 | `CoordinatorLayout` | `AdminCard`, `Notice`, `PageHeading`, `PillButton`, `SlotChangeStatus`, `StateBlock`                                                                                                                                                               | `studentService`                                                                                                                          |
| `/coordinator/requests`                              | Coordinator | Redirects to `/coordinator/requests/slot-changes` | –                   | –                                                                                                                                                                                                                                                  | –                                                                                                                                         |
| `/coordinator/requests/mandatory-removal`            | Coordinator | `MandatoryRemovalRequestsPage`                    | `CoordinatorLayout` | `FilterDrawer`, `MandatoryRemovalStatus`, `Notice`, `SearchBar`, `StateBlock`, `Table`                                                                                                                                              | `mandatoryCourseService`                                                                                                                  |
| `/coordinator/requests/mandatory-removal/:requestId` | Coordinator | `MandatoryRemovalRequestDetailsPage`              | `CoordinatorLayout` | `MandatoryRemovalStatus`, `Notice`                                                                                                                                                                                                     | `mandatoryCourseService`                                                                                                                  |
| `/coordinator/requests/slot-changes`                 | Coordinator | `CoordinatorSlotChangeRequestsPage`               | –                   | `AdminCard`, `FilterDrawer`, `Notice`, `NotificationBell`, `NotificationsView`, `PageHeading`, `PillButton`, `SlotChangeRequestsPage`, `SlotChangeStatus`, `StateBlock`                                                                            | `coordinatorService`                                                                                                                      |
| `/coordinator/requests/slot-changes/:requestId`      | Coordinator | `CoordinatorSlotChangeRequestDetailsPage`         | –                   | `AdminCard`, `CourseSlotSchedule`, `Notice`, `NotificationBell`, `NotificationsView`, `PageHeading`, `PillButton`, `SlotChangeRequestDetails`, `SlotChangeStatus`, `StateBlock`                                                                    | `coordinatorService`                                                                                                                      |
| `/coordinator/graduation-plans`                      | Coordinator | `CoordinatorGraduationPlansPage`                  | `CoordinatorLayout` | `FilterDrawer`, `PlanDetailsDrawer`, `SubmittedPlansView`                                                                                                                                                                                          | `graduationService`                                                                                                                       |
| `/coordinator/financials`                            | Coordinator | `FinancialRecordsPage`                            | `CoordinatorLayout` | –                                                                                                                                                                                                                                                  | –                                                                                                                                         |
| `/coordinator/activity/:activityId`                  | Coordinator | `ScheduleActivityDetails` (`role="coordinator"`)  | `CoordinatorLayout` | `ScheduleActivityDetails`                                                                                                                                                                                                                          | `activitylogService`                                                                                                                      |
| `/coordinator/activity`                              | Coordinator | `ActivityHistoryPage`                             | `CoordinatorLayout` | `Filter`, `ScheduleActivityHistory`, `SearchBar`, `Table`                                                                                                                                                                                          | `activitylogService`                                                                                                                      |
| `/coordinator/profile`                               | Coordinator | `CoordinatorProfilePage`                          | `CoordinatorLayout` | `AccountProfileView`, `ProfileView`, `RecentActivityCard`                                                                                                                                                                                          | `activitylogService`, `profileService`, `termService`                                                                                     |
| `/coordinator/notifications`                         | Coordinator | `NotificationsView`                               | `CoordinatorLayout` | `NotificationsView`                                                                                                                                                                                                                                | –                                                                                                                                         |
| `/coordinator/schedule-templates`                    | Coordinator | `ScheduleTemplate`                                | `CoordinatorLayout` | `AdminCard`, `Notice`, `PageHeading`, `PillButton`, `ScheduleTemplate`, `StateBlock`, `Table`, `TemplateGrid`, `ToastContainer`                                                                                                                    | `offeringService`, `templateService`, `termService`                                                                                       |
| `/coordinator/schedule-templates/:id/students`       | Coordinator | `TemplateStudents`                                | `CoordinatorLayout` | `AdminCard`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `Table`, `TemplateStudents`, `ToastContainer`                                                                                                                                    | `templateService`                                                                                                                         |
| `/coordinator/schedule/:studentId`                   | Coordinator | `WeeklySchedule`                                  | `CoordinatorLayout` | `Modal`, `SlotChangeStatus`, `SlotRequestDetailsModal`, `Table`, `ToastContainer`, `WeeklySchedule`                                                                                                                                                | `scheduleService`                                                                                                                         |
| `/coordinator/schedule-builder`                      | Coordinator | `CoordinatorScheduleBuilderPage`                  | `CoordinatorLayout` | `AdviseePicker`, `BachelorProjectCard`, `ConfirmRemovalDialog`, `CoursesScreen`, `CreditHoursCard`, `Filter`, `Notice`, `ProcessedScheduleScreen`, `RemovalRequestDialog`, `ScheduleBuilder`, `SearchBar`, `SlotsScreen`, `Table`, `TemplateGrid`, `ToastContainer`, `WeeklySchedule` | `advisorService`, `studentService`, `termService`                                                                                         |
| `/coordinator/extra-hours-financials`                | Coordinator | `CoordinatorExtraHoursFinancial`                  | `CoordinatorLayout` | `AdminCard`, `ExtraHoursDecisionHistory`, `ExtraHoursFinancialsView`, `FilterDrawer`, `Loading`, `Modal`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `Table`                                                                             | `extraHoursService`                                                                                                                       |
| `/coordinator/requests/extra-hours`                  | Coordinator | `CoordinatorExtraHoursPage`                       | –                   | `AdminCard`, `ExtraHoursDecisionHistory`, `ExtraHoursRequestsPage`, `FilterDrawer`, `Notice`, `NotificationBell`, `NotificationsView`, `PageHeading`, `PillButton`, `StateBlock`                                                                   | `api`, `coordinatorService`, `extraHoursService`                                                                                          |
| `/coordinator/requests/exit-exams`                   | Coordinator | `CoordinatorExitExamRequestsPage`                 | `CoordinatorLayout` | `FilterDrawer`                                                                                                                                                                                                                                     | `coordinatorService`                                                                                                                      |

## Administrator

| Route                           | Access        | Page component                                     | Layout        | Shared components                                                                                      | Services                                                                         |
| :------------------------------ | :------------ | :------------------------------------------------- | :------------ | :----------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| `/admin/dashboard`              | Administrator | `AdminDashboard`                                   | `AdminLayout` | `AdminCard`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`                                       | `adminService`                                                                   |
| `/admin/students`               | Administrator | `AdminStudentsPage`                                | `AdminLayout` | `Filter`, `FilterDrawer`, `SearchBar`, `StatusBadge`, `StudentManagement`, `Table`                     | `studentService`                                                                 |
| `/admin/students/:id`           | Administrator | `AdminStudentDetailsPage`                          | `AdminLayout` | `AccountProfileView`, `ProfileView`                                                                    | `profileService`, `scheduleService`, `studentService`, `termService`             |
| `/admin/students/:id/history`   | Administrator | `AdminStudentScheduleHistoryPage`                  | `AdminLayout` | `Filter`, `SearchBar`, `Table`                                                                         | `activitylogService`, `studentService`                                           |
| `/admin/users`                  | Administrator | `UsersPage`                                        | `AdminLayout` | `Table`, `ToastContainer`                                                                              | `userService`                                                                    |
| `/admin/user-accounts`          | Administrator | Redirects to `/admin/users`                        | –             | –                                                                                                      | –                                                                                |
| `/admin/terms/new`              | Administrator | `TermsPage`                                        | `AdminLayout` | `Table`, `TermForm`, `ToastContainer`                                                                  | `authService`, `authStorage`, `termService`                                      |
| `/admin/terms/:id/edit`         | Administrator | `TermsPage`                                        | `AdminLayout` | `Table`, `TermForm`, `ToastContainer`                                                                  | `authService`, `authStorage`, `termService`                                      |
| `/admin/terms`                  | Administrator | `TermsPage`                                        | `AdminLayout` | `Table`, `TermForm`, `ToastContainer`                                                                  | `authService`, `authStorage`, `termService`                                      |
| `/admin/academic-terms`         | Administrator | Redirects to `/admin/terms`                        | –             | –                                                                                                      | –                                                                                |
| `/admin/courses/new`            | Administrator | `AdminCoursesPage`                                 | `AdminLayout` | `Filter`, `Modal`, `SearchBar`, `Table`, `ToastContainer`                                              | `api`, `authService`, `authStorage`, `courseService`                             |
| `/admin/courses/:id/edit`       | Administrator | `AdminCoursesPage`                                 | `AdminLayout` | `Filter`, `Modal`, `SearchBar`, `Table`, `ToastContainer`                                              | `api`, `authService`, `authStorage`, `courseService`                             |
| `/admin/courses`                | Administrator | `AdminCoursesPage`                                 | `AdminLayout` | `Filter`, `Modal`, `SearchBar`, `Table`, `ToastContainer`                                              | `api`, `authService`, `authStorage`, `courseService`                             |
| `/admin/offerings/new`          | Administrator | `OfferingsPage`                                    | `AdminLayout` | `ConfirmDialog`, `Filter`, `Modal`, `OfferingFormModal`, `SearchBar`, `Table`, `ToastContainer`        | `adminService`, `authService`, `authStorage`, `courseService`, `offeringService` |
| `/admin/offerings/:id/edit`     | Administrator | `OfferingsPage`                                    | `AdminLayout` | `ConfirmDialog`, `Filter`, `Modal`, `OfferingFormModal`, `SearchBar`, `Table`, `ToastContainer`        | `adminService`, `authService`, `authStorage`, `courseService`, `offeringService` |
| `/admin/offerings`              | Administrator | `OfferingsPage`                                    | `AdminLayout` | `ConfirmDialog`, `Filter`, `Modal`, `OfferingFormModal`, `SearchBar`, `Table`, `ToastContainer`        | `adminService`, `authService`, `authStorage`, `courseService`, `offeringService` |
| `/admin/offerings/:id`          | Administrator | `OfferingDetailsPage`                              | `AdminLayout` | `ConfirmDialog`, `CourseSlotSchedule`, `Modal`, `OfferingFormModal`, `SlotFormModal`, `ToastContainer` | `adminService`, `courseService`, `offeringService`                               |
| `/offerings/:id`                | Administrator | `OfferingDetailsPage`                              | `AdminLayout` | `CourseSlotSchedule`, `Loading`, `Modal`, `OfferingFormModal`, `SlotFormModal`, `ToastContainer`       | `adminService`, `courseService`, `offeringService`                               |
| `/admin/import`                 | Administrator | `ImportCoursesPage`                                | `AdminLayout` | `ToastContainer`                                                                                       | `api`                                                                            |
| `/admin/profile`                | Administrator | `AdminProfilePage`                                 | `AdminLayout` | `AccountProfileView`, `ProfileView`, `RecentActivityCard`                                              | `activitylogService`, `profileService`, `termService`                            |
| `/admin/notifications`          | Administrator | `NotificationsView`                                | `AdminLayout` | `NotificationsView`                                                                                    | –                                                                                |
| `/admin/schedule/:studentId`    | Administrator | `WeeklySchedule` (`adminView`)                     | `AdminLayout` | `Modal`, `SlotChangeStatus`, `SlotRequestDetailsModal`, `Table`, `ToastContainer`, `WeeklySchedule`    | `scheduleService`                                                                |
| `/admin/activity/:activityId`   | Administrator | `ScheduleActivityDetails` (`role="administrator"`) | `AdminLayout` | `ScheduleActivityDetails`                                                                              | `activitylogService`                                                             |
| `/admin/activity`               | Administrator | `ActivityLog`                                      | `AdminLayout` | `Filter`, `ScheduleActivityHistory`, `SearchBar`, `Table`                                              | `activitylogService`                                                             |
| `/admin/extra-hours-financials` | Administrator | `AdminExtraHoursFinancial`                         | `AdminLayout` | `ExtraHoursDecisionHistory`, `ExtraHoursFinancialsView`, `Filter`, `SearchBar`, `Table`                | `extraHoursService`                                                              |

## Shared layout (all portals)

Every portal page is wrapped by one layout, `components/layout/AppShell.jsx`. `AdminLayout`, `AdvisorLayout`, `CoordinatorLayout` and `StudentLayout` only pass the role configuration from `components/layout/roles/<role>.js`.

- **Sidebar** (`AppSidebar`): brand link to the dashboard, collapsible navigation groups, and an identity link to the profile page. The groups, the active-link rule and the exact-match links come from the role config.
- **Top bar**: back button (behaviour per role), page title, the notification bell and the account menu. The back button is hidden on the dashboard. `getPageTitle(pathname, search)` also receives the query string, so one route can have several titles (the extra hours financial list, its `?record=` details and its `?record=&view=history` history page). A page can append a detail to the title with `usePageTitleSuffix` (`components/layout/PageTitleContext.js`), for example "Scheduling History · Salma Khaled", or replace the title with `usePageTitle` (the advising schedule builder shows "Courses · <student name>" / "Schedule · <student name>"); either is cleared when the page unmounts. A page can also hold the Back button with `useBackGuard` (the advising schedule Slots page uses it to ask to save the draft first). A page reachable from more than one place passes `state: { from }` when navigating; the role config uses it for the Back button and the sidebar highlight (`onBack` and `isItemActive` receive `locationState`). The administrator schedule history entry (`/admin/activity/:id`) returns to the activity list or to a student's scheduling history this way, and falls back to the activity list when opened directly.
- **Account menu** (`AccountMenu`): avatar button; Account Details goes to the profile page, Log out opens `LogoutDialog` (closes on Escape, backdrop click or Cancel).
- **Role differences kept on purpose**: the administrator sidebar re-opens the group of the current page on every navigation; the advisor shell hides its top bar on `/advisor/requests/slot-changes/:requestId` (that page draws its own); the student sidebar offers more groups to students whose `studentType` is `ADVISING`, and the account menu names the student type.

## Shared list experience (search, filters, tables)

List pages share one implementation, so search, filters and tables read the same everywhere.

- **Filter bar**: a `section` or `div` with class `filter-bar` containing `filter-bar__field` children (`--grow` takes the free width, `--fixed` is a 130px dropdown, `--wide` a 200px dropdown) and a `filter-bar__actions` group. Labels sit above the controls. Styles: `styles/components/filter-bar.css`.
- **Filter drawer**: `FilterTrigger` (the Filters button, with the count of applied filters) opens `FilterDrawer`, a right-side panel that receives `groups` as `[{ key, label, options: [{ label, value }] }]`. Changes are drafts until **Apply Filters** is pressed; closing discards them. Styles: `styles/components/filter-drawer.css`.
- **Date field**: a date input inside a `filter-bar__field--date` (150px, same 40px control look). `/admin/activity`, `/coordinator/activity` and `/admin/students/:id/history` keep their search, event and date filters in the URL (`q`, `event`, `from`, `to`), so coming back from a history entry restores them. Their CSV export is an icon button at the right end of the filter bar. Icon buttons at the end of a filter bar (export, create, import) use `icon-btn filter-bar__icon-btn`: 40px, bordered, level with the fields; the Course Catalog has Create course and Import courses (CSV) there.
- **Active filters**: an `active-filters` row renders one `active-filters__chip` per applied filter with a remove button, followed by `active-filters__clear` ("Clear all"), which resets the search and every filter.
- **Table**: `components/common/Table/Table.jsx` renders `styles/components/table.css`. Columns are `{ key, title, render?, nowrap?, minWidth?, align? }`; cells are left-aligned unless the column sets `align: 'center'`. Add `data-table--card` to a table that must keep the roomier card look (used only on the student Weekly Schedule).
- **Search input**: `SearchBar` (class `search-field`); labelled dropdowns: `Filter` (class `select-filter`).

Routes whose pages (or the components they render) use the filter bar:

| Portal        | Routes                                                                                                                                                                                                                                                                                                                                                              |
| :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Student       | `/student/registered-courses`                                                                                                                                                                                                                                                                                                                                       |
| Advisor       | `/advisor/students`, `/advisor/requests/slot-changes`, `/advisor/graduation-plans`, `/advisor/requests/exit-exams`, `/advisor/requests/extra-hours`                                                                                                                                                                                                                 |
| Coordinator   | `/coordinator/students`, `/coordinator/advisors`, `/coordinator/requests/mandatory-removal`, `/coordinator/requests/mandatory-removal/:requestId`, `/coordinator/requests/slot-changes`, `/coordinator/activity`, `/coordinator/schedule-templates`, `/coordinator/extra-hours-financials`, `/coordinator/requests/extra-hours`, `/coordinator/requests/exit-exams` |
| Administrator | `/admin/students`, `/admin/students/:id/history`, `/admin/users`, `/admin/courses/new`, `/admin/courses/:id/edit`, `/admin/courses`, `/admin/offerings/new`, `/admin/offerings/:id/edit`, `/admin/offerings`, `/admin/activity`, `/admin/extra-hours-financials`                                                                                                    |

## Service endpoints

HTTP calls made by each service file (path parameters shown as `:id`). Request and response bodies are in `docs/api/`.

### `activitylogService`

- `GET /activity`
- `GET /activity/:id`
- `GET /activity/student/:id`
- `POST /activity`

### `adminService`

- `GET /courses`
- `GET /students`
- `GET /terms`

### `advisorService`

- `DELETE /advisors/students/:id/draft/courses/:id`
- `DELETE /advisors/students/:id/draft/slots/:id`
- `DELETE /graduation/:id`
- `GET /activity/student/:id`
- `GET /advisors/academic-history/:id`
- `GET /advisors/advisees`
- `GET /advisors/advisor-students`
- `GET /advisors/courses/:id/available-slots`
- `GET /advisors/dashboard`
- `GET /advisors/mandatory-candidates/:id`
- `GET /advisors/scheduling-preferences/:id`
- `GET /advisors/students/:id/credit-hours`
- `GET /advisors/students/:id/draft`
- `GET /advisors/students/:id/draft/validate`
- `GET /advisors/students/:id/eligible-courses`
- `GET /courses`
- `GET /exit-exams`
- `GET /extra-hours`
- `GET /graduation`
- `GET /offerings`
- `GET /slot-changes/advising-requests`
- `GET /slot-changes/advising-requests/:id`
- `GET /terms`
- `POST /advisors/students/:id/add-bachelor-project`
- `POST /advisors/students/:id/add-mandatory-courses`
- `POST /advisors/students/:id/create-draft-schedule`
- `POST /advisors/students/:id/draft/courses`
- `POST /advisors/students/:id/draft/courses/:id/slots`
- `POST /advisors/students/:id/draft/process`
- `POST /advisors/students/:id/draft/ready-for-review`
- `POST /advisors/students/:id/draft/reopen`
- `POST /advisors/students/:id/draft/save`
- `POST /advisors/students/:id/request-mandatory-course-removal`
- `POST /advisors/students/:id/remove-mandatory-course`
- `POST /advisors/students/:id/restore-mandatory-course`
- `GET /advisors/students/:id/bachelor-eligibility`
- `PUT /advisors/students/:id/draft/bachelor-decision`
- `POST /exit-exams`
- `POST /extra-hours`
- `POST /graduation`
- `POST /graduation/:id/submit`
- `POST /slot-changes/advising-requests/:id/decision`
- `PUT /advisors/students/:id/draft/slots`
- `PUT /extra-hours/:id/withdraw`
- `PUT /graduation/:id`

### `authService`

- `GET /auth/me`
- `POST /auth/forgot-password`
- `POST /auth/login`
- `POST /auth/logout`
- `POST /auth/reset-password`
- `POST /auth/setup-password`

### `calendarService`

- `GET /calendar/connect/:id`
- `GET /calendar/export${termId ? `
- `GET /calendar/status`
- `POST /calendar/connect`
- `POST /calendar/disconnect`
- `POST /calendar/sync`

### `coordinatorService`

- `DELETE /advisors/:id`
- `GET /advisors`
- `GET /advisors/lookup`
- `GET /advisors/registered-staff`
- `GET /courses`
- `GET /exit-exams`
- `GET /extra-hours`
- `GET /offerings`
- `GET /slot-changes/advising-requests`
- `GET /slot-changes/advising-requests/:id`
- `GET /students`
- `GET /terms`
- `POST /advisors`
- `POST /advisors/students/:id/create-draft-schedule`
- `POST /slot-changes/advising-requests/:id/decision`
- `PUT /exit-exams/:id/decision`
- `PUT /extra-hours/:id`

### `courseService`

- `DELETE /courses/:id`
- `GET /courses`
- `GET /courses/:id`
- `POST /courses`
- `POST /courses/import`
- `PUT /courses/:id`

### `extraHoursService`

- `GET /extra-hours/:id`
- `GET /extra-hours/:id/document`
- `GET /extra-hours/:id/history`
- `GET /extra-hours/financials`
- `GET /extra-hours/my`
- `GET /extra-hours/my/settlements`
- `PATCH /extra-hours/:id/cancel`
- `POST /extra-hours`
- `POST /extra-hours/:id/pay`
- `POST /extra-hours/:id/refund`
- `POST /extra-hours/:id/settlement-choice`
- `PUT /extra-hours/:id/withdraw`

### `graduationService`

- `GET /exit-exams/mine`
- `GET /graduation/:id`
- `GET /graduation/my-plan`
- `GET /graduation/plan`
- `GET /graduation/submitted`
- `POST /graduation/plan`
- `PUT /graduation/:id/decision`

### `mandatoryCourseService`

- `GET /advisors`
- `GET /mandatory-courses/requests`
- `GET /mandatory-courses/requests/:id`
- `PATCH /mandatory-courses/requests/:id/respond`
- `POST /mandatory-courses/removal-request`

### `notificationService`

- `GET /notifications`
- `PATCH /notifications/:id/read`
- `POST /notifications/read-all`

### `offeringService`

- `DELETE /offerings/:id`
- `DELETE /offerings/:id/slots/:id`
- `GET /offerings`
- `GET /offerings/:id`
- `GET /offerings/:id/slots`
- `GET /offerings?termId=:id`
- `PATCH /offerings/:id/publication`
- `PATCH /offerings/:id/publish`
- `POST /offerings`
- `POST /offerings/:id/slots`
- `POST /offerings/duplicate`
- `PUT /offerings/:id`
- `PUT /offerings/:id/slots/:id`

### `profileService`

- `GET /profile/me`

### `scheduleService`

- `GET /schedules/:id/courses`
- `GET /schedules/:id/courses/:id`
- `GET /schedules/:id/swap-eligible-groups`
- `GET /schedules/:id/weekly`
- `GET /schedules/available-groups` (`?term=:id` only when a term is given)
- `GET /schedules/slots/my`
- `GET /schedules/swaps/eligible`
- `GET /schedules/swaps/my`
- `PATCH /schedules/slots/:id/withdraw`
- `PATCH /schedules/swaps/:id/complete`
- `PATCH /schedules/swaps/:id/withdraw`
- `POST /schedules/:id/accept`
- `POST /schedules/assign-group`
- `POST /schedules/slots/request`
- `POST /schedules/swaps`

### `studentService`

- `GET /advisors`
- `GET /advisors/students/:id/profile`
- `GET /exit-exams`
- `GET /extra-hours`
- `GET /mandatory-courses`
- `GET /slot-changes`
- `GET /students`
- `GET /students/:id`
- `GET /students/advising-details/:id`
- `GET /students/filter`
- `GET /students/search`
- `PATCH /students/:id/advisor`

### `templateService`

- `DELETE /templates/:id/students/:id`
- `GET /templates`
- `GET /templates/:id/students`
- `POST /templates`
- `POST /templates/:id/assign`
- `POST /templates/:id/move`
- `POST /templates/:id/unassign`
- `PUT /templates/:id`

### `termService`

- `GET /terms`
- `GET /terms/active`
- `POST /terms`
- `PUT /terms/:id`

### `userService`

- `GET /users`
- `PUT /users/status`
