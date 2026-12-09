# Application Page Map

Every route of the client, generated from `client/src/routes/AppRoutes.jsx`. For each page the table shows the layout wrapper, the page component, the shared components it renders (found by following imports) and the services it calls (Page → Component → Service → API). The endpoints behind each service are listed at the end.

Access: **Public** needs no sign-in; the portals use `ProtectedRoute` (valid session) plus `RoleRoute` (role check). Student, advisor, coordinator and administrator layouts are all `AppShell` with a role configuration (see [styling.md](styling.md) and `components/layout/`).

## Authentication

| Route | Access | Page component | Layout | Shared components | Services |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/login` | Public | `LoginPage` | – | `LoginForm` | – |
| `/forgot-password` | Public | `ForgotPasswordPage` | – | `ForgotPasswordForm` | `authService` |
| `/reset-password` | Public | `ResetPasswordPage` | – | `ResetPasswordForm` | `authService` |
| `/setup-password` | Public | `SetupPasswordPage` | – | – | `authService` |

## Student

| Route | Access | Page component | Layout | Shared components | Services |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/student/calendar/callback` | Any signed-in user | `CalendarCallback` | – | – | – |
| `/student/dashboard` | Student | `StudentDashboard` | `StudentLayout` | `AccountProfileView`, `DownloadIconButton`, `DownloadScheduleButton`, `Message`, `ProfileSchedule`, `ProfileView`, `ScheduleGrid`, `StatusText`, `ToastContainer`, `TransferIcons` | `adminService`, `api`, `calendarService`, `extraHoursService`, `graduationService`, `profileService`, `scheduleService`, `termService` |
| `/student/profile` | Student | `ProfilePage` | `StudentLayout` | `AccountProfileView`, `DownloadIconButton`, `DownloadScheduleButton`, `Message`, `ProfileSchedule`, `ProfileView`, `ScheduleGrid`, `StatusText`, `ToastContainer`, `TransferIcons` | `profileService`, `scheduleService`, `termService` |
| `/student/courses` | Student | `CoursesPage` | `StudentLayout` | – | `authStorage` |
| `/student/academic-records` | Student | `StudentAcademicRecordsView` (`studentId="me"`) | `StudentLayout` | `DownloadIconButton`, `Dropdown`, `Message`, `Table`, `ToastContainer`, `TransferIcons` | `authStorage` |
| `/student/schedule` | Student | `WeeklySchedule` | `StudentLayout` | `ConfirmDialog`, `DeadlineNotice`, `DownloadIconButton`, `DownloadScheduleButton`, `Icons`, `Message`, `PendingScheduleCard`, `ScheduleGrid`, `ToastContainer`, `TransferIcons`, `WeeklySchedule` | `profileService`, `scheduleService` |
| `/student/schedule-history` | Student | `StudentScheduleHistoryPage` | `StudentLayout` | `SlotChangeStatus`, `Table` | `scheduleService` |
| `/student/schedule-history/:activityId` | Student | Redirects to `/student/schedule-history` | – | – | – |
| `/student/slot-changes/:requestId` | Student | `StudentSlotChangeDetailsPage` | `StudentLayout` | `AdminCard`, `ConfirmDialog`, `CourseSlotSchedule`, `InteractiveLoadingScreen`, `Message`, `Notice`, `PageHeading`, `PillButton`, `SlotChangeRequestDetails`, `SlotChangeStatus`, `StateBlock`, `ToastContainer` | `scheduleService`, `studentService` |
| `/student/swaps` | Student | `StudentSwaps` | `StudentLayout` | `ConfirmDialog`, `DeadlineNotice`, `Icons`, `Message`, `MessageSlot`, `StatusText`, `Table`, `ToastContainer` | `scheduleService` |
| `/student/swaps/request` | Student | `StudentRequestSwap` | `StudentLayout` | `AdminCard`, `DeadlineNotice`, `Message`, `Notice`, `PageHeading`, `PillButton`, `ScheduleGrid`, `StateBlock`, `SwapScheduleCarousel`, `ToastContainer` | `scheduleService` |
| `/student/swaps/eligible/:requestId` | Student | `StudentSwapRequestSchedule` | `StudentLayout` | `ConfirmDialog`, `DeadlineNotice`, `Message`, `ScheduleGrid`, `ToastContainer` | `scheduleService` |
| `/student/registered-courses` | Student | `StudentRegisteredCourses` | `StudentLayout` | `SearchBar`, `Table` | `scheduleService` |
| `/student/registered-courses/:courseCode` | Student | `StudentRegisteredCourseSlots` | `StudentLayout` | `TemplateGrid` | `scheduleService` |
| `/student/registered-courses/:courseCode/slots` | Student | `StudentRegisteredCourseSlots` | `StudentLayout` | `TemplateGrid` | `scheduleService` |
| `/student/transcript` | Student | `TranscriptPage` | `StudentLayout` | `Dropdown`, `TransferIcons` | `authStorage` |
| `/student/graduation` | Student | `GraduationPage` | `StudentLayout` | `StatusText`, `Table` | `graduationService` |
| `/student/exams` | Student | `PublishedExams` | `StudentLayout` | `ExamTimetable`, `Icons`, `Message`, `PendingScheduleCard`, `PublishedExams`, `StatusText`, `ToastContainer`, `VotingDeadline` | `examScheduleService` |
| `/student/requests` | Student | Redirects to `/student/schedule-history` | – | – | – |
| `/student/preferences` | Student | `PreferencesPage` | `StudentLayout` | `ConfirmDialog`, `DeadlineNotice`, `Dropdown`, `Icons`, `Message`, `ScheduleGrid`, `SwapScheduleCarousel`, `ToastContainer` | `api`, `scheduleService` |
| `/student/calendar` | Student | `CalendarSyncPage` | `StudentLayout` | `ConfirmDialog`, `DownloadIconButton`, `Dropdown`, `Icons`, `LoadState`, `Loading`, `Message`, `ReminderPreferencesCard`, `ScheduleGrid`, `StatusText`, `Table`, `ToastContainer`, `TransferIcons` | `calendarService`, `meetingService`, `scheduleService`, `summerService` |
| `/student/office-hours` | Student | `OfficeHoursView` (`role="student"`) | `StudentLayout` | `AvailabilityTab`, `BookingTab`, `ConfirmDialog`, `DatePicker`, `FilterDrawer`, `FollowUpsTab`, `Icons`, `LoadState`, `Loading`, `MeetingsTab`, `Message`, `MessageSlot`, `OfficeHoursView`, `StatusText`, `Table`, `TimePicker`, `ToastContainer` | `meetingService`, `summerService` |
| `/student/office-hours/:meetingId` | Student | `MeetingDetails` (`role="student"`) | `StudentLayout` | `ConfirmDialog`, `DatePicker`, `DownloadIconButton`, `Dropdown`, `Icons`, `LoadState`, `Loading`, `MeetingDetails`, `MeetingDialogs`, `MeetingRecordCard`, `Message`, `MessageSlot`, `StatusText`, `ToastContainer`, `TransferIcons` | `meetingService`, `summerService` |
| `/student/office-hours/:meetingId/reschedule` | Student | `RescheduleView` (`role="student"`) | `StudentLayout` | `ConfirmDialog`, `Icons`, `LoadState`, `Loading`, `Message`, `RescheduleView`, `Table`, `ToastContainer` | `meetingService`, `summerService` |
| `/student/advisor-feedback` | Student | `StudentAdvisorFeedbackPage` | `StudentLayout` | `Message`, `ToastContainer` | `advisorFeedbackService` |
| `/student/meetings` | Student | `MyCoordinatorMeetingsPage` | `StudentLayout` | `ConfirmDialog`, `Message`, `StatusText`, `Table`, `ToastContainer` | `advisorFeedbackService` |
| `/student/notifications` | Student | `NotificationsView` | `StudentLayout` | `NotificationsView` | – |
| `/student/mini-game` | Student | `MiniGamePage` (`wrapperClass="acct-page"`) | `StudentLayout` | `InteractiveLoadingScreen`, `MiniGamePage` | – |
| `/student/awaiting-payments` | Student | Redirects to `/student/transactions` | – | – | – |
| `/student/awaiting-payments/:id` | Student | `PayOrDeferPage` | `StudentLayout` | `ConfirmDialog`, `Message`, `Payment`, `PaymentReceipt`, `Table` | `extraHoursService` |
| `/student/transactions` | Student | `TransactionsPage` | `StudentLayout` | `ConfirmDialog`, `DownloadIconButton`, `FilterDrawer`, `Icons`, `Message`, `Table`, `ToastContainer`, `TransferIcons` | `extraHoursService`, `summerService` |
| `/student/transactions/deferred/:id` | Student | `DeferredDetailsPage` | `StudentLayout` | `ConfirmDialog`, `DatePicker`, `DownloadIconButton`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `Filter`, `SearchBar`, `Table`, `TransferIcons` | `extraHoursService` |
| `/student/transactions/receipts/:id` | Student | `ReceiptDetailsPage` | `StudentLayout` | `ConfirmDialog`, `DatePicker`, `DownloadIconButton`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `Filter`, `SearchBar`, `Table`, `TransferIcons` | `extraHoursService` |
| `/student/transactions/refunds/:id` | Student | `ReceiptDetailsPage` (`refund`) | `StudentLayout` | `ConfirmDialog`, `DatePicker`, `DownloadIconButton`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `Filter`, `SearchBar`, `Table`, `TransferIcons` | `extraHoursService` |
| `/student/finances` | Student | Redirects to `/student/transactions?tab=transactions` | – | – | – |
| `/student/wallet` | Student | Redirects to `/student/transactions` | – | – | – |
| `/student/wallet/history` | Student | Redirects to `/student/transactions?tab=transactions` | – | – | – |
| `/student/extra-hours` | Student | `StudentFinancialHub` (`mode="extra-hours"`) | `StudentLayout` | `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExportIconButton`, `ExtraHoursDecisionHistory`, `ExtraHoursFinancialsView`, `Filter`, `PaymentReceipt`, `SearchBar`, `StatusText`, `Table`, `TransferIcons` | `api`, `extraHoursService` |
| `/student/summer-voting` | Student | `StudentSummerVoting` | `StudentLayout` | `DeadlineNotice`, `Icons`, `Loading`, `Message`, `MessageSlot`, `Table`, `ToastContainer` | `summerService` |
| `/student/summer-courses` | Student | `StudentSummerRegistration` | `StudentLayout` | `ConfirmDialog`, `DeadlineNotice`, `Icons`, `Loading`, `Message`, `MessageSlot`, `StatusText`, `Table`, `ToastContainer` | `summerService` |

