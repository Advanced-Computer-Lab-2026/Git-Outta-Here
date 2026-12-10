# Client File Structure & Overview

Frontend architecture of the University Advising System (React 18 + Vite). Every directory and file under `university-advising-system/client/` is listed below with its purpose. The tree is generated from the filesystem. See [Styling conventions](../frontend/styling.md) for how the stylesheets are organized.

```text
university-advising-system/client/
├── public/                                         # Static assets available to the browser
│   ├── favicon.ico                                 # Application icon
│   └── Transform.png                               # Image asset
├── src/                                            # Frontend source code
│   ├── assets/                                     # Static media files
│   │   ├── icons/                                  # UI icons and vector graphics
│   │   │   ├── gameicon.png                        # Icon of the mini-game button in the top bar
│   │   │   └── Notification Bell.png               # Image asset
│   │   └── images/                                 # Application images and logos
│   │       ├── friends.png                         # Image asset
│   │       ├── friends2.png                        # Image asset
│   │       ├── friends3.png                        # Image asset
│   │       ├── guc.png                             # Image asset
│   │       ├── gucBG.png                           # Image asset
│   │       ├── laroma.png                          # Image asset
│   │       ├── laroma4.png                         # Image asset
│   │       ├── mulliri.png                         # Image asset
│   │       ├── mulliri2.png                        # Image asset
│   │       ├── tbs.png                             # Image asset
│   │       ├── tbs2.png                            # Image asset
│   │       └── tbs3.png                            # Image asset
│   ├── components/                                 # Reusable UI components, grouped by domain
│   │   ├── administrator/                          # Administrator-specific UI
│   │   │   ├── ui/                                 # Shared administrator UI primitives (card, heading, notice, state block, pill button)
│   │   │   │   ├── AdminCard.jsx                   # White card surface used on administrator pages
│   │   │   │   ├── adminUI.css                     # Card, heading, notice and state-block styles for the administrator primitives
│   │   │   │   ├── index.jsx                       # Exports the shared administrator primitives (loads adminUI.css)
│   │   │   │   ├── Notice.jsx                      # Alert banner (error, success, warning)
│   │   │   │   ├── PageHeading.jsx                 # Eyebrow, title and subtitle header block
│   │   │   │   ├── PillButton.jsx                  # Call-to-action button (primary, neutral, danger) built on the shared .btn classes
│   │   │   │   └── StateBlock.jsx                  # Centered placeholder for loading and empty states
│   │   │   ├── AdminLayout.jsx                     # Administrator layout (wraps AppShell with the admin config)
│   │   │   ├── CourseSlotSchedule.css              # Styles for CourseSlotSchedule.jsx
│   │   │   ├── CourseSlotSchedule.jsx              # Weekly grid of a course offering's slots (maps start times to the five timetable slots)
│   │   │   ├── OfferingFormModal.css               # Styles for OfferingFormModal.jsx
│   │   │   ├── OfferingFormModal.jsx               # Modal for course offering details
│   │   │   ├── SlotFormModal.jsx                   # Modal for time slot details
│   │   │   ├── summerPublishDialog.css             # Styles for summerPublishDialog.jsx
│   │   │   ├── SummerPublishDialog.jsx             # Confirmation asking for the minimum enrolment when a Summer offering is published (Req. 133)
│   │   │   ├── summerSettings.js                   # Defaults, validation and payload of the Summer term settings
│   │   │   ├── SummerSettingsCard.jsx              # Voting and registration card of the Summer term form (Req. 129)
│   │   │   ├── termForm.css                        # Styles for termForm.jsx
│   │   │   ├── TermForm.jsx                        # Create / edit form for an academic term, with suggested dates
│   │   │   └── termUtils.js                        # Helpers for academic terms: season and year parsing, default dates
│   │   ├── advising/                               # Advising schedule builder (shared by advisor and coordinator)
│   │   │   └── scheduleBuilder/                    # Screens, cards and the state hook of the advising schedule builder
│   │   │       ├── AdviseePicker.jsx               # Advisee list of the Advising Schedules page (search, workflow-status filter, table)
│   │   │       ├── BachelorProjectCard.jsx         # Bachelor-project card on the Mandatory page: switch, term, Add to draft (Req 60)
│   │   │       ├── courseRules.js                  # Humanities codes, bachelor limits, counts, limit issues and terms, accepted removal reasons
│   │   │       ├── CoursesScreen.jsx               # Mandatory and Eligible course pages: credit-hours card with the page arrow, course table (Reqs 59-64, 69-73)
│   │   │       ├── CreditHoursCard.jsx             # Credit-hours card (figures, bar, page controls) shared by the builder pages (Req 73)
│   │   │       ├── icons.jsx                       # Line icons (next arrow, new draft) for the builder's icon buttons
│   │   │       ├── preferenceMarks.js              # Student scheduling preferences turned into axis lines, preferred-group stars, Day off labels and the ? panel's details (Reqs 57, 62)
│   │   │       ├── ProcessedScheduleScreen.jsx     # Processed schedule: the student's weekly-schedule page with Reopen (Reqs 81, 82)
│   │   │       ├── RemovalDialogs.jsx              # Advisor removal-request dialog and coordinator removal confirmation (Reqs 64, 69)
│   │   │       ├── ScheduleBuilder.css             # Styles for the builder shell and its screens
│   │   │       ├── ScheduleBuilder.jsx             # Shell: picker without ?studentId, otherwise the screen that still needs work
│   │   │       ├── SlotsScreen.jsx                 # Slots page: course dropdown, Save draft and review action, Available slots (with the preferences ? panel) and Schedule grids, review-issues and save-reminder dialogs, validation (Reqs 75-81)
│   │   │       ├── SummerSchedules.jsx             # Paid Summer schedules to review and finalize, in Advising Schedules (Req. 140)
│   │   │       └── useScheduleBuilder.js           # Shared data loading and server actions of every builder screen
│   │   ├── advisor/                                # Advisor-specific UI
│   │   │   ├── AdvisorLayout.jsx                   # Advisor layout (wraps AppShell with the advisor config)
│   │   │   ├── AdvisorStudentsCard.css             # Styles for AdvisorStudentsCard.jsx
│   │   │   └── AdvisorStudentsCard.jsx             # "My students" card on the advisor profile (up to five advisees)
│   │   ├── auth/                                   # Authentication forms
│   │   │   ├── ForgotPasswordForm.jsx              # Request password reset interface
│   │   │   ├── LoginForm.jsx                       # User login interface
│   │   │   └── ResetPasswordForm.jsx               # New password entry interface
│   │   ├── common/                                 # Shared components used by several roles
│   │   │   ├── ConfirmDialog/                      # The one confirmation dialog for every role (icon tile, title, text, extra content, Cancel, confirm); also exports StateConfirmDialog
│   │   │   │   └── ConfirmDialog.jsx               # The one confirmation dialog for every role (icon tile, title, text, extra content, Cancel, confirm); also exports StateConfirmDialog
│   │   │   ├── DatePicker/                         # Replaces the browser's date input: trigger, calendar, keyboard
│   │   │   │   └── DatePicker.jsx                  # Replaces the browser's date input: trigger, calendar, keyboard
│   │   │   ├── DeadlineNotice/                     # Renders the card; nothing without a message
│   │   │   │   ├── DeadlineNotice.css              # The card style (outline border, 8px corners, header-band fill)
│   │   │   │   └── DeadlineNotice.jsx              # Renders the card; nothing without a message
│   │   │   ├── DownloadIconButton/                 # Icon-only download button (arrow over a base line) shared by the weekly schedule, profile calendar and academic records
│   │   │   │   └── DownloadIconButton.jsx          # Icon-only download button (arrow over a base line) shared by the weekly schedule, profile calendar and academic records
│   │   │   ├── Dropdown/                           # Replaces the browser's select: trigger, menu, search, keyboard
│   │   │   │   └── Dropdown.jsx                    # Replaces the browser's select: trigger, menu, search, keyboard
│   │   │   ├── ExportIconButton/                   # Export icon button (tray with an arrow out), no text
│   │   │   │   └── ExportIconButton.jsx            # Export icon button (tray with an arrow out), no text
│   │   │   ├── ExtraHours/                         # Extra hours request and financial record views
│   │   │   │   ├── extraHours.css                  # Styles: extraHours
│   │   │   │   ├── extraHoursFinancials.css        # Styles: extraHoursFinancials
│   │   │   │   ├── ExtraHoursFinancialsView.jsx    # Financial records of extra hours: search, filter, export, refund (coordinator and administrator)
│   │   │   │   ├── extraHoursRequestDetails.css    # Styles: extraHoursRequestDetails
│   │   │   │   └── ExtraHoursRequestsPage.jsx      # Extra hours request list with search and filters (coordinator)
│   │   │   ├── Filter/                             # Generic data filtering component
│   │   │   │   └── Filter.jsx                      # Generic data filtering component
│   │   │   ├── FilterDrawer/                       # Right-side filter drawer of checkbox groups, plus FilterTrigger
│   │   │   │   └── FilterDrawer.jsx                # Right-side filter drawer of checkbox groups, plus FilterTrigger
│   │   │   ├── Icons/                              # Pen, trash, close, help (? in a circle), star, create and duplicate icons
│   │   │   │   └── Icons.jsx                       # Pen, trash, close, help (? in a circle), star, create and duplicate icons
│   │   │   ├── ImportIconButton/                   # Import icon button (tray with an arrow in), no text
│   │   │   │   └── ImportIconButton.jsx            # Import icon button (tray with an arrow in), no text
│   │   │   ├── Loading/                            # Spinner/Loading state indicator
│   │   │   │   ├── Loading.css                     # Styles for Loading.jsx
│   │   │   │   └── Loading.jsx                     # Spinner/Loading state indicator
│   │   │   ├── LoadingScreen/                      # Interactive loading screen (mini-game) and the route wrapper that shows it
│   │   │   │   ├── interactiveLoadingScreen.css    # Styles for InteractiveLoadingScreen.jsx
│   │   │   │   ├── InteractiveLoadingScreen.jsx    # Loading screen with a progress strip and one of three mini-games
│   │   │   │   └── RouteLoadingGate.jsx            # Shows the loading screen while the first requests of a page are running
│   │   │   ├── MandatoryRemoval/                   # Mandatory course removal request views
│   │   │   │   └── MandatoryRemovalStatus.jsx      # Status badge for mandatory removal requests
│   │   │   ├── Message/                            # The one success / error / warning message
│   │   │   │   └── Message.jsx                     # Success, error and warning message with an optional bold lead-in and dismiss button
│   │   │   ├── MiniGame/                           # Mini-game page opened from the top bar
│   │   │   │   └── MiniGamePage.jsx                # The mini-game as a page, with an Exit button
│   │   │   ├── Modal/                              # Pop-up dialog container
│   │   │   │   ├── Modal.css                       # Styles for Modal.jsx
│   │   │   │   └── Modal.jsx                       # Pop-up dialog container
│   │   │   ├── NotificationBell/                   # Notification alert icon
│   │   │   │   ├── NotificationBell.css            # Styles for NotificationBell.jsx
│   │   │   │   └── NotificationBell.jsx            # Notification alert icon
│   │   │   ├── NotificationsView/                  # Shared notification list; role-aware deep links (Reqs 117/119/121)
│   │   │   │   ├── notificationsView.css           # Styles for notificationsView.jsx
│   │   │   │   └── NotificationsView.jsx           # Shared notification list; role-aware deep links (Reqs 117/119/121)
│   │   │   ├── ProfileView/                        # User profile display and settings
│   │   │   │   ├── AccountProfileView.css          # Styles for AccountProfileView.jsx
│   │   │   │   ├── AccountProfileView.jsx          # Account profile card shared by all roles; exports the active-term hook
│   │   │   │   ├── ProfileSchedule.jsx             # Read-only weekly calendar of a student's finalized schedule
│   │   │   │   ├── ProfileView.css                 # Styles for ProfileView.jsx
│   │   │   │   ├── ProfileView.jsx                 # User profile display and settings
│   │   │   │   ├── RecentActivityCard.css          # Styles for RecentActivityCard.jsx
│   │   │   │   └── RecentActivityCard.jsx          # "Recent Activity" card on coordinator and administrator profiles
│   │   │   ├── ScheduleActivityHistory/            # Activity history list for schedule processing and reopening
│   │   │   │   ├── activityFormat.js               # Shared labels and date/role formatting for the schedule activity pages
│   │   │   │   ├── scheduleActivityDetails.css     # Styles for scheduleActivityDetails.jsx
│   │   │   │   ├── ScheduleActivityDetails.jsx     # Details of one schedule activity entry
│   │   │   │   ├── scheduleActivityHistory.css     # Styles for scheduleActivityHistory.jsx
│   │   │   │   └── ScheduleActivityHistory.jsx     # Activity history list for schedule processing and reopening
│   │   │   ├── SearchBar/                          # Global search input
│   │   │   │   └── SearchBar.jsx                   # Global search input
│   │   │   ├── SlotChangeRequests/                 # Slot-change request list, details and status
│   │   │   │   ├── slotChangeRequestAccount.css    # Styles: slotChangeRequestAccount
│   │   │   │   ├── slotChangeRequestDetails.css    # Styles for slotChangeRequestDetails.jsx
│   │   │   │   ├── SlotChangeRequestDetails.jsx    # One slot-change request with timetable comparison and approve / reject
│   │   │   │   ├── slotChangeRequests.css          # Styles: slotChangeRequests
│   │   │   │   ├── SlotChangeRequestsPage.jsx      # Slot-change request list shared by advisor and coordinator
│   │   │   │   ├── slotChangeStatus.css            # Styles for slotChangeStatus.jsx
│   │   │   │   └── SlotChangeStatus.jsx            # Status badge for slot-change requests
│   │   │   ├── StatusBadge/                        # Color-coded status indicators
│   │   │   │   ├── StatusBadge.css                 # Styles for StatusBadge.jsx
│   │   │   │   └── StatusBadge.jsx                 # Color-coded status indicators
│   │   │   ├── StatusText/                         # Status shown as coloured text with a dot
│   │   │   │   └── StatusText.jsx                  # Coloured status text with a dot; also the workflow status colours
│   │   │   ├── StudentManagement/                  # High-level student record management
│   │   │   │   └── StudentManagement.jsx           # High-level student record management
│   │   │   ├── Table/                              # Standardized data table component
│   │   │   │   └── Table.jsx                       # Standardized data table component
│   │   │   ├── TimePicker/                         # The time picker, in the colour scheme
│   │   │   │   └── TimePicker.jsx                  # Hour, minute and AM / PM picker used instead of the browser time input
│   │   │   ├── Toast/                              # Toast notification display
│   │   │   │   ├── MessageSlot.jsx                 # Slot at the top of the page content (rendered by AppShell)
│   │   │   │   └── ToastContainer.jsx              # Renders the current toast notification
│   │   │   └── TransferIcons/                      # The download, upload, export and import glyphs
│   │   │       └── TransferIcons.jsx               # The download, upload, export and import glyphs
│   │   ├── coordinator/                            # Coordinator-specific UI
│   │   │   ├── CoordinatorLayout.jsx               # Coordinator layout (wraps AppShell with the coordinator config)
│   │   │   ├── goColumn.jsx                        # Arrow column (dashboard GoArrow) for table rows that open a page
│   │   │   └── ScheduleMeetingDialog.jsx           # Coordinator schedules a meeting with the advisor or the student (Reqs 155, 160)
│   │   ├── exams/
│   │   │   ├── AdvisorExams.jsx                    # The published schedule as a read-only grid for advisors, with an advising-student filter
│   │   │   ├── exams.css                           # Styles: exams
│   │   │   ├── ExamScheduleDetails.jsx             # One schedule: Schedule and Voting tabs, course picker and the slot grid, publish and voting switches (Coordinator; read only for the Administrator)
│   │   │   ├── ExamSchedulesList.jsx               # The schedules of the term and the create dialog
│   │   │   ├── ExamTimetable.jsx                   # Dates by slots grid, with an add action per cell
│   │   │   ├── PublishedExams.jsx                  # A student's published exams as a grid, with the swap-icon vote
│   │   │   ├── VoteResultsTable.jsx                # Voting results: the requested exam swaps as a table
│   │   │   └── VotingDeadline.jsx                  # When voting closes, the time left, and the reload at the deadline
│   │   ├── extraHours/                             # Extra hours, payment and wallet UI
│   │   │   ├── ExtraHoursDecisionHistory.css       # Styles for ExtraHoursDecisionHistory.jsx
│   │   │   ├── ExtraHoursDecisionHistory.jsx       # Status and decision history of an extra hours request (Req 95)
│   │   │   ├── extraHoursShared.css                # Styles shared by the payment and receipt cards
│   │   │   ├── Payment.css                         # Styles for Payment.jsx
│   │   │   ├── Payment.jsx                         # Payment processing interface
│   │   │   ├── PaymentReceipt.css                  # Styles for PaymentReceipt.jsx
│   │   │   └── PaymentReceipt.jsx                  # Transaction confirmation view
│   │   ├── layout/                                 # App shell shared by all four roles (sidebar, top bar, account menu, logout dialog)
│   │   │   ├── roles/                              # Per-role configuration for the app shell (navigation, titles, back behaviour)
│   │   │   │   ├── admin.js                        # Administrator navigation, titles and back behaviour
│   │   │   │   ├── advisor.js                      # Advisor navigation, titles and back behaviour
│   │   │   │   ├── coordinator.js                  # Coordinator navigation, titles and back behaviour
│   │   │   │   ├── scheduleBuilderBack.js          # Back inside a student's schedule builder: Slots, Eligible, Mandatory, then the list (processed: the list)
│   │   │   │   └── student.js                      # Student navigation (advising or regular), titles and back behaviour
│   │   │   ├── AccountMenu.jsx                     # Avatar button with Account Details and Log out
│   │   │   ├── AppShell.jsx                        # Layout shared by every role; takes a role config
│   │   │   ├── AppSidebar.jsx                      # Sidebar with collapsible navigation groups and the identity link
│   │   │   ├── layoutUtils.js                      # Helper that builds the initials shown in avatars
│   │   │   ├── LogoutDialog.jsx                    # Logout confirmation dialog
│   │   │   └── PageTitleContext.js                 # usePageTitleSuffix / usePageTitle: a page adds a detail after the top bar title, or replaces it; useBackGuard holds Back
│   │   ├── meetings/                               # Office hours and meetings (Req. 149-155)
│   │   │   ├── AvailabilityTab.jsx                 # Published office hour times of an advisor or coordinator
│   │   │   ├── BookingTab.jsx                      # Open times and the booking dialog
│   │   │   ├── FollowUpActions.jsx                 # Submit and review icons and dialogs
│   │   │   ├── FollowUpTimeDialog.jsx              # Meeting time of a follow-up action
│   │   │   ├── FollowUpsTab.jsx                    # Follow-up actions to do and to review
│   │   │   ├── LoadState.jsx                       # Loading and retry states of the meeting views
│   │   │   ├── MeetingDetails.jsx                  # One meeting: facts, changes, calendar file, record, history
│   │   │   ├── MeetingDialogs.jsx                  # Cancel and mode-switch dialogs
│   │   │   ├── MeetingActions.jsx                  # Reschedule, switch and cancel icons of meeting tables
│   │   │   ├── MeetingRecordCard.jsx               # Record and follow-up actions tabs of a meeting
│   │   │   ├── meetings.css                        # Styles: meetings
│   │   │   ├── MeetingsTab.jsx                     # Meeting list with search and filters
│   │   │   ├── OfficeHoursView.jsx                 # The tabbed Office Hours page of each role
│   │   │   ├── ReminderPreferencesCard.jsx         # Meeting and follow-up reminder settings (on Calendar Sync)
│   │   │   ├── RescheduleView.jsx                  # Req 151: pick another of the host's open times for a meeting
│   │   │   └── UpcomingMeetings.jsx                # Coming meetings on the first Office Hours tab
│   │   ├── schedule/                               # Scheduling and modification UI
│   │   │   ├── adminSchedule.css                   # Styles: adminSchedule
│   │   │   ├── DownloadScheduleButton.jsx          # Download-as-PDF icon for a schedule card (weekly schedule, profile)
│   │   │   ├── PendingScheduleCard.css             # Styles for PendingScheduleCard.jsx
│   │   │   ├── PendingScheduleCard.jsx             # Schedule card while there is no schedule to show (title, note, the card icons)
│   │   │   ├── ScheduleGrid.jsx                    # The one read-only weekly schedule grid and card title (reference: administrator student details)
│   │   │   ├── scheduleTemplate.css                # Styles for scheduleTemplate.jsx
│   │   │   ├── ScheduleTemplate.jsx                # View and select schedule patterns
│   │   │   ├── TemplateGrid.jsx                    # Weekly grid used to build and show schedule templates
│   │   │   ├── TemplateStudents.jsx                # Assign Students page for a schedule template
│   │   │   ├── WeeklySchedule.css                  # Styles for WeeklySchedule.jsx
│   │   │   └── WeeklySchedule.jsx                  # Calendar view of the weekly plan
│   │   ├── student/                                # Student-specific UI
│   │   │   ├── StudentLayout.jsx                   # Student layout (wraps AppShell with the student config)
│   │   │   └── SwapScheduleCarousel.jsx            # One-at-a-time schedule carousel used on the swap pages
│   │   ├── CatCursor.css                           # Styles for CatCursor.jsx
│   │   └── CatCursor.jsx                           # Cat animation shown at the pointer when the page address changes (mounted in App.jsx)
│   ├── context/                                    # State management (React Context)
│   │   ├── AuthContext.jsx                         # Global user authentication state
│   │   ├── LoadingContext.jsx                      # Counts running requests for the loading screen
│   │   ├── NotificationContext.jsx                 # Global notification state; subscribes to Socket.IO (Reqs 117/119)
│   │   └── ToastContext.jsx                        # Global toast notification state
│   ├── hooks/                                      # Custom React hooks
│   │   ├── useAdvisingDeadline.js                  # The active term's advising deadline, which closes the schedule builder (Req. 16, 17)
│   │   ├── useAuth.js                              # Hook for accessing auth state/methods
│   │   ├── useCourseNames.js                       # Course code -> name from the catalogue, shared by every schedule layout
│   │   ├── useNotifications.js                     # Hook for managing notifications
│   │   └── useSessionState.js                      # useState kept in sessionStorage (list filters survive opening a row)
│   ├── pages/                                      # Route-level page components, each with its own stylesheet
│   │   ├── administrator/                          # Administrator pages
│   │   │   ├── activityLog.jsx                     # Administrator activity history page
│   │   │   ├── adminCourses.css                    # Styles: adminCourses
│   │   │   ├── AdminDashboard.jsx                  # Admin main activity overview
│   │   │   ├── adminOfferings.css                  # Styles: adminOfferings
│   │   │   ├── adminOverview.css                   # Styles shared by all role dashboards
│   │   │   ├── adminStudentDetails.css             # Styles: adminStudentDetails
│   │   │   ├── adminStudents.css                   # Styles: adminStudents (headings, loading and error blocks, action buttons; the filter bar itself comes from styles/components/filter-bar.css)
│   │   │   ├── adminTerms.css                      # Styles: adminTerms
│   │   │   ├── adminUsers.css                      # Styles: adminUsers
│   │   │   ├── courseFormTheme.css                 # Colours and shape of the create / edit course form (layout unchanged)
│   │   │   ├── CoursesPage.css                     # Styles for CoursesPage.jsx
│   │   │   ├── CoursesPage.jsx                     # Management page for all courses
│   │   │   ├── DashboardHero.jsx                   # Welcome band, list rows, next class card and helpers shared by the dashboards
│   │   │   ├── ExtraHoursFinancialsPage.jsx        # Administrator extra hours financial records
│   │   │   ├── FoodOutletsPage.jsx
│   │   │   ├── ImportCoursesPage.jsx               # Interface for CSV course import
│   │   │   ├── ImportCoursesPage.module.css        # Scoped styles for ImportCoursesPage
│   │   │   ├── OfferingDetailsPage.jsx             # Detailed view of a course offering
│   │   │   ├── OfferingsPage.jsx                   # Management page for term offerings
│   │   │   ├── offeringsTheme.css                  # Theme layer for the offerings pages (list, details, form, dialogs)
│   │   │   ├── ProfilePage.jsx                     # Admin profile settings
│   │   │   ├── StudentDetailsPage.css              # Styles for StudentDetailsPage.jsx
│   │   │   ├── StudentDetailsPage.jsx              # Detailed student view for admins
│   │   │   ├── StudentScheduleHistoryPage.css      # Styles for StudentScheduleHistoryPage.jsx
│   │   │   ├── StudentScheduleHistoryPage.jsx      # Scheduling history of one student (Req 123)
│   │   │   ├── StudentsPage.jsx                    # Management page for all students
│   │   │   ├── TermsPage.jsx                       # Academic term management
│   │   │   └── UsersPage.jsx                       # User account and role management
│   │   ├── advisor/                                # Advisor pages
│   │   │   ├── AdvisorDashboard.jsx                # Advisor main activity overview
│   │   │   ├── advisorRequests.css                 # Styles of the new exit exam and extra hours request forms
│   │   │   ├── AdvisorSummerSchedulesPage.jsx
│   │   │   ├── ExitExamRequestDetailsPage.jsx      # One advisor exit exam request (read-only)
│   │   │   ├── ExitExamRequestPage.jsx             # New exit exam request form
│   │   │   ├── ExitExamRequestsPage.jsx            # Advisor exit exam requests list and creation workspace
│   │   │   ├── ExtraHoursRequestPage.jsx           # New extra hours request form
│   │   │   ├── ExtraHoursRequestsPage.jsx          # Advisor extra hours requests list and creation workspace
│   │   │   ├── FoodOrdersPage.css                  # Styles for FoodOrdersPage.jsx
│   │   │   ├── FoodOrdersPage.jsx
│   │   │   ├── GraduationPlanPage.jsx              # One graduation plan: account card with the Roadmap (builder) and Plan details tabs; new, edit or read-only
│   │   │   ├── GraduationPlansPage.css             # Styles for the advisor graduation plans list and plan page
│   │   │   ├── GraduationPlansPage.jsx             # Graduation plans list with the tabs Eligible students and Submitted plans
│   │   │   ├── OrderDetailsPage.css                # Styles for OrderDetailsPage.jsx
│   │   │   ├── OrderDetailsPage.jsx
│   │   │   ├── OrdersPage.css                      # Styles for OrdersPage.jsx
│   │   │   ├── OrdersPage.jsx
│   │   │   ├── OutletMenuPage.jsx
│   │   │   ├── ProfilePage.jsx                     # Advisor profile settings
│   │   │   ├── RequestsPage.css                    # Styles for RequestsPage.jsx
│   │   │   ├── RequestsPage.jsx                    # Advisor's request queue
│   │   │   ├── ScheduleBuilderPage.jsx             # Full-page schedule builder tool
│   │   │   ├── SlotChangeRequestDetailsPage.jsx    # Details of one slot-change request (advisor)
│   │   │   ├── SlotChangeRequestsPage.jsx          # Slot-change requests of the advisor's own advisees
│   │   │   ├── StudentAcademicRecordsPage.css      # Styles for StudentAcademicRecordsPage.jsx
│   │   │   ├── StudentAcademicRecordsPage.jsx      # Academic records of one student (also used by coordinator and student)
│   │   │   ├── StudentDetailsPage.jsx              # Read-only details of any advising student: account card with tabs, then the weekly schedule
│   │   │   └── StudentsPage.jsx                    # Advisees: every advising student with advisor, status, blocking step and last update; filters run in the browser
│   │   ├── auth/                                   # Login and password pages
│   │   │   ├── AuthPage.module.css                 # Scoped styles for AuthPage
│   │   │   ├── ForgotPasswordPage.jsx              # Password reset request page
│   │   │   ├── LoginPage.jsx                       # User login page
│   │   │   ├── LoginPage.module.css                # Page styling
│   │   │   ├── ResetPasswordPage.jsx               # New password entry page
│   │   │   └── SetupPasswordPage.jsx               # Initial password setup page
│   │   ├── coordinator/                            # Coordinator pages
│   │   │   ├── ActivityHistoryPage.jsx             # Global system activity logs
│   │   │   ├── AdvisorAssignmentPage.jsx           # Assign or reassign a student's advisor and see the advisor history
│   │   │   ├── AdvisorDetailsPage.jsx              # One advisor: account card and the advisor's students
│   │   │   ├── AdvisorFeedbackHistoryPage.jsx      # One advisor: Needs attention flags, reports, meetings and improvement results, newest first (Req 165)
│   │   │   ├── AdvisorMeetingDetailsPage.jsx     # One meeting from an advisor history (Req 160)
│   │   │   ├── AdvisorReportsPage.jsx              # Advisor Reports: problem reports students sent, opens Report Details (Req 160)
│   │   │   ├── AdvisorReportDetailsPage.jsx        # Report Details: one problem report, mark reviewed, schedule a meeting (Req 160)
│   │   │   ├── AdvisorRatingsDashboardPage.jsx     # Ratings page: ratings, workload, comments and trend views, Needs attention (Reqs 157-159)
│   │   │   ├── AdvisorsPage.jsx                    # Advisors directory (same design as the administrator Users page; add or remove an advisor)
│   │   │   ├── CoordinatorDashboard.jsx            # Coordinator main overview
│   │   │   ├── CoordinatorExtraHoursPage.jsx       # Coordinator view of extra hours requests (Reqs 84-87)
│   │   │   ├── CoordinatorMeetingsPage.jsx         # Coordinator meetings: upcoming and past, record the outcome (Reqs 160-161, 165)
│   │   │   ├── coordinatorPages.css                # Styles: coordinatorPages
│   │   │   ├── coordinatorStudentDetails.css       # Styles: coordinatorStudentDetails
│   │   │   ├── ExitExamRequestDetailsPage.jsx      # One exit exam request with the coordinator's decision (Req 109)
│   │   │   ├── ExitExamRequestsPage.jsx            # Coordinator exit exam request review (Req 109)
│   │   │   ├── ExtraHoursFinancialsPage.jsx        # Coordinator extra hours financial records
│   │   │   ├── FinancialRecordsPage.css            # Styles for FinancialRecordsPage.jsx
│   │   │   ├── FinancialRecordsPage.jsx            # Wallet and payment records
│   │   │   ├── graduationPlanDetails.css           # Styles for the roadmap tab of GraduationPlanDetailsPage.jsx
│   │   │   ├── GraduationPlanDetailsPage.jsx       # One submitted graduation plan: details, roadmap, history and the decision (Req 113)
│   │   │   ├── GraduationPlansPage.jsx             # Submitted graduation plans list with search and filters (Reqs 110-112)
│   │   │   ├── MandatoryRemovalRequestDetailsPage.jsx  # Details of one mandatory course removal request
│   │   │   ├── MandatoryRemovalRequestsPage.css    # Styles for the removal request list and details pages
│   │   │   ├── MandatoryRemovalRequestsPage.jsx    # Mandatory course removal requests list
│   │   │   ├── pendingWorkDashboard.css            # Styles for pendingWorkDashboard.jsx
│   │   │   ├── PendingWorkDashboard.jsx            # Pending requests across all types, groupable by student type, request type or advisor
│   │   │   ├── ProfilePage.jsx                     # Coordinator profile settings
│   │   │   ├── SchedulerBuilder.jsx                # Coordinator's schedule tool
│   │   │   ├── SlotChangeRequestDetailsPage.jsx    # Details of one slot-change request (coordinator)
│   │   │   ├── SlotChangeRequestsPage.jsx          # Slot-change requests across all advisors
│   │   │   ├── StudentDetailsPage.jsx              # Detailed student view for coordinators
│   │   │   ├── StudentsPage.jsx                    # Global student record management
│   │   │   ├── summerFinalize.css                  # Styles: summerFinalize
│   │   │   └── SummerFinalizePage.jsx              # Summer votes, enrolment and finalization of the offerings (Req. 132, 135)
│   │   ├── shared/
│   │   │   └── MyCoordinatorMeetingsPage.jsx       # Advisor or student: Coordinator meetings, accept one (Req 161)
│   │   └── student/                                # Student pages
│   │       ├── wallet/                             # Student awaiting payments, transactions and receipts pages
│   │       │   ├── DeferredDetailsPage.jsx         # Deferred Payment Details, opened from a Deferred row
│   │       │   ├── FeeCoursesTable.jsx             # Courses table in the Courses tab of FeeDetailsCard
│   │       │   ├── FeeDetailsCard.jsx              # Tabbed card shared by Receipt, Refund and Deferred Payment Details
│   │       │   ├── PayOrDeferPage.jsx              # Pay or Defer one approved extra-hours fee
│   │       │   ├── ReceiptDetailsPage.jsx          # Receipt Details and Refund Details, opened from Transactions rows
│   │       │   ├── TransactionsPage.jsx            # Payments: Awaiting payment, Transactions and Deferred tabs
│   │       │   ├── wallet.css                      # Styles for these pages and scoped theme overrides of Payment / PaymentReceipt
│   │       │   └── walletData.js                   # useWalletData hook and wallet / receipt helpers
│   │       ├── AdvisingStudentDashboard.jsx        # Dashboard of an advising student
│   │       ├── AdvisingStudentsList.css            # Styles for the advising students list
│   │       ├── AdvisorFeedbackPage.jsx             # Advising student rates the advisor or reports a problem report (Reqs 153-154)
│   │       ├── CalendarSyncPage.css                # Styles for CalendarSyncPage.jsx
│   │       ├── CalendarSyncPage.jsx                # Google Calendar connection and schedule sync (Req. 116)
│   │       ├── CoursesPage.jsx                     # Student's registered courses
│   │       ├── GraduationPage.css                  # Styles for GraduationPage.jsx
│   │       ├── GraduationPage.jsx                  # The student's graduation plan: details, roadmap and exit exam requests (tabs)
│   │       ├── NormalStudentDashboard.jsx          # Dashboard of a normal (group schedule) student
│   │       ├── PreferencesPage.css                 # Styles for PreferencesPage.jsx
│   │       ├── PreferencesPage.jsx                 # Scheduling preferences settings
│   │       ├── PreferencesPage.module.css          # Page styling
│   │       ├── ProfilePage.jsx                     # Personal profile settings
│   │       ├── StudentDashboard.jsx                # Picks the advising or normal student dashboard from the profile
│   │       ├── studentExtraHours.css               # Styles: studentExtraHours
│   │       ├── StudentFinancialHub.jsx             # Wallet and extra hours hub (wallet or extra-hours mode)
│   │       ├── StudentRegisteredCourses.css        # Styles for StudentRegisteredCourses.jsx
│   │       ├── StudentRegisteredCourses.jsx        # Registered courses list
│   │       ├── StudentRegisteredCourseSlots.css    # Styles for StudentRegisteredCourseSlots.jsx
│   │       ├── StudentRegisteredCourseSlots.jsx    # Slots of one registered course
│   │       ├── StudentRequestSwap.jsx              # Create a schedule swap request
│   │       ├── StudentScheduleHistoryPage.jsx      # Slot-change requests of the signed-in student (Req 41)
│   │       ├── StudentSlotChangeDetailsPage.jsx    # One of the own slot-change requests, with withdraw while pending (Reqs 41, 42)
│   │       ├── studentSummer.css                   # Styles: studentSummer
│   │       ├── StudentSummerRegistration.jsx       # Summer registration, waiting lists and add summer course requests (Req. 137, 138, 142-144)
│   │       ├── StudentSummerVoting.jsx             # Summer course voting (Req. 136)
│   │       ├── StudentSwapRequestSchedule.jsx      # Schedule offered by an eligible swap request, with the swap action (Reqs 36, 37)
│   │       ├── studentSwaps.css                    # Styles for studentSwaps.jsx
│   │       ├── StudentSwaps.jsx                    # Schedule swap requests (my requests and eligible requests)
│   │       ├── TranscriptPage.css                  # Styles for TranscriptPage.jsx
│   │       └── TranscriptPage.jsx                  # Academic transcript view
│   ├── routes/                                     # Navigation and access control
│   │   ├── AppRoutes.jsx                           # Main route mapping
│   │   ├── CalendarCallback.jsx                    # Forwards Google's return address to the role's Calendar Sync page
│   │   ├── ProtectedRoute.jsx                      # Guard for authenticated users
│   │   └── RoleRoute.jsx                           # Guard for specific user roles
│   ├── services/                                   # API communication layer
│   │   ├── activitylogService.js                   # API calls for the activity log
│   │   ├── adminService.js                         # API calls for admin functions
│   │   ├── advisorFeedbackService.js               # API calls and labels for advisor ratings, reports and meetings (Reqs 158-165)
│   │   ├── advisorService.js                       # API calls for advisor functions
│   │   ├── api.js                                  # Axios base configuration
│   │   ├── authService.js                          # API calls for login/logout/reset
│   │   ├── authStorage.js                          # Token and session storage management
│   │   ├── calendarService.js                      # API calls for calendar sync
│   │   ├── coordinatorService.js                   # API calls for coordinator functions
│   │   ├── courseService.js                        # API calls for course data
│   │   ├── examScheduleService.js                  # Exam schedule API calls (Req. 166-183)
│   │   ├── extraHoursService.js                    # API calls for extra hours
│   │   ├── foodOrderService.js
│   │   ├── foodOutletService.js
│   │   ├── graduationService.js                    # API calls for graduation tracking
│   │   ├── mandatoryCourseService.js               # API calls for mandatory course removals
│   │   ├── meetingService.js                       # API calls for office hours and meetings
│   │   ├── notificationService.js                  # API calls for notifications
│   │   ├── offeringService.js                      # API calls for term offerings
│   │   ├── profileService.js                       # API calls for user profiles
│   │   ├── realtime.js                             # Socket.IO client for live notifications (Req. 117)
│   │   ├── scheduleService.js                      # API calls for schedule management
│   │   ├── studentService.js                       # API calls for student records
│   │   ├── summerService.js                        # Summer term API calls (Req. 129-144)
│   │   ├── templateService.js                      # API calls for schedule templates
│   │   ├── termService.js                          # API calls for academic terms
│   │   └── userService.js                          # API calls for user accounts
│   ├── styles/                                     # Centralized styles: design tokens, shared component styles, layout and optional themes
│   │   ├── components/                             # Shared component styles (buttons, tables, filter bar, filter drawer, dialogs)
│   │   │   ├── account-menu.css                    # Top-right avatar button and account dropdown
│   │   │   ├── advisor-feedback.css                # Styles: advisor-feedback
│   │   │   ├── button.css                          # Buttons (.btn variants and sizes), chips and icon buttons
│   │   │   ├── confirm-dialog.css                  # Confirmation dialog (used for logout)
│   │   │   ├── date-picker.css                     # The date picker: trigger, calendar, selected and today days
│   │   │   ├── dropdown.css                        # The one dropdown: trigger, menu, search box, option count                        # Styles: dropdown
│   │   │   ├── filter-bar.css                      # Filter bar, its fields and the active-filter chips
│   │   │   ├── filter-drawer.css                   # Filter drawer panel and its trigger button
│   │   │   ├── message.css                         # Styles: message
│   │   │   ├── search-field.css                    # Search input used by SearchBar
│   │   │   ├── select-filter.css                   # Labelled dropdown used by Filter
│   │   │   ├── status-text.css                     # Styles: status-text
│   │   │   ├── switch.css                          # Two-state switch (published / draft, active / inactive)
│   │   │   ├── table.css                           # Data table look and the card variant
│   │   │   └── time-picker.css                     # Styles: time-picker
│   │   ├── layout/                                 # Shared layout styles (app shell)
│   │   │   └── app-shell.css                       # App shell: sidebar, navigation, top bar and page content area
│   │   ├── legacy-aliases.css                      # Maps the old --admin-* variables onto the tokens (delete once no stylesheet uses them)
│   │   ├── main.css                                # Global style entry: imports tokens and the shared component styles
│   │   └── tokens.css                              # Design tokens: colours, type scale, radius, shadow and spacing
│   ├── utils/                                      # Utility helper functions
│   │   ├── courseOrder.js                          # Sorts course codes in catalogue order
│   │   ├── dateUtils.js                            # Formatting and manipulating dates
│   │   ├── examFormat.js
│   │   ├── extraHoursFinancialCsv.js               # Builds the CSV export of extra hours financial records
│   │   ├── extraHoursFormat.js                     # Shared formatting helpers for the extra hours flow
│   │   ├── formatUtils.js                          # String and currency formatting
│   │   ├── graduationFormat.js                     # Labels and formatting helpers for graduation plans
│   │   ├── meetingFormat.js                        # Dates, labels and calendar-file saving for meetings
│   │   ├── schedulePdf.js                          # Builds the weekly schedule PDF with jsPDF and saves it at once (university logo and card title as header, then the weekly grid, in the look of the website's schedule: the type and room capitalised, muted type and room, uppercase day and time headings, a centred Free cell)
│   │   ├── sounds.js                               # Web Audio sounds for notifications and messages
│   │   └── summerFormat.js                         # Wording of Summer dates, money, voting state and slot times
│   ├── App.jsx                                     # Root component providing context and routes
│   ├── index.css                                   # Base resets, body styles and the shared error-banner rule
│   └── main.jsx                                    # Application mounting point; loads the global style entry first
├── index.html                                      # HTML entry point
├── package-lock.json                               # Client dependency lock file
├── package.json                                    # Client dependencies and scripts
└── vite.config.js                                  # Vite build and dev-server configuration (proxies /api to the server)
```

## How the source is organized

- **`src/styles/`** holds everything shared: design tokens (`tokens.css`), shared component styles (`components/`), the app-shell layout (`layout/`) and optional themes. `main.css` is imported first in `main.jsx`, so shared styles come first in the cascade and page CSS only adds layout.
- **`src/components/layout/`** is the single layout for all roles. `AdminLayout`, `AdvisorLayout`, `CoordinatorLayout` and `StudentLayout` are seven-line wrappers that pass a role configuration from `layout/roles/` to `AppShell`. Routes import the wrappers.
- **`src/pages/<role>/`** contains the route-level pages. A page that had inline styles now has a `<Page>.css` next to it; the shared look comes from `src/styles/`.
- Several file names exist in more than one role folder (for example `StudentsPage.jsx`, `ProfilePage.jsx`, `RequestsPage.jsx`). Their generated CSS classes carry the folder name (`student-requests-page__…`, `advisor-requests-page__…`) so they never collide.