### Notification delivery (Reqs 117 / 119 / 120 / 121)

`NotificationsView` is shared by every portal. Req. 117 events target Normal and Advising students, Req. 119 adds advisor-facing events for student assignments and advisee slot-change submissions/withdrawals, Req. 120 adds coordinator-facing action requests, and Req. 121 adds advisor/coordinator reminders for assigned advising schedules that remain open before the advising deadline.

- **Live updates:** after login, `NotificationContext` opens a Socket.IO connection through `services/realtime.js`, authenticated with the stored JWT. A `notification:new` event prepends the item and updates the bell badge with no refresh; every reconnect refetches `GET /api/notifications` so nothing created while offline is lost.
- **Deep links:** clicking a notification marks it read and navigates by role and `type`:
  | Role | Type | Destination |
  | :--- | :--- | :--- |
  | Student | `SWAP_REQUEST` | `/student/swaps` (Schedule Swap Requests) |
  | Student | `SLOT_CHANGE` | `/student/schedule-history` (the student's Slot Change Requests page, where each row opens its details; the notification has no request id, so it opens the list) |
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

| Route | Access | Page component | Layout | Shared components | Services |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/advisor/dashboard` | Advisor | `AdvisorDashboard` | `AdvisorLayout` | – | `adminService`, `advisorService`, `graduationService` |
| `/advisor/students` | Advisor | `AdvisorStudentsPage` | `AdvisorLayout` | `Dropdown`, `Filter`, `FilterDrawer`, `Icons`, `SearchBar`, `StatusText`, `Table` | `advisorService`, `studentService` |
| `/advisor/students/:id` | Advisor | `AdvisorStudentDetailsPage` | `AdvisorLayout` | `AccountProfileView`, `PendingScheduleCard`, `ProfileView`, `ScheduleGrid`, `StatusText` | `advisorService`, `profileService`, `scheduleService`, `studentService`, `termService` |
| `/advisor/students/:id/academic-records` | Advisor | `AdvisorStudentAcademicRecordsPage` | `AdvisorLayout` | `DownloadIconButton`, `Dropdown`, `Message`, `Table`, `ToastContainer`, `TransferIcons` | `authStorage` |
| `/advisor/schedule-builder` | Advisor | `ScheduleBuilderPage` | `AdvisorLayout` | `AdminCard`, `AdviseePicker`, `BachelorProjectCard`, `ConfirmDialog`, `CoursesScreen`, `CreditHoursCard`, `DeadlineNotice`, `DownloadIconButton`, `DownloadScheduleButton`, `Dropdown`, `Filter`, `Icons`, `InteractiveLoadingScreen`, `Message`, `MessageSlot`, `Notice`, `PageHeading`, `PendingScheduleCard`, `PillButton`, `ProcessedScheduleScreen`, `RemovalDialogs`, `ScheduleBuilder`, `ScheduleGrid`, `SearchBar`, `SlotsScreen`, `StateBlock`, `StatusText`, `SummerSchedules`, `Table`, `TemplateGrid`, `ToastContainer`, `TransferIcons`, `WeeklySchedule`, `icons` | `advisorService`, `profileService`, `scheduleService`, `studentService`, `summerService` |
| `/advisor/schedule/:studentId` | Advisor | `WeeklySchedule` | `AdvisorLayout` | `ConfirmDialog`, `DeadlineNotice`, `DownloadIconButton`, `DownloadScheduleButton`, `Icons`, `Message`, `PendingScheduleCard`, `ScheduleGrid`, `ToastContainer`, `TransferIcons`, `WeeklySchedule` | `profileService`, `scheduleService` |
| `/advisor/requests` | Advisor | `AdvisorRequestsPage` | `AdvisorLayout` | – | – |
| `/advisor/requests/slot-changes` | Advisor | `AdvisorSlotChangeRequestsPage` | `AdvisorLayout` | `FilterDrawer`, `Icons`, `InteractiveLoadingScreen`, `SlotChangeRequestsPage`, `SlotChangeStatus`, `Table` | `advisorService` |
| `/advisor/requests/slot-changes/:requestId` | Advisor | `AdvisorSlotChangeRequestDetailsPage` | `AdvisorLayout` | `AdminCard`, `CourseSlotSchedule`, `InteractiveLoadingScreen`, `Message`, `Notice`, `PageHeading`, `PillButton`, `SlotChangeRequestDetails`, `SlotChangeStatus`, `StateBlock`, `ToastContainer` | `advisorService`, `studentService` |
| `/advisor/graduation-plans` | Advisor | `AdvisorGraduationPlansPage` | `AdvisorLayout` | `ConfirmDialog`, `DeadlineNotice`, `Dropdown`, `Filter`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer` | `advisorService`, `graduationService` |
| `/advisor/exams` | Advisor | `AdvisorExams` | `AdvisorLayout` | `AdvisorExams`, `Dropdown`, `ExamTimetable`, `Message`, `StatusText`, `ToastContainer` | `advisorService`, `examScheduleService` |
| `/advisor/graduation-plans/new` | Advisor | `AdvisorGraduationPlanPage` | `AdvisorLayout` | `ConfirmDialog`, `DeadlineNotice`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer` | `advisorService`, `graduationService` |
| `/advisor/graduation-plans/:planId` | Advisor | `AdvisorGraduationPlanPage` | `AdvisorLayout` | `ConfirmDialog`, `DeadlineNotice`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer` | `advisorService`, `graduationService` |
| `/advisor/requests/exit-exams` | Advisor | `AdvisorExitExamRequestsPage` | `AdvisorLayout` | `DeadlineNotice`, `FilterDrawer`, `Icons`, `Message`, `MessageSlot`, `StatusText`, `Table`, `ToastContainer` | `advisorService` |
| `/advisor/requests/exit-exams/new` | Advisor | `AdvisorExitExamRequestPage` | `AdvisorLayout` | `DeadlineNotice`, `Dropdown`, `Icons`, `Message`, `Table`, `ToastContainer` | `advisorService` |
| `/advisor/requests/exit-exams/:requestId` | Advisor | `AdvisorExitExamRequestDetailsPage` | `AdvisorLayout` | `StatusText` | `advisorService` |
| `/advisor/orders` | Advisor | `AdvisorOrdersPage` | `AdvisorLayout` | `Dropdown`, `Filter`, `Message`, `MessageSlot`, `SearchBar`, `StatusText`, `Table`, `ToastContainer` | `advisorService` |
| `/advisor/orders/:id` | Advisor | `AdvisorOrderDetailsPage` | `AdvisorLayout` | `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `Filter`, `Message`, `SearchBar`, `StatusText`, `Table`, `ToastContainer`, `TransferIcons` | `advisorService`, `extraHoursService` |
| `/advisor/requests/extra-hours` | Advisor | `AdvisorExtraHoursRequestsPage` | `AdvisorLayout` | `ConfirmDialog`, `DatePicker`, `DeadlineNotice`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `Filter`, `FilterDrawer`, `Icons`, `Message`, `MessageSlot`, `SearchBar`, `StatusText`, `Table`, `ToastContainer`, `TransferIcons` | `advisorService`, `extraHoursService`, `summerService` |
| `/advisor/office-hours` | Advisor | `OfficeHoursView` (`role="advisor"`) | `AdvisorLayout` | `AvailabilityTab`, `BookingTab`, `ConfirmDialog`, `DatePicker`, `FilterDrawer`, `FollowUpsTab`, `Icons`, `LoadState`, `Loading`, `MeetingsTab`, `Message`, `MessageSlot`, `OfficeHoursView`, `StatusText`, `Table`, `TimePicker`, `ToastContainer` | `meetingService`, `summerService` |
| `/advisor/office-hours/:meetingId` | Advisor | `MeetingDetails` (`role="advisor"`) | `AdvisorLayout` | `ConfirmDialog`, `DatePicker`, `DownloadIconButton`, `Dropdown`, `Icons`, `LoadState`, `Loading`, `MeetingDetails`, `MeetingDialogs`, `MeetingRecordCard`, `Message`, `MessageSlot`, `StatusText`, `ToastContainer`, `TransferIcons` | `meetingService`, `summerService` |
| `/advisor/office-hours/:meetingId/reschedule` | Advisor | `RescheduleView` (`role="advisor"`) | `AdvisorLayout` | `ConfirmDialog`, `Icons`, `LoadState`, `Loading`, `Message`, `RescheduleView`, `Table`, `ToastContainer` | `meetingService`, `summerService` |
| `/advisor/calendar` | Advisor | `CalendarSyncPage` | `AdvisorLayout` | `ConfirmDialog`, `DownloadIconButton`, `Dropdown`, `Icons`, `LoadState`, `Loading`, `Message`, `ReminderPreferencesCard`, `ScheduleGrid`, `StatusText`, `Table`, `ToastContainer`, `TransferIcons` | `calendarService`, `meetingService`, `scheduleService`, `summerService` |
| `/advisor/profile` | Advisor | `AdvisorProfilePage` | `AdvisorLayout` | `AccountProfileView`, `AdvisorStudentsCard`, `ProfileView` | `advisorService`, `profileService`, `termService` |
| `/advisor/meetings` | Advisor | `MyCoordinatorMeetingsPage` | `AdvisorLayout` | `ConfirmDialog`, `Message`, `StatusText`, `Table`, `ToastContainer` | `advisorFeedbackService` |
| `/advisor/notifications` | Advisor | `NotificationsView` | `AdvisorLayout` | `NotificationsView` | – |
| `/advisor/mini-game` | Advisor | `MiniGamePage` | `AdvisorLayout` | `InteractiveLoadingScreen`, `MiniGamePage` | – |
| `/advisor/summer-schedules` | Advisor | `AdvisorSummerSchedulesPage` | `AdvisorLayout` | `ConfirmDialog`, `Message`, `MessageSlot`, `StatusText`, `Table`, `ToastContainer` | `summerService` |
| `/advisor/food-orders` | Advisor | `AdvisorFoodOrdersPage` | `AdvisorLayout` | `Dropdown`, `Filter`, `Message`, `Modal`, `SearchBar`, `Table`, `ToastContainer` | `foodOrderService` |
| `/advisor/food-orders/outlets/:outletId/menu` | Advisor | `AdvisorOutletMenuPage` | `AdvisorLayout` | `SearchBar`, `Table` | `foodOrderService` |

## Coordinator

| Route | Access | Page component | Layout | Shared components | Services |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/coordinator/dashboard` | Coordinator | `CoordinatorDashboard` | – | `ConfirmDialog`, `Message`, `MessageSlot`, `NotificationBell`, `NotificationsView`, `ToastContainer` | `adminService`, `coordinatorService`, `graduationService`, `mandatoryCourseService` |
| `/coordinator/students` | Coordinator | `CoordinatorStudentsPage` | `CoordinatorLayout` | `Dropdown`, `Filter`, `FilterDrawer`, `Icons`, `SearchBar`, `StatusBadge`, `StudentManagement`, `Table` | `studentService` |
| `/coordinator/students/:id` | Coordinator | `CoordinatorStudentDetailsPage` | `CoordinatorLayout` | `AccountProfileView`, `InteractiveLoadingScreen`, `PendingScheduleCard`, `ProfileView`, `ScheduleGrid`, `StatusText` | `profileService`, `scheduleService`, `studentService`, `termService` |
| `/coordinator/students/:id/advisor` | Coordinator | `CoordinatorAdvisorAssignmentPage` | `CoordinatorLayout` | `ConfirmDialog`, `Message`, `MessageSlot`, `StatusText`, `Table`, `ToastContainer` | `studentService` |
| `/coordinator/students/:id/history` | Coordinator | `AdminStudentScheduleHistoryPage` | `CoordinatorLayout` | `DatePicker`, `Dropdown`, `Filter`, `SearchBar`, `Table` | `activitylogService`, `studentService` |
| `/coordinator/students/:id/academic-records` | Coordinator | `AdvisorStudentAcademicRecordsPage` | `CoordinatorLayout` | `DownloadIconButton`, `Dropdown`, `Message`, `Table`, `ToastContainer`, `TransferIcons` | `authStorage` |
| `/coordinator/advisors` | Coordinator | `CoordinatorAdvisorsPage` | – | `ConfirmDialog`, `Dropdown`, `InteractiveLoadingScreen`, `Message`, `MessageSlot`, `NotificationBell`, `NotificationsView`, `RouteLoadingGate`, `Table`, `ToastContainer` | `coordinatorService` |
| `/coordinator/advisors/:id` | Coordinator | `CoordinatorAdvisorDetailsPage` | `CoordinatorLayout` | `AccountProfileView`, `ProfileView`, `StatusText`, `Table` | `coordinatorService`, `profileService`, `termService` |
| `/coordinator/pending-work` | Coordinator | `CoordinatorPendingWorkDashboard` | `CoordinatorLayout` | `Dropdown`, `Message`, `MessageSlot`, `Table`, `ToastContainer` | `coordinatorService` |
| `/coordinator/requests` | Coordinator | Redirects to `/coordinator/requests/slot-changes` | – | – | – |
| `/coordinator/requests/mandatory-removal` | Coordinator | `MandatoryRemovalRequestsPage` | `CoordinatorLayout` | `AdminCard`, `DatePicker`, `FilterDrawer`, `Icons`, `MandatoryRemovalStatus`, `Message`, `Notice`, `PageHeading`, `PillButton`, `SearchBar`, `StateBlock`, `Table` | `mandatoryCourseService` |
| `/coordinator/requests/mandatory-removal/:requestId` | Coordinator | `MandatoryRemovalRequestDetailsPage` | `CoordinatorLayout` | `AdminCard`, `MandatoryRemovalStatus`, `Message`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `ToastContainer` | `mandatoryCourseService` |
| `/coordinator/requests/slot-changes` | Coordinator | `CoordinatorSlotChangeRequestsPage` | – | `ConfirmDialog`, `FilterDrawer`, `Icons`, `InteractiveLoadingScreen`, `Message`, `MessageSlot`, `NotificationBell`, `NotificationsView`, `SlotChangeRequestsPage`, `SlotChangeStatus`, `Table`, `ToastContainer` | `coordinatorService` |
| `/coordinator/requests/slot-changes/:requestId` | Coordinator | `CoordinatorSlotChangeRequestDetailsPage` | – | `AdminCard`, `ConfirmDialog`, `CourseSlotSchedule`, `InteractiveLoadingScreen`, `Message`, `MessageSlot`, `Notice`, `NotificationBell`, `NotificationsView`, `PageHeading`, `PillButton`, `SlotChangeRequestDetails`, `SlotChangeStatus`, `StateBlock`, `ToastContainer` | `coordinatorService`, `studentService` |
| `/coordinator/graduation-plans` | Coordinator | `CoordinatorGraduationPlansPage` | `CoordinatorLayout` | `DatePicker`, `FilterDrawer`, `Icons`, `Message`, `MessageSlot`, `StatusText`, `Table`, `ToastContainer` | `graduationService` |
| `/coordinator/graduation-plans/:planId` | Coordinator | `CoordinatorGraduationPlanDetailsPage` | `CoordinatorLayout` | `AdminCard`, `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `Filter`, `Message`, `Notice`, `PageHeading`, `PillButton`, `SearchBar`, `StateBlock`, `StatusText`, `Table`, `ToastContainer`, `TransferIcons` | `extraHoursService`, `graduationService` |
| `/coordinator/financials` | Coordinator | `FinancialRecordsPage` | `CoordinatorLayout` | – | – |
| `/coordinator/activity/:activityId` | Coordinator | `ScheduleActivityDetails` (`role="coordinator"`) | `CoordinatorLayout` | `ScheduleActivityDetails`, `ScheduleGrid` | `activitylogService` |
| `/coordinator/activity` | Coordinator | `ActivityHistoryPage` | `CoordinatorLayout` | `DatePicker`, `Dropdown`, `ExportIconButton`, `Filter`, `ScheduleActivityHistory`, `SearchBar`, `Table`, `TransferIcons` | `activitylogService` |
| `/coordinator/office-hours` | Coordinator | `OfficeHoursView` (`role="coordinator"`) | `CoordinatorLayout` | `AvailabilityTab`, `BookingTab`, `ConfirmDialog`, `DatePicker`, `FilterDrawer`, `FollowUpsTab`, `Icons`, `LoadState`, `Loading`, `MeetingsTab`, `Message`, `MessageSlot`, `OfficeHoursView`, `StatusText`, `Table`, `TimePicker`, `ToastContainer` | `meetingService`, `summerService` |
| `/coordinator/office-hours/:meetingId` | Coordinator | `MeetingDetails` (`role="coordinator"`) | `CoordinatorLayout` | `ConfirmDialog`, `DatePicker`, `DownloadIconButton`, `Dropdown`, `Icons`, `LoadState`, `Loading`, `MeetingDetails`, `MeetingDialogs`, `MeetingRecordCard`, `Message`, `MessageSlot`, `StatusText`, `ToastContainer`, `TransferIcons` | `meetingService`, `summerService` |
| `/coordinator/office-hours/:meetingId/reschedule` | Coordinator | `RescheduleView` (`role="coordinator"`) | `CoordinatorLayout` | `ConfirmDialog`, `Icons`, `LoadState`, `Loading`, `Message`, `RescheduleView`, `Table`, `ToastContainer` | `meetingService`, `summerService` |
| `/coordinator/calendar` | Coordinator | `CalendarSyncPage` | `CoordinatorLayout` | `ConfirmDialog`, `DownloadIconButton`, `Dropdown`, `Icons`, `LoadState`, `Loading`, `Message`, `ReminderPreferencesCard`, `ScheduleGrid`, `StatusText`, `Table`, `ToastContainer`, `TransferIcons` | `calendarService`, `meetingService`, `scheduleService`, `summerService` |
| `/coordinator/profile` | Coordinator | `CoordinatorProfilePage` | `CoordinatorLayout` | `AccountProfileView`, `ProfileView`, `RecentActivityCard` | `activitylogService`, `profileService`, `termService` |
| `/coordinator/advisor-ratings` | Coordinator | `AdvisorRatingsDashboardPage` | `CoordinatorLayout` | `Dropdown`, `FilterDrawer`, `Icons`, `StatusText`, `Table`, `goColumn` | `advisorFeedbackService` |
| `/coordinator/advisor-ratings/by-advisor` | Coordinator | `AdvisorRatingsDashboardPage` (`mode="ratings"`) | `CoordinatorLayout` | `Dropdown`, `FilterDrawer`, `Icons`, `StatusText`, `Table`, `goColumn` | `advisorFeedbackService` |
| `/coordinator/advisor-ratings/workload` | Coordinator | `AdvisorRatingsDashboardPage` (`mode="workload"`) | `CoordinatorLayout` | `Dropdown`, `FilterDrawer`, `Icons`, `StatusText`, `Table`, `goColumn` | `advisorFeedbackService` |
| `/coordinator/advisor-ratings/comments` | Coordinator | `AdvisorRatingsDashboardPage` (`mode="comments"`) | `CoordinatorLayout` | `Dropdown`, `FilterDrawer`, `Icons`, `StatusText`, `Table`, `goColumn` | `advisorFeedbackService` |
| `/coordinator/advisor-ratings/history` | Coordinator | `AdvisorRatingsDashboardPage` (`mode="history"`) | `CoordinatorLayout` | `Dropdown`, `FilterDrawer`, `Icons`, `StatusText`, `Table`, `goColumn` | `advisorFeedbackService` |
| `/coordinator/advisor-ratings/:advisorId/meetings/:meetingId` | Coordinator | `AdvisorMeetingDetailsPage` | `CoordinatorLayout` | `StatusText` | `advisorFeedbackService` |
| `/coordinator/advisor-ratings/:advisorId` | Coordinator | `AdvisorFeedbackHistoryPage` | `CoordinatorLayout` | `ConfirmDialog`, `Message`, `ScheduleMeetingDialog`, `StatusText`, `Table`, `ToastContainer`, `goColumn` | `advisorFeedbackService`, `calendarService` |
| `/coordinator/advisor-feedback` | Coordinator | `AdvisorFeedbackListPage` (`kind="POSITIVE"`) | `CoordinatorLayout` | `FilterDrawer`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer`, `goColumn` | `advisorFeedbackService` |
| `/coordinator/advisor-reports` | Coordinator | `AdvisorFeedbackListPage` (`kind="PROBLEM"`) | `CoordinatorLayout` | `FilterDrawer`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer`, `goColumn` | `advisorFeedbackService` |
| `/coordinator/advisor-feedback/:feedbackId` | Coordinator | `AdvisorFeedbackDetailsPage` | `CoordinatorLayout` | `ConfirmDialog`, `Message`, `ScheduleMeetingDialog`, `StatusText`, `ToastContainer` | `advisorFeedbackService`, `calendarService` |
| `/coordinator/meetings/:advisorId/:meetingId` | Coordinator | `AdvisorMeetingDetailsPage` | `CoordinatorLayout` | `StatusText` | `advisorFeedbackService` |
| `/coordinator/meetings` | Coordinator | `CoordinatorMeetingsPage` | `CoordinatorLayout` | `ConfirmDialog`, `FilterDrawer`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer`, `goColumn` | `advisorFeedbackService` |
| `/coordinator/notifications` | Coordinator | `NotificationsView` | `CoordinatorLayout` | `NotificationsView` | – |
| `/coordinator/schedule-templates` | Coordinator | `ScheduleTemplate` | `CoordinatorLayout` | `AdminCard`, `ConfirmDialog`, `Dropdown`, `Icons`, `Message`, `Notice`, `PageHeading`, `PillButton`, `ScheduleTemplate`, `StateBlock`, `Table`, `TemplateGrid`, `ToastContainer` | `offeringService`, `templateService`, `termService` |
| `/coordinator/schedule-templates/:id/students` | Coordinator | `TemplateStudents` | `CoordinatorLayout` | `AdminCard`, `ConfirmDialog`, `DeadlineNotice`, `Message`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `Table`, `TemplateStudents`, `ToastContainer` | `templateService`, `termService` |
| `/coordinator/schedule/:studentId` | Coordinator | `WeeklySchedule` | `CoordinatorLayout` | `ConfirmDialog`, `DeadlineNotice`, `DownloadIconButton`, `DownloadScheduleButton`, `Icons`, `Message`, `PendingScheduleCard`, `ScheduleGrid`, `ToastContainer`, `TransferIcons`, `WeeklySchedule` | `profileService`, `scheduleService` |
| `/coordinator/schedule-builder` | Coordinator | `CoordinatorScheduleBuilderPage` | `CoordinatorLayout` | `AdminCard`, `AdviseePicker`, `BachelorProjectCard`, `ConfirmDialog`, `CoursesScreen`, `CreditHoursCard`, `DeadlineNotice`, `DownloadIconButton`, `DownloadScheduleButton`, `Dropdown`, `Filter`, `Icons`, `InteractiveLoadingScreen`, `Message`, `MessageSlot`, `Notice`, `PageHeading`, `PendingScheduleCard`, `PillButton`, `ProcessedScheduleScreen`, `RemovalDialogs`, `ScheduleBuilder`, `ScheduleGrid`, `SearchBar`, `SlotsScreen`, `StateBlock`, `StatusText`, `SummerSchedules`, `Table`, `TemplateGrid`, `ToastContainer`, `TransferIcons`, `WeeklySchedule`, `icons` | `advisorService`, `profileService`, `scheduleService`, `studentService`, `summerService` |
| `/coordinator/extra-hours-financials` | Coordinator | `CoordinatorExtraHoursFinancial` | `CoordinatorLayout` | `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `Filter`, `SearchBar`, `Table`, `TransferIcons` | `extraHoursService` |
| `/coordinator/requests/extra-hours` | Coordinator | `CoordinatorExtraHoursPage` | – | `AdminCard`, `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `ExtraHoursRequestsPage`, `Filter`, `FilterDrawer`, `Icons`, `InteractiveLoadingScreen`, `Message`, `MessageSlot`, `Notice`, `NotificationBell`, `NotificationsView`, `PageHeading`, `PillButton`, `SearchBar`, `StateBlock`, `StatusText`, `Table`, `ToastContainer`, `TransferIcons` | `api`, `coordinatorService`, `extraHoursService` |
| `/coordinator/requests/exit-exams` | Coordinator | `CoordinatorExitExamRequestsPage` | `CoordinatorLayout` | `FilterDrawer`, `Icons`, `Message`, `MessageSlot`, `StatusText`, `Table`, `ToastContainer` | `coordinatorService` |
| `/coordinator/requests/exit-exams/:requestId` | Coordinator | `CoordinatorExitExamRequestDetailsPage` | `CoordinatorLayout` | `AdminCard`, `ConfirmDialog`, `Message`, `Notice`, `PageHeading`, `PillButton`, `StateBlock`, `StatusText`, `ToastContainer` | `coordinatorService` |
| `/coordinator/mini-game` | Coordinator | `MiniGamePage` | `CoordinatorLayout` | `InteractiveLoadingScreen`, `MiniGamePage` | – |
| `/coordinator/summer-finalize` | Coordinator | `SummerFinalizePage` | `CoordinatorLayout` | `ConfirmDialog`, `DeadlineNotice`, `Loading`, `Message`, `MessageSlot`, `StatusText`, `Table`, `ToastContainer` | `summerService` |
| `/coordinator/exam-schedules` | Coordinator | `ExamSchedulesList` (`basePath="/coordinator/exam-schedules"`, `canCreate`) | `CoordinatorLayout` | `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExamSchedulesList`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer` | `examScheduleService`, `termService` |
| `/coordinator/exam-schedules/:id` | Coordinator | `ExamScheduleDetails` (`canEdit`) | `CoordinatorLayout` | `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExamScheduleDetails`, `ExamTimetable`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer`, `VoteResultsTable`, `VotingDeadline` | `examScheduleService` |

## Administrator

| Route | Access | Page component | Layout | Shared components | Services |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/admin/dashboard` | Administrator | `AdminDashboard` | `AdminLayout` | – | `activitylogService`, `adminService`, `extraHoursService`, `userService` |
| `/admin/students` | Administrator | `AdminStudentsPage` | `AdminLayout` | `Dropdown`, `Filter`, `FilterDrawer`, `Icons`, `SearchBar`, `StatusBadge`, `StudentManagement`, `Table` | `studentService` |
| `/admin/students/:id` | Administrator | `AdminStudentDetailsPage` | `AdminLayout` | `AccountProfileView`, `PendingScheduleCard`, `ProfileView`, `ScheduleGrid`, `StatusText` | `profileService`, `scheduleService`, `studentService`, `termService` |
| `/admin/students/:id/history` | Administrator | `AdminStudentScheduleHistoryPage` | `AdminLayout` | `DatePicker`, `Dropdown`, `Filter`, `SearchBar`, `Table` | `activitylogService`, `studentService` |
| `/admin/users` | Administrator | `UsersPage` | `AdminLayout` | `ConfirmDialog`, `Dropdown`, `Message`, `MessageSlot`, `Table`, `ToastContainer` | `userService` |
| `/admin/user-accounts` | Administrator | Redirects to `/admin/users` | – | – | – |
| `/admin/terms/new` | Administrator | `TermsPage` | `AdminLayout` | `DatePicker`, `Dropdown`, `Filter`, `Icons`, `Message`, `MessageSlot`, `SearchBar`, `SummerSettingsCard`, `Table`, `TermForm`, `TimePicker`, `ToastContainer` | `authService`, `authStorage`, `termService` |
| `/admin/terms/:id/edit` | Administrator | `TermsPage` | `AdminLayout` | `DatePicker`, `Dropdown`, `Filter`, `Icons`, `Message`, `MessageSlot`, `SearchBar`, `SummerSettingsCard`, `Table`, `TermForm`, `TimePicker`, `ToastContainer` | `authService`, `authStorage`, `termService` |
| `/admin/terms` | Administrator | `TermsPage` | `AdminLayout` | `DatePicker`, `Dropdown`, `Filter`, `Icons`, `Message`, `MessageSlot`, `SearchBar`, `SummerSettingsCard`, `Table`, `TermForm`, `TimePicker`, `ToastContainer` | `authService`, `authStorage`, `termService` |
| `/admin/exam-schedules` | Administrator | `ExamSchedulesList` (`basePath="/admin/exam-schedules"`) | `AdminLayout` | `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExamSchedulesList`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer` | `examScheduleService`, `termService` |
| `/admin/exam-schedules/:id` | Administrator | `ExamScheduleDetails` | `AdminLayout` | `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExamScheduleDetails`, `ExamTimetable`, `Icons`, `Message`, `StatusText`, `Table`, `ToastContainer`, `VoteResultsTable`, `VotingDeadline` | `examScheduleService` |
| `/admin/academic-terms` | Administrator | Redirects to `/admin/terms` | – | – | – |
| `/admin/courses/new` | Administrator | `AdminCoursesPage` | `AdminLayout` | `ConfirmDialog`, `Dropdown`, `Filter`, `ImportIconButton`, `Message`, `MessageSlot`, `Modal`, `SearchBar`, `Table`, `ToastContainer`, `TransferIcons` | `api`, `authService`, `authStorage`, `courseService` |
| `/admin/courses/:id/edit` | Administrator | `AdminCoursesPage` | `AdminLayout` | `ConfirmDialog`, `Dropdown`, `Filter`, `ImportIconButton`, `Message`, `MessageSlot`, `Modal`, `SearchBar`, `Table`, `ToastContainer`, `TransferIcons` | `api`, `authService`, `authStorage`, `courseService` |
| `/admin/courses` | Administrator | `AdminCoursesPage` | `AdminLayout` | `ConfirmDialog`, `Dropdown`, `Filter`, `ImportIconButton`, `Message`, `MessageSlot`, `Modal`, `SearchBar`, `Table`, `ToastContainer`, `TransferIcons` | `api`, `authService`, `authStorage`, `courseService` |
| `/admin/offerings/new` | Administrator | `OfferingsPage` | `AdminLayout` | `ConfirmDialog`, `DeadlineNotice`, `Dropdown`, `Filter`, `Icons`, `Loading`, `Message`, `MessageSlot`, `Modal`, `OfferingFormModal`, `SearchBar`, `Table`, `ToastContainer` | `adminService`, `authService`, `authStorage`, `courseService`, `offeringService`, `summerService`, `userService` |
| `/admin/offerings/:id/edit` | Administrator | `OfferingsPage` | `AdminLayout` | `ConfirmDialog`, `DeadlineNotice`, `Dropdown`, `Filter`, `Icons`, `Loading`, `Message`, `MessageSlot`, `Modal`, `OfferingFormModal`, `SearchBar`, `Table`, `ToastContainer` | `adminService`, `authService`, `authStorage`, `courseService`, `offeringService`, `summerService`, `userService` |
| `/admin/offerings` | Administrator | `OfferingsPage` | `AdminLayout` | `ConfirmDialog`, `DeadlineNotice`, `Dropdown`, `Filter`, `Icons`, `Loading`, `Message`, `MessageSlot`, `Modal`, `OfferingFormModal`, `SearchBar`, `Table`, `ToastContainer` | `adminService`, `authService`, `authStorage`, `courseService`, `offeringService`, `summerService`, `userService` |
| `/admin/offerings/:id` | Administrator | `OfferingDetailsPage` | `AdminLayout` | `ConfirmDialog`, `CourseSlotSchedule`, `Dropdown`, `Message`, `Modal`, `SlotFormModal`, `SummerPublishDialog`, `ToastContainer` | `offeringService`, `summerService` |
| `/offerings/:id` | Administrator | `OfferingDetailsPage` | `AdminLayout` | `ConfirmDialog`, `CourseSlotSchedule`, `Dropdown`, `Message`, `Modal`, `SlotFormModal`, `SummerPublishDialog`, `ToastContainer` | `offeringService`, `summerService` |
| `/admin/import` | Administrator | `ImportCoursesPage` | `AdminLayout` | `Message`, `ToastContainer`, `TransferIcons` | `api` |
| `/admin/profile` | Administrator | `AdminProfilePage` | `AdminLayout` | `AccountProfileView`, `ProfileView`, `RecentActivityCard` | `activitylogService`, `profileService`, `termService` |
| `/admin/notifications` | Administrator | `NotificationsView` | `AdminLayout` | `NotificationsView` | – |
| `/admin/schedule/:studentId` | Administrator | `WeeklySchedule` (`adminView`) | `AdminLayout` | `ConfirmDialog`, `DeadlineNotice`, `DownloadIconButton`, `DownloadScheduleButton`, `Icons`, `Message`, `PendingScheduleCard`, `ScheduleGrid`, `ToastContainer`, `TransferIcons`, `WeeklySchedule` | `profileService`, `scheduleService` |
| `/admin/activity/:activityId` | Administrator | `ScheduleActivityDetails` (`role="administrator"`) | `AdminLayout` | `ScheduleActivityDetails`, `ScheduleGrid` | `activitylogService` |
| `/admin/activity` | Administrator | `ActivityLog` | `AdminLayout` | `DatePicker`, `Dropdown`, `ExportIconButton`, `Filter`, `ScheduleActivityHistory`, `SearchBar`, `Table`, `TransferIcons` | `activitylogService` |
| `/admin/extra-hours-financials` | Administrator | `AdminExtraHoursFinancial` | `AdminLayout` | `ConfirmDialog`, `DatePicker`, `Dropdown`, `ExportIconButton`, `ExtraHoursFinancialsView`, `Filter`, `SearchBar`, `Table`, `TransferIcons` | `extraHoursService` |
| `/admin/mini-game` | Administrator | `MiniGamePage` | `AdminLayout` | `InteractiveLoadingScreen`, `MiniGamePage` | – |
| `/admin/outlets` | Administrator | `FoodOutletsPage` | `AdminLayout` | `ConfirmDialog`, `Dropdown`, `Filter`, `Icons`, `Message`, `MessageSlot`, `SearchBar`, `Table`, `ToastContainer` | `authService`, `authStorage`, `foodOutletService`, `userService` |
| `/admin/outlets/new` | Administrator | `FoodOutletsPage` | `AdminLayout` | `ConfirmDialog`, `Dropdown`, `Filter`, `Icons`, `Message`, `MessageSlot`, `SearchBar`, `Table`, `ToastContainer` | `authService`, `authStorage`, `foodOutletService`, `userService` |
| `/admin/outlets/:id/edit` | Administrator | `FoodOutletsPage` | `AdminLayout` | `ConfirmDialog`, `Dropdown`, `Filter`, `Icons`, `Message`, `MessageSlot`, `SearchBar`, `Table`, `ToastContainer` | `authService`, `authStorage`, `foodOutletService`, `userService` |
| `/admin/outlets` | Administrator | `FoodOutletsPage` | `AdminLayout` | `ConfirmDialog`, `Dropdown`, `Filter`, `Icons`, `Message`, `MessageSlot`, `SearchBar`, `Table`, `ToastContainer` | `authService`, `authStorage`, `foodOutletService`, `userService` |

## Shared layout (all portals)

Every portal page is wrapped by one layout, `components/layout/AppShell.jsx`. `AdminLayout`, `AdvisorLayout`, `CoordinatorLayout` and `StudentLayout` only pass the role configuration from `components/layout/roles/<role>.js`.

- **Sidebar** (`AppSidebar`): brand link to the dashboard, collapsible navigation groups, and an identity link to the profile page. The groups, the active-link rule and the exact-match links come from the role config.
- **Top bar**: back button (behaviour per role), page title, the mini-game button (opens `/<role>/mini-game`; pressed again it goes back), the notification bell and the account menu. The back button is hidden on the dashboard.
- **Loading screen**: pages wrapped in `gate(...)` in `AppRoutes.jsx` (`RouteLoadingGate`) show the interactive loading screen while their first requests are running. The shared components and services listed for a route are those of the page itself, not of this wrapper.
- **Account menu** (`AccountMenu`): avatar button; Account Details goes to the profile page, Log out opens `LogoutDialog` (closes on Escape, backdrop click or Cancel).
- **Role differences kept on purpose**: the administrator sidebar re-opens the group of the current page on every navigation; the advisor shell hides its top bar on `/advisor/requests/slot-changes/:requestId` (that page draws its own); the student sidebar offers more groups to students whose `studentType` is `ADVISING`, and the account menu names the student type.

## Shared list experience (search, filters, tables)

List pages share one implementation, so search, filters and tables read the same everywhere.

- **Filter bar**: a `section` or `div` with class `filter-bar` containing `filter-bar__field` children (`--grow` takes the free width, `--fixed` is a 130px dropdown, `--wide` a 200px dropdown) and a `filter-bar__actions` group. Labels sit above the controls. Styles: `styles/components/filter-bar.css`.
- **Filter drawer**: `FilterTrigger` (the Filters button, with the count of applied filters) opens `FilterDrawer`, a right-side panel that receives `groups` as `[{ key, label, options: [{ label, value }] }]`. Changes are drafts until **Apply Filters** is pressed; closing discards them. Styles: `styles/components/filter-drawer.css`.
- **Active filters**: an `active-filters` row renders one `active-filters__chip` per applied filter with a remove button, followed by `active-filters__clear` ("Clear All"), which resets the search and every filter.
- **Table**: `components/common/Table/Table.jsx` renders `styles/components/table.css`. Columns are `{ key, title, render?, nowrap?, minWidth? }`; every cell is left-aligned. Add `data-table--card` to a table that must keep the roomier card look (used only on the student Weekly Schedule).
- **Search input**: `SearchBar` (class `search-field`); labelled dropdowns: `Filter` (class `select-filter`).

Routes whose pages (or the components they render) use the filter bar:

| Portal | Routes |
| :--- | :--- |
| Student | `/student/schedule-history`, `/student/registered-courses`, `/student/office-hours`, `/student/transactions`, `/student/transactions/deferred/:id`, `/student/transactions/receipts/:id`, `/student/transactions/refunds/:id`, `/student/extra-hours` |
| Advisor | `/advisor/students`, `/advisor/schedule-builder`, `/advisor/requests/slot-changes`, `/advisor/graduation-plans`, `/advisor/exams`, `/advisor/requests/exit-exams`, `/advisor/orders`, `/advisor/orders/:id`, `/advisor/requests/extra-hours`, `/advisor/office-hours`, `/advisor/summer-schedules`, `/advisor/food-orders` |
| Coordinator | `/coordinator/students`, `/coordinator/students/:id/advisor`, `/coordinator/students/:id/history`, `/coordinator/advisors`, `/coordinator/pending-work`, `/coordinator/requests/mandatory-removal`, `/coordinator/requests/slot-changes`, `/coordinator/graduation-plans`, `/coordinator/graduation-plans/:planId`, `/coordinator/activity`, `/coordinator/office-hours`, `/coordinator/advisor-ratings`, `/coordinator/advisor-ratings/by-advisor`, `/coordinator/advisor-ratings/workload`, `/coordinator/advisor-ratings/comments`, `/coordinator/advisor-ratings/history`, `/coordinator/advisor-feedback`, `/coordinator/advisor-reports`, `/coordinator/meetings`, `/coordinator/schedule-templates`, `/coordinator/schedule-builder`, `/coordinator/extra-hours-financials`, `/coordinator/requests/extra-hours`, `/coordinator/requests/exit-exams`, `/coordinator/exam-schedules`, `/coordinator/exam-schedules/:id` |
| Administrator | `/admin/students`, `/admin/students/:id/history`, `/admin/users`, `/admin/terms/new`, `/admin/terms/:id/edit`, `/admin/terms`, `/admin/exam-schedules`, `/admin/exam-schedules/:id`, `/admin/courses/new`, `/admin/courses/:id/edit`, `/admin/courses`, `/admin/offerings/new`, `/admin/offerings/:id/edit`, `/admin/offerings`, `/admin/activity`, `/admin/extra-hours-financials`, `/admin/outlets`, `/admin/outlets/new`, `/admin/outlets/:id/edit`, `/admin/outlets` |

## Service endpoints

HTTP calls made by each service file (path parameters shown as `:id`). Request and response bodies are in `docs/api/`.

### `activitylogService`

- `GET /activity`
- `GET /activity/:id`
- `GET /activity/student/:id`

### `adminService`

- `GET /courses`
- `GET /students`
- `GET /terms`

### `advisorFeedbackService`

- `GET /advisor-feedback/advisors/:id/history`
- `GET /advisor-feedback/dashboard`
- `GET /advisor-feedback/feedback`
- `GET /advisor-feedback/meetings`
- `GET /advisor-feedback/meetings/mine`
- `GET /advisor-feedback/mine`
- `PATCH /advisor-feedback/feedback/:id/flagged`
- `PATCH /advisor-feedback/feedback/:id/reviewed`
- `PATCH /advisor-feedback/meetings/:id/accept`
- `PATCH /advisor-feedback/meetings/:id/confirm-proposal`
- `PATCH /advisor-feedback/meetings/:id/outcome`
- `PATCH /advisor-feedback/meetings/:id/propose`
- `PATCH /advisor-feedback/meetings/:id/reject-proposal`
- `POST /advisor-feedback/feedback`
- `POST /advisor-feedback/meetings`
- `POST /advisor-feedback/ratings`

### `advisorService`

- `DELETE /advisors/students/:id/draft/all-slots`
- `DELETE /advisors/students/:id/draft/courses/:id`
- `DELETE /advisors/students/:id/draft/slots/:id`
- `DELETE /graduation/:id`
- `GET /activity/student/:id`
- `GET /advisors/academic-history/:id`
- `GET /advisors/advisees`
- `GET /advisors/advising-students`
- `GET /advisors/advisor-students`
- `GET /advisors/courses/:id/available-slots`
- `GET /advisors/mandatory-candidates/:id`
- `GET /advisors/scheduling-preferences/:id`
- `GET /advisors/students/:id/bachelor-eligibility`
- `GET /advisors/students/:id/draft`
- `GET /advisors/students/:id/draft/validate`
- `GET /advisors/students/:id/eligible-courses`
- `GET /advisors/students/:id/profile`
- `GET /courses`
- `GET /exit-exams`
- `GET /extra-hours`
- `GET /food-orders/:id`
- `GET /food-orders/active`
- `GET /food-orders/history`
- `GET /graduation`
- `GET /offerings`
- `GET /slot-changes/advising-requests`
- `GET /slot-changes/advising-requests/:id`
- `GET /terms`
- `POST /advisors/students/:id/create-draft-schedule`
- `POST /advisors/students/:id/draft/courses`
- `POST /advisors/students/:id/draft/courses/:id/slots`
- `POST /advisors/students/:id/draft/process`
- `POST /advisors/students/:id/draft/ready-for-review`
- `POST /advisors/students/:id/draft/reopen`
- `POST /advisors/students/:id/draft/save`
- `POST /advisors/students/:id/remove-mandatory-course`
- `POST /advisors/students/:id/request-mandatory-course-removal`
- `POST /advisors/students/:id/restore-mandatory-course`
- `POST /exit-exams`
- `POST /extra-hours`
- `POST /food-orders/:id/cancel`
- `POST /graduation`
- `POST /graduation/:id/submit`
- `POST /slot-changes/advising-requests/:id/decision`
- `PUT /advisors/students/:id/draft/bachelor-decision`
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
- `GET /advisors/registered-staff`
- `GET /courses`
- `GET /exit-exams`
- `GET /extra-hours`
- `GET /graduation/submitted`
- `GET /mandatory-courses/requests`
- `GET /offerings`
- `GET /slot-changes/advising-requests`
- `GET /slot-changes/advising-requests/:id`
- `GET /students`
- `GET /terms`
- `POST /advisors`
- `POST /slot-changes/advising-requests/:id/decision`
- `PUT /exit-exams/:id/decision`
- `PUT /extra-hours/:id`

### `courseService`

- `DELETE /courses/:id`
- `GET /courses`
- `POST /courses`
- `PUT /courses/:id`

### `examScheduleService`

- `DELETE /exam-schedules/:id/placements/:id`
- `GET /exam-schedules`
- `GET /exam-schedules/:id`
- `GET /exam-schedules/:id/results`
- `GET /exam-schedules/minimum-days`
- `GET /exam-schedules/slots`
- `POST /exam-schedules`
- `POST /exam-schedules/:id/publish-draft`
- `POST /exam-schedules/:id/publish-final`
- `POST /exam-schedules/:id/suggest`
- `POST /exam-schedules/:id/swap`
- `POST /exam-schedules/:id/voting/open`
- `PUT /exam-schedules/:id/period`
- `PUT /exam-schedules/:id/placements`
- `PUT /exam-schedules/:id/vote`

### `extraHoursService`

- `GET /extra-hours/:id/history`
- `GET /extra-hours/checkout/:id/confirm`
- `GET /extra-hours/financials`
- `GET /extra-hours/limit`
- `GET /extra-hours/my`
- `GET /extra-hours/my/settlements`
- `PATCH /extra-hours/:id/cancel`
- `POST /extra-hours/:id/checkout`
- `POST /extra-hours/:id/pay`
- `POST /extra-hours/:id/refund`
- `POST /extra-hours/:id/settlement-choice`

### `foodOrderService`

- `GET /food-orders/checkout/:id/confirm`
- `GET /food-orders/outlets`
- `GET /food-orders/outlets/:id/menu`
- `POST /food-orders`
- `POST /food-orders/:id/checkout`

### `foodOutletService`

- `DELETE /food-orders/outlets/:id`
- `GET /food-orders/outlets/all`
- `PATCH /food-orders/outlets/:id`
- `POST /food-orders/outlets`

### `graduationService`

- `GET /exit-exams/mine`
- `GET /graduation/:id`
- `GET /graduation/my-plan`
- `GET /graduation/plannable-offerings`
- `GET /graduation/rejected`
- `GET /graduation/rejected/:id`
- `GET /graduation/submitted`
- `PUT /graduation/:id/decision`

### `mandatoryCourseService`

- `GET /advisors`
- `GET /mandatory-courses/requests`
- `GET /mandatory-courses/requests/:id`
- `PATCH /mandatory-courses/requests/:id/respond`

### `meetingService`

- `DELETE /meetings/:id/change-requests`
- `DELETE /meetings/slots/:id`
- `GET /meetings`
- `GET /meetings/:id`
- `GET /meetings/:id/calendar.ics`
- `GET /meetings/:id/reschedule-slots`
- `GET /meetings/follow-ups`
- `GET /meetings/reminder-preferences`
- `GET /meetings/slots/available`
- `GET /meetings/slots/mine`
- `PATCH /meetings/slots/:id`
- `POST /meetings`
- `POST /meetings/:id/cancel`
- `POST /meetings/:id/change-requests`
- `POST /meetings/:id/change-requests/decision`
- `POST /meetings/slots`
- `PUT /meetings/:id/record`
- `PUT /meetings/reminder-preferences`

### `notificationService`

- `GET /notifications`
- `PATCH /notifications/:id/read`
- `POST /notifications/read-all`

### `offeringService`

- `DELETE /offerings/:id`
- `DELETE /offerings/:id/slots/:id`
- `GET /offerings`
- `GET /offerings/:id`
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
- `GET /schedules/available-groups`
- `GET /schedules/slots/my`
- `GET /schedules/swaps/eligible`
- `GET /schedules/swaps/my`
- `GET /slot-changes/my-requests/:id`
- `PATCH /schedules/slots/:id/withdraw`
- `PATCH /schedules/swaps/:id/complete`
- `PATCH /schedules/swaps/:id/withdraw`
- `POST /schedules/:id/accept`
- `POST /schedules/slots/request`
- `POST /schedules/swaps`

### `studentService`

- `GET /advisors`
- `GET /advisors/students/:id/profile`
- `GET /students`
- `GET /students/:id`
- `GET /students/advising-details/:id`
- `GET /students/filter`
- `PATCH /students/:id/advisor`

### `summerService`

- `DELETE /summer/registrations/:id`
- `GET /summer/checkout/:id/confirm`
- `GET /summer/courses`
- `GET /summer/payments`
- `GET /summer/schedules`
- `GET /summer/terms/:id/results`
- `GET /summer/terms/current`
- `GET /summer/voting`
- `POST /summer/registrations`
- `POST /summer/registrations/:id/checkout`
- `POST /summer/registrations/:id/pay`
- `POST /summer/requests`
- `POST /summer/schedules/:id/finalize`
- `POST /summer/terms/:id/finalize`
- `PUT /summer/requests/:id/advisor-decision`
- `PUT /summer/voting`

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
