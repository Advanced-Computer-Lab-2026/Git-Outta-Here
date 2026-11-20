# Client File Structure & Overview

Frontend architecture of the University Advising System (React 18 + Vite). Every directory and file under `university-advising-system/client/` is listed below with its purpose. The tree is generated from the filesystem. See [Styling conventions](../frontend/styling.md) for how the stylesheets are organized.

```text
university-advising-system/client/
├── public/                                         # Static assets available to the browser
│   └── favicon.ico                                 # Application icon
├── src/                                            # Frontend source code
│   ├── assets/                                     # Static media files
│   │   ├── icons/                                  # UI icons and vector graphics
│   │   │   ├── Advisor Arrow.png                   # Image asset
│   │   │   ├── Advisor.png                         # Image asset
│   │   │   ├── Arrow.png                           # Image asset
│   │   │   ├── Dashboard.png                       # Image asset
│   │   │   ├── Filter.png                          # Image asset
│   │   │   ├── Mail.png                            # Image asset
│   │   │   ├── Notification Bell.png               # Image asset
│   │   │   ├── Profile.png                         # Image asset
│   │   │   ├── Schedule.png                        # Image asset
│   │   │   ├── Search.png                          # Image asset
│   │   │   └── Student.png                         # Image asset
│   │   └── images/                                 # Application images and logos
│   │       ├── guc.png                             # Image asset
│   │       └── gucBG.png                           # Image asset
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
│   │   │   ├── CourseManagement.css                # Styles for CourseManagement.jsx
│   │   │   ├── CourseManagement.jsx                # Interface for editing courses
│   │   │   ├── CourseOfferingManagement.css        # Styles for CourseOfferingManagement.jsx
│   │   │   ├── CourseOfferingManagement.jsx        # Interface for managing term offerings
│   │   │   ├── CourseSlotSchedule.css              # Styles for CourseSlotSchedule.jsx
│   │   │   ├── CourseSlotSchedule.jsx              # Weekly grid of a course offering's slots (maps start times to the five timetable slots)
│   │   │   ├── ImportCourses.css                   # Styles for ImportCourses.jsx
│   │   │   ├── ImportCourses.jsx                   # CSV upload interface for courses
│   │   │   ├── OfferingFormModal.css               # Styles for OfferingFormModal.jsx
│   │   │   ├── OfferingFormModal.jsx               # Modal for course offering details
│   │   │   ├── SlotFormModal.jsx                   # Modal for time slot details
│   │   │   ├── termForm.css                        # Styles for termForm.jsx
│   │   │   ├── TermForm.jsx                        # Create / edit form for an academic term, with suggested dates
│   │   │   ├── TermManagement.css                  # Styles for TermManagement.jsx
│   │   │   ├── TermManagement.jsx                  # Academic term creation and editing
│   │   │   ├── termUtils.js                        # Helpers for academic terms: season and year parsing, default dates
│   │   │   ├── UserManagement.css                  # Styles for UserManagement.jsx
│   │   │   └── UserManagement.jsx                  # User account and role management
│   │   ├── advising/                               # Advising schedule builder (shared by advisor and coordinator)
│   │   │   ├── AdvisingScheduleBuilder.css         # Styles for AdvisingScheduleBuilder.jsx
│   │   │   └── AdvisingScheduleBuilder.jsx         # Advising schedule builder used by advisors and coordinators (Reqs 70-82, 123)
│   │   ├── advisor/                                # Advisor-specific UI
│   │   │   ├── AdviseeDetails.css                  # Styles for AdviseeDetails.jsx
│   │   │   ├── AdviseeDetails.jsx                  # Detailed view of a specific student
│   │   │   ├── AdviseeList.css                     # Styles for AdviseeList.jsx
│   │   │   ├── AdviseeList.jsx                     # List of students assigned to advisor
│   │   │   ├── AdvisorLayout.jsx                   # Advisor layout (wraps AppShell with the advisor config)
│   │   │   ├── AdvisorStudentsCard.css             # Styles for AdvisorStudentsCard.jsx
│   │   │   ├── AdvisorStudentsCard.jsx             # "My students" card on the advisor profile (up to five advisees)
│   │   │   ├── CourseSelector.css                  # Styles for CourseSelector.jsx
│   │   │   ├── CourseSelector.jsx                  # Component for choosing courses for students
│   │   │   ├── GraduationPlan.css                  # Styles for GraduationPlan.jsx
│   │   │   ├── GraduationPlan.jsx                  # Advisor's view of student graduation path
│   │   │   ├── RequestList.css                     # Styles for RequestList.jsx
│   │   │   ├── RequestList.jsx                     # Queue of pending student requests
│   │   │   ├── ScheduleBuilder.css                 # Styles for ScheduleBuilder.jsx
│   │   │   ├── ScheduleBuilder.jsx                 # Interactive schedule creation tool
│   │   │   ├── ScheduleValidation.css              # Styles for ScheduleValidation.jsx
│   │   │   ├── ScheduleValidation.jsx              # Conflict detection and verification UI
│   │   │   ├── SlotSelector.css                    # Styles for SlotSelector.jsx
│   │   │   └── SlotSelector.jsx                    # Time slot selection tool
│   │   ├── auth/                                   # Authentication forms
│   │   │   ├── ForgotPasswordForm.jsx              # Request password reset interface
│   │   │   ├── LoginForm.jsx                       # User login interface
│   │   │   └── ResetPasswordForm.jsx               # New password entry interface
│   │   ├── common/                                 # Shared components used by several roles
│   │   │   ├── Button/                             # Standardized button component
│   │   │   │   └── Button.jsx                      # Standardized button component
│   │   │   ├── ErrorMessage/                       # Global error display
│   │   │   │   └── ErrorMessage.jsx                # Global error display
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
│   │   │   ├── Loading/                            # Spinner/Loading state indicator
│   │   │   │   ├── Loading.css                     # Styles for Loading.jsx
│   │   │   │   └── Loading.jsx                     # Spinner/Loading state indicator
│   │   │   ├── MandatoryRemoval/                   # Mandatory course removal request views
│   │   │   │   ├── MandatoryRemovalRequestDetails.css  # Styles for MandatoryRemovalRequestDetails.jsx
│   │   │   │   ├── MandatoryRemovalRequestDetails.jsx  # Details of one mandatory course removal request
│   │   │   │   └── MandatoryRemovalStatus.jsx      # Status badge for mandatory removal requests
│   │   │   ├── Modal/                              # Pop-up dialog container
│   │   │   │   ├── Modal.css                       # Styles for Modal.jsx
│   │   │   │   └── Modal.jsx                       # Pop-up dialog container
│   │   │   ├── Navbar/                             # Top navigation bar
│   │   │   │   ├── Navbar.css                      # Styles for Navbar.jsx
│   │   │   │   └── Navbar.jsx                      # Top navigation bar
│   │   │   ├── NotificationBell/                   # Notification alert icon
│   │   │   │   ├── NotificationBell.css            # Styles for NotificationBell.jsx
│   │   │   │   └── NotificationBell.jsx            # Notification alert icon
│   │   │   ├── NotificationsView/                  # Shared notification list; role-aware deep links (Reqs 117/119/121)
│   │   │   │   ├── notificationsView.css           # Styles for notificationsView.jsx
│   │   │   │   └── NotificationsView.jsx           # Shared notification list; role-aware deep links (Reqs 117/119/121)
│   │   │   ├── ProfileView/                        # User profile display and settings
│   │   │   │   ├── AccountProfileView.css          # Styles for AccountProfileView.jsx
│   │   │   │   ├── AccountProfileView.jsx          # Account profile card shared by all roles; exports the active-term hook
│   │   │   │   ├── ProfileSchedule.css             # Styles for ProfileSchedule.jsx
│   │   │   │   ├── ProfileSchedule.jsx             # Read-only weekly calendar of a student's finalized schedule
│   │   │   │   ├── ProfileView.css                 # Styles for ProfileView.jsx
│   │   │   │   ├── ProfileView.jsx                 # User profile display and settings
│   │   │   │   ├── RecentActivityCard.css          # Styles for RecentActivityCard.jsx
│   │   │   │   └── RecentActivityCard.jsx          # "Recent Activity" card on coordinator and administrator profiles
│   │   │   ├── ScheduleActivityHistory/            # Activity history list for schedule processing and reopening
│   │   │   │   ├── ScheduleActivityDetails.jsx     # Details of one schedule activity entry
│   │   │   │   ├── scheduleActivityHistory.css     # Styles for scheduleActivityHistory.jsx
│   │   │   │   └── ScheduleActivityHistory.jsx     # Activity history list for schedule processing and reopening
│   │   │   ├── ScheduleHistory/                    # Processing and reopening history for one student (Req 123)
│   │   │   │   ├── ScheduleHistory.css             # Styles for ScheduleHistory.jsx
│   │   │   │   └── ScheduleHistory.jsx             # Processing and reopening history for one student (Req 123)
│   │   │   ├── SearchBar/                          # Global search input
│   │   │   │   └── SearchBar.jsx                   # Global search input
│   │   │   ├── Sidebar/                            # Side navigation menu
│   │   │   │   ├── Sidebar.css                     # Styles for Sidebar.jsx
│   │   │   │   └── Sidebar.jsx                     # Side navigation menu
│   │   │   ├── SlotChangeRequests/                 # Slot-change request list, details and status
│   │   │   │   ├── slotChangeRequestDetails.css    # Styles for slotChangeRequestDetails.jsx
│   │   │   │   ├── SlotChangeRequestDetails.jsx    # One slot-change request with timetable comparison and approve / reject
│   │   │   │   ├── slotChangeRequests.css          # Styles: slotChangeRequests
│   │   │   │   ├── SlotChangeRequestsPage.jsx      # Slot-change request list shared by advisor and coordinator
│   │   │   │   ├── slotChangeStatus.css            # Styles for slotChangeStatus.jsx
│   │   │   │   ├── SlotChangeStatus.jsx            # Status badge for slot-change requests
│   │   │   │   ├── SlotRequestDetailsModal.css     # Styles for SlotRequestDetailsModal.jsx
│   │   │   │   └── SlotRequestDetailsModal.jsx     # Modal with the details of a student's slot-change request
│   │   │   ├── StatusBadge/                        # Color-coded status indicators
│   │   │   │   ├── StatusBadge.css                 # Styles for StatusBadge.jsx
│   │   │   │   └── StatusBadge.jsx                 # Color-coded status indicators
│   │   │   ├── StudentDetails/                     # Student details view
│   │   │   │   ├── StudentDetailsView.css          # Styles for StudentDetailsView.jsx
│   │   │   │   └── StudentDetailsView.jsx          # Student details view shared by administrator and coordinator
│   │   │   ├── StudentManagement/                  # High-level student record management
│   │   │   │   ├── StudentManagement.css           # Component styling
│   │   │   │   └── StudentManagement.jsx           # High-level student record management
│   │   │   ├── Table/                              # Standardized data table component
│   │   │   │   └── Table.jsx                       # Standardized data table component
│   │   │   └── Toast/                              # Toast notification display
│   │   │       ├── Toast.css                       # Styles: Toast
│   │   │       └── ToastContainer.jsx              # Renders the current toast notification
│   │   ├── coordinator/                            # Coordinator-specific UI
│   │   │   ├── AdvisorManagement.css               # Styles for AdvisorManagement.jsx
│   │   │   ├── AdvisorManagement.jsx               # Managing advisor assignments
│   │   │   ├── CoordinatorLayout.jsx               # Coordinator layout (wraps AppShell with the coordinator config)
│   │   │   ├── Dashboard.css                       # Styles for Dashboard.jsx
│   │   │   ├── Dashboard.jsx                       # Coordinator activity overview
│   │   │   ├── ExtraHoursManagement.css            # Styles for ExtraHoursManagement.jsx
│   │   │   ├── ExtraHoursManagement.jsx            # Approval flow for extra hours
│   │   │   ├── GraduationPlanManagement.css        # Styles for GraduationPlanManagement.jsx
│   │   │   ├── GraduationPlanManagement.jsx        # Reviewing student graduation paths
│   │   │   ├── RequestManagement.css               # Styles for RequestManagement.jsx
│   │   │   ├── RequestManagement.jsx               # Global request handling
│   │   │   ├── StudentManagement.css               # Styles for StudentManagement.jsx
│   │   │   └── StudentManagement.jsx               # High-level student records
│   │   ├── extraHours/                             # Extra hours, payment and wallet UI
│   │   │   ├── ExtraHoursDecisionHistory.css       # Styles for ExtraHoursDecisionHistory.jsx
│   │   │   ├── ExtraHoursDecisionHistory.jsx       # Status and decision history of an extra hours request (Req 95)
│   │   │   ├── ExtraHoursDetails.jsx               # Detailed extra hours request view
│   │   │   ├── ExtraHoursRequest.css               # Styles for ExtraHoursRequest.jsx
│   │   │   ├── ExtraHoursRequest.jsx               # Form to request extra hours
│   │   │   ├── extraHoursShared.css                # Styles shared by the payment and receipt cards
│   │   │   ├── Payment.css                         # Styles for Payment.jsx
│   │   │   ├── Payment.jsx                         # Payment processing interface
│   │   │   ├── PaymentReceipt.css                  # Styles for PaymentReceipt.jsx
│   │   │   ├── PaymentReceipt.jsx                  # Transaction confirmation view
│   │   │   ├── Wallet.css                          # Styles for Wallet.jsx
│   │   │   └── Wallet.jsx                          # Digital wallet balance view
│   │   ├── graduation/                             # Graduation tracking UI
│   │   │   ├── ExitExamRequest.css                 # Styles for ExitExamRequest.jsx
│   │   │   ├── ExitExamRequest.jsx                 # Interface for exit exam application
│   │   │   ├── GraduationPlan.css                  # Styles for GraduationPlan.jsx
│   │   │   ├── GraduationPlan.jsx                  # Student's graduation progress view
│   │   │   ├── graduationPlans.css                 # Styles: graduationPlans
│   │   │   ├── GraduationProgress.css              # Styles for GraduationProgress.jsx
│   │   │   ├── GraduationProgress.jsx              # Progress bars and milestone tracking
│   │   │   ├── PlanDetailsDrawer.css               # Styles for PlanDetailsDrawer.jsx
│   │   │   ├── PlanDetailsDrawer.jsx               # Read-only drawer with one graduation plan and the coordinator's decision
│   │   │   └── SubmittedPlansView.jsx              # Submitted graduation plans list (Reqs 110-112)
│   │   ├── layout/                                 # App shell shared by all four roles (sidebar, top bar, account menu, logout dialog)
│   │   │   ├── roles/                              # Per-role configuration for the app shell (navigation, titles, back behaviour)
│   │   │   │   ├── admin.js                        # Administrator navigation, titles and back behaviour
│   │   │   │   ├── advisor.js                      # Advisor navigation, titles and back behaviour
│   │   │   │   ├── coordinator.js                  # Coordinator navigation, titles and back behaviour
│   │   │   │   └── student.js                      # Student navigation (advising or regular), titles and back behaviour
│   │   │   ├── AccountMenu.jsx                     # Avatar button with Account Details and Log out
│   │   │   ├── AppShell.jsx                        # Layout shared by every role; takes a role config
│   │   │   ├── AppSidebar.jsx                      # Sidebar with collapsible navigation groups and the identity link
│   │   │   ├── layoutUtils.js                      # Helper that builds the initials shown in avatars
│   │   │   └── LogoutDialog.jsx                    # Logout confirmation dialog
│   │   ├── schedule/                               # Scheduling and modification UI
│   │   │   ├── adminSchedule.css                   # Styles: adminSchedule
│   │   │   ├── ScheduleSwap.css                    # Styles for ScheduleSwap.jsx
│   │   │   ├── ScheduleSwap.jsx                    # Interface for requesting slot swaps
│   │   │   ├── scheduleTemplate.css                # Styles for scheduleTemplate.jsx
│   │   │   ├── ScheduleTemplate.jsx                # View and select schedule patterns
│   │   │   ├── SlotChangeRequest.css               # Styles for SlotChangeRequest.jsx
│   │   │   ├── SlotChangeRequest.jsx               # Form to request time slot change
│   │   │   ├── TemplateGrid.jsx                    # Weekly grid used to build and show schedule templates
│   │   │   ├── TemplateStudents.jsx                # Assign Students page for a schedule template
│   │   │   ├── WeeklySchedule.css                  # Styles for WeeklySchedule.jsx
│   │   │   └── WeeklySchedule.jsx                  # Calendar view of the weekly plan
│   │   └── student/                                # Student-specific UI
│   │       ├── CourseList.css                      # Styles for CourseList.jsx
│   │       ├── CourseList.jsx                      # List of registered/available courses
│   │       ├── NotificationList.css                # Styles for NotificationList.jsx
│   │       ├── NotificationList.jsx                # Personal notification center
│   │       ├── ScheduleView.css                    # Styles for ScheduleView.jsx
│   │       ├── ScheduleView.jsx                    # Personal weekly schedule view
│   │       ├── StudentDetails.css                  # Styles for StudentDetails.jsx
│   │       ├── StudentDetails.jsx                  # Personal academic info view
│   │       ├── StudentLayout.jsx                   # Student layout (wraps AppShell with the student config)
│   │       ├── StudentList.css                     # Styles for StudentList.jsx
│   │       ├── StudentList.jsx                     # (Internal) List of student records
│   │       ├── StudentProfile.css                  # Styles for StudentProfile.jsx
│   │       ├── StudentProfile.jsx                  # Profile editing interface
│   │       ├── SwapScheduleCarousel.jsx            # One-at-a-time schedule carousel used on the swap pages
│   │       ├── TranscriptView.css                  # Styles for TranscriptView.jsx
│   │       └── TranscriptView.jsx                  # Academic transcript display
│   ├── context/                                    # State management (React Context)
│   │   ├── AuthContext.jsx                         # Global user authentication state
│   │   ├── NotificationContext.jsx                 # Global notification state; subscribes to Socket.IO (Reqs 117/119)
│   │   └── ToastContext.jsx                        # Global toast notification state
│   ├── hooks/                                      # Custom React hooks
│   │   ├── useAuth.js                              # Hook for accessing auth state/methods
│   │   └── useNotifications.js                     # Hook for managing notifications
│   ├── pages/                                      # Route-level page components, each with its own stylesheet
│   │   ├── administrator/                          # Administrator pages
│   │   │   ├── activityLog.jsx                     # Administrator activity history page
│   │   │   ├── adminCourses.css                    # Styles: adminCourses
│   │   │   ├── adminDashboard.css                  # Styles for adminDashboard.jsx
│   │   │   ├── AdminDashboard.jsx                  # Admin main activity overview
│   │   │   ├── adminOfferings.css                  # Styles: adminOfferings
│   │   │   ├── adminStudentDetails.css             # Styles: adminStudentDetails
│   │   │   ├── adminStudents.css                   # Styles: adminStudents
│   │   │   ├── adminTerms.css                      # Styles: adminTerms
│   │   │   ├── adminUsers.css                      # Styles: adminUsers
│   │   │   ├── CoursesPage.css                     # Styles for CoursesPage.jsx
│   │   │   ├── CoursesPage.jsx                     # Management page for all courses
│   │   │   ├── ExtraHoursFinancialsPage.jsx        # Administrator extra hours financial records
│   │   │   ├── ImportCoursesPage.jsx               # Interface for CSV course import
│   │   │   ├── ImportCoursesPage.module.css        # Scoped styles for ImportCoursesPage
│   │   │   ├── OfferingDetailsPage.css             # Styles for OfferingDetailsPage.jsx
│   │   │   ├── OfferingDetailsPage.jsx             # Detailed view of a course offering
│   │   │   ├── OfferingsPage.css                   # Styles for OfferingsPage.jsx
│   │   │   ├── OfferingsPage.jsx                   # Management page for term offerings
│   │   │   ├── ProfilePage.jsx                     # Admin profile settings
│   │   │   ├── StudentDetailsPage.css              # Styles for StudentDetailsPage.jsx
│   │   │   ├── StudentDetailsPage.jsx              # Detailed student view for admins
│   │   │   ├── StudentScheduleHistoryPage.css      # Styles for StudentScheduleHistoryPage.jsx
│   │   │   ├── StudentScheduleHistoryPage.jsx      # Scheduling history of one student (Req 123)
│   │   │   ├── StudentsPage.jsx                    # Management page for all students
│   │   │   ├── TermsPage.jsx                       # Academic term management
│   │   │   └── UsersPage.jsx                       # User account and role management
│   │   ├── advisor/                                # Advisor pages
│   │   │   ├── AdvisorDashboard.css                # Styles for AdvisorDashboard.jsx
│   │   │   ├── AdvisorDashboard.jsx                # Advisor main activity overview
│   │   │   ├── ExitExamRequestsPage.css            # Styles for ExitExamRequestsPage.jsx
│   │   │   ├── ExitExamRequestsPage.jsx            # Advisor exit exam requests list and creation workspace
│   │   │   ├── extraHoursRequestsPage.css          # Styles for extraHoursRequestsPage.jsx
│   │   │   ├── ExtraHoursRequestsPage.jsx          # Advisor extra hours requests list and creation workspace
│   │   │   ├── GraduationPlansPage.css             # Styles for GraduationPlansPage.jsx
│   │   │   ├── GraduationPlansPage.jsx             # Reviewing student graduation paths
│   │   │   ├── ProfilePage.jsx                     # Advisor profile settings
│   │   │   ├── RequestsPage.css                    # Styles for RequestsPage.jsx
│   │   │   ├── RequestsPage.jsx                    # Advisor's request queue
│   │   │   ├── ScheduleBuilderPage.jsx             # Full-page schedule builder tool
│   │   │   ├── SlotChangeRequestDetailsPage.jsx    # Details of one slot-change request (advisor)
│   │   │   ├── SlotChangeRequestsPage.jsx          # Slot-change requests of the advisor's own advisees
│   │   │   ├── StudentAcademicRecordsPage.css      # Styles for StudentAcademicRecordsPage.jsx
│   │   │   ├── StudentAcademicRecordsPage.jsx      # Academic records of one student (also used by coordinator and student)
│   │   │   ├── StudentDetailsPage.css              # Styles for StudentDetailsPage.jsx
│   │   │   ├── StudentDetailsPage.jsx              # Detailed view of an advisee
│   │   │   └── StudentsPage.jsx                    # List of students assigned to advisor
│   │   ├── auth/                                   # Login and password pages
│   │   │   ├── AuthPage.module.css                 # Scoped styles for AuthPage
│   │   │   ├── ForgotPasswordPage.jsx              # Password reset request page
│   │   │   ├── LoginPage.jsx                       # User login page
│   │   │   ├── LoginPage.module.css                # Page styling
│   │   │   ├── ResetPasswordPage.jsx               # New password entry page
│   │   │   └── SetupPasswordPage.jsx               # Initial password setup page
│   │   ├── coordinator/                            # Coordinator pages
│   │   │   ├── ActivityHistoryPage.jsx             # Global system activity logs
│   │   │   ├── AdvisorsPage.jsx                    # Managing advisor assignments
│   │   │   ├── coordinatorDashboard.css            # Styles for coordinatorDashboard.jsx
│   │   │   ├── CoordinatorDashboard.jsx            # Coordinator main overview
│   │   │   ├── CoordinatorExtraHoursPage.jsx       # Coordinator view of extra hours requests (Reqs 84-87)
│   │   │   ├── coordinatorPages.css                # Styles: coordinatorPages
│   │   │   ├── ExitExamRequestsPage.css            # Styles for ExitExamRequestsPage.jsx
│   │   │   ├── ExitExamRequestsPage.jsx            # Coordinator exit exam request review (Req 109)
│   │   │   ├── ExtraHoursFinancialsPage.jsx        # Coordinator extra hours financial records
│   │   │   ├── FinancialRecordsPage.css            # Styles for FinancialRecordsPage.jsx
│   │   │   ├── FinancialRecordsPage.jsx            # Wallet and payment records
│   │   │   ├── GraduationPlansPage.jsx             # Global graduation plan review
│   │   │   ├── MandatoryRemovalRequestDetailsPage.jsx  # Details of one mandatory course removal request
│   │   │   ├── MandatoryRemovalRequestsPage.css    # Styles for MandatoryRemovalRequestsPage.jsx
│   │   │   ├── MandatoryRemovalRequestsPage.jsx    # Mandatory course removal requests list
│   │   │   ├── pendingWorkDashboard.css            # Styles for pendingWorkDashboard.jsx
│   │   │   ├── PendingWorkDashboard.jsx            # Pending requests across all types, groupable by student type, request type or advisor
│   │   │   ├── ProfilePage.jsx                     # Coordinator profile settings
│   │   │   ├── SchedulerBuilder.jsx                # Coordinator's schedule tool
│   │   │   ├── SlotChangeRequestDetailsPage.jsx    # Details of one slot-change request (coordinator)
│   │   │   ├── SlotChangeRequestsPage.jsx          # Slot-change requests across all advisors
│   │   │   ├── StudentDetailsPage.jsx              # Detailed student view for coordinators
│   │   │   └── StudentsPage.jsx                    # Global student record management
│   │   └── student/                                # Student pages
│   │       ├── AdvisingStudentDashboard.css        # Styles for AdvisingStudentDashboard.jsx
│   │       ├── AdvisingStudentDashboard.jsx        # Student's personalized overview
│   │       ├── AdvisingStudentsList.css            # Styles: AdvisingStudentsList
│   │       ├── CalendarSyncPage.css                # Styles for CalendarSyncPage.jsx
│   │       ├── CalendarSyncPage.jsx                # Google Calendar connection and schedule sync (Req. 116)
│   │       ├── CoursesPage.jsx                     # Student's registered courses
│   │       ├── GraduationPage.css                  # Styles for GraduationPage.jsx
│   │       ├── GraduationPage.jsx                  # Personal graduation progress
│   │       ├── NotificationsPage.css               # Styles for NotificationsPage.jsx
│   │       ├── NotificationsPage.jsx               # Personal notification center
│   │       ├── PreferencesPage.css                 # Styles for PreferencesPage.jsx
│   │       ├── PreferencesPage.jsx                 # Scheduling preferences settings
│   │       ├── PreferencesPage.module.css          # Page styling
│   │       ├── ProfilePage.jsx                     # Personal profile settings
│   │       ├── RequestsPage.css                    # Styles for RequestsPage.jsx
│   │       ├── RequestsPage.jsx                    # Student's personal request history
│   │       ├── SchedulePage.css                    # Styles for SchedulePage.jsx
│   │       ├── SchedulePage.jsx                    # Personal weekly schedule view
│   │       ├── StudentDashboard.jsx                # General student overview
│   │       ├── studentExtraHours.css               # Styles: studentExtraHours
│   │       ├── StudentExtraHoursPage.css           # Styles for StudentExtraHoursPage.jsx
│   │       ├── StudentExtraHoursPage.jsx           # Student extra hours request list (legacy page)
│   │       ├── StudentFinancialHub.jsx             # Wallet and extra hours hub (wallet or extra-hours mode)
│   │       ├── StudentRegisteredCourses.css        # Styles for StudentRegisteredCourses.jsx
│   │       ├── StudentRegisteredCourses.jsx        # Registered courses list
│   │       ├── StudentRegisteredCourseSlots.css    # Styles for StudentRegisteredCourseSlots.jsx
│   │       ├── StudentRegisteredCourseSlots.jsx    # Slots of one registered course
│   │       ├── StudentRequestSwap.jsx              # Create a schedule swap request
│   │       ├── studentSwaps.css                    # Styles for studentSwaps.jsx
│   │       ├── StudentSwaps.jsx                    # Schedule swap requests (my requests and eligible requests)
│   │       ├── TranscriptPage.css                  # Styles for TranscriptPage.jsx
│   │       ├── TranscriptPage.jsx                  # Academic transcript view
│   │       ├── WalletPage.css                      # Styles for WalletPage.jsx
│   │       └── WalletPage.jsx                      # Personal wallet and transactions
│   ├── routes/                                     # Navigation and access control
│   │   ├── AppRoutes.jsx                           # Main route mapping
│   │   ├── ProtectedRoute.jsx                      # Guard for authenticated users
│   │   └── RoleRoute.jsx                           # Guard for specific user roles
│   ├── services/                                   # API communication layer
│   │   ├── activitylogService.js                   # API calls for the activity log
│   │   ├── adminService.js                         # API calls for admin functions
│   │   ├── advisorService.js                       # API calls for advisor functions
│   │   ├── api.js                                  # Axios base configuration
│   │   ├── authService.js                          # API calls for login/logout/reset
│   │   ├── authStorage.js                          # Token and session storage management
│   │   ├── calendarService.js                      # API calls for calendar sync
│   │   ├── coordinatorService.js                   # API calls for coordinator functions
│   │   ├── courseService.js                        # API calls for course data
│   │   ├── exitExamService.js                      # API calls for exit exams
│   │   ├── extraHoursService.js                    # API calls for extra hours
│   │   ├── graduationService.js                    # API calls for graduation tracking
│   │   ├── mandatoryCourseService.js               # API calls for mandatory course removals
│   │   ├── notificationService.js                  # API calls for notifications
│   │   ├── offeringService.js                      # API calls for term offerings
│   │   ├── paymentService.js                       # API calls for payments
│   │   ├── profileService.js                       # API calls for user profiles
│   │   ├── realtime.js                             # Socket.IO client for live notifications (Req. 117)
│   │   ├── scheduleService.js                      # API calls for schedule management
│   │   ├── slotChangeService.js                    # API calls for slot changes
│   │   ├── studentService.js                       # API calls for student records
│   │   ├── swapService.js                          # API calls for slot swaps
│   │   ├── templateService.js                      # API calls for schedule templates
│   │   ├── termService.js                          # API calls for academic terms
│   │   ├── userService.js                          # API calls for user accounts
│   │   └── walletService.js                        # API calls for wallet transactions
│   ├── styles/                                     # Centralized styles: design tokens, shared component styles, layout and optional themes
│   │   ├── components/                             # Shared component styles (buttons, tables, filter bar, filter drawer, dialogs)
│   │   │   ├── account-menu.css                    # Top-right avatar button and account dropdown
│   │   │   ├── button.css                          # Buttons (.btn variants and sizes), chips and icon buttons
│   │   │   ├── confirm-dialog.css                  # Confirmation dialog (used for logout)
│   │   │   ├── filter-bar.css                      # Filter bar, its fields and the active-filter chips
│   │   │   ├── filter-drawer.css                   # Filter drawer panel and its trigger button
│   │   │   ├── search-field.css                    # Search input used by SearchBar
│   │   │   ├── select-filter.css                   # Labelled dropdown used by Filter
│   │   │   └── table.css                           # Data table look and the card variant
│   │   ├── layout/                                 # Shared layout styles (app shell)
│   │   │   └── app-shell.css                       # App shell: sidebar, navigation, top bar and page content area
│   │   ├── themes/                                 # Optional Material 3 theme exports, not imported by default
│   │   │   ├── material-dark-hc.css                # Styles: material-dark-hc
│   │   │   ├── material-dark-mc.css                # Styles: material-dark-mc
│   │   │   ├── material-dark.css                   # Styles: material-dark
│   │   │   ├── material-light-hc.css               # Styles: material-light-hc
│   │   │   ├── material-light-mc.css               # Styles: material-light-mc
│   │   │   ├── material-light.css                  # Styles: material-light
│   │   │   └── README.md                           # Explains the optional themes
│   │   ├── legacy-aliases.css                      # Maps the old --admin-* variables onto the tokens (delete once no stylesheet uses them)
│   │   ├── main.css                                # Global style entry: imports tokens and the shared component styles
│   │   └── tokens.css                              # Design tokens: colours, type scale, radius, shadow and spacing
│   ├── utils/                                      # Utility helper functions
│   │   ├── dateUtils.js                            # Formatting and manipulating dates
│   │   ├── extraHoursFinancialCsv.js               # Builds the CSV export of extra hours financial records
│   │   ├── extraHoursFormat.js                     # Shared formatting helpers for the extra hours flow
│   │   ├── formatUtils.js                          # String and currency formatting
│   │   ├── graduationFormat.js                     # Labels and formatting helpers for graduation plans
│   │   ├── scheduleUtils.js                        # Schedule-specific logic helpers
│   │   └── validation.js                           # Client-side form validation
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

## Components with no importer

These 42 files are not imported by any other file in `src/`. They are leftovers from earlier scaffolding and have not been deleted; confirm before removing any of them.

- `src/components/administrator/CourseManagement.jsx`
- `src/components/administrator/CourseOfferingManagement.jsx`
- `src/components/administrator/ImportCourses.jsx`
- `src/components/administrator/TermManagement.jsx`
- `src/components/administrator/UserManagement.jsx`
- `src/components/advisor/AdviseeDetails.jsx`
- `src/components/advisor/AdviseeList.jsx`
- `src/components/advisor/CourseSelector.jsx`
- `src/components/advisor/GraduationPlan.jsx`
- `src/components/advisor/RequestList.jsx`
- `src/components/advisor/ScheduleBuilder.jsx`
- `src/components/advisor/ScheduleValidation.jsx`
- `src/components/advisor/SlotSelector.jsx`
- `src/components/common/Button/Button.jsx`
- `src/components/common/Navbar/Navbar.jsx`
- `src/components/common/Sidebar/Sidebar.jsx`
- `src/components/coordinator/AdvisorManagement.jsx`
- `src/components/coordinator/Dashboard.jsx`
- `src/components/coordinator/ExtraHoursManagement.jsx`
- `src/components/coordinator/GraduationPlanManagement.jsx`
- `src/components/coordinator/RequestManagement.jsx`
- `src/components/extraHours/ExtraHoursDetails.jsx`
- `src/components/extraHours/ExtraHoursRequest.jsx`
- `src/components/extraHours/Wallet.jsx`
- `src/components/graduation/ExitExamRequest.jsx`
- `src/components/graduation/GraduationPlan.jsx`
- `src/components/graduation/GraduationProgress.jsx`
- `src/components/schedule/ScheduleSwap.jsx`
- `src/components/schedule/SlotChangeRequest.jsx`
- `src/components/student/CourseList.jsx`
- `src/components/student/NotificationList.jsx`
- `src/components/student/ScheduleView.jsx`
- `src/components/student/StudentDetails.jsx`
- `src/components/student/StudentList.jsx`
- `src/components/student/StudentProfile.jsx`
- `src/components/student/TranscriptView.jsx`
- `src/pages/coordinator/MandatoryRemovalRequestDetailsPage.jsx`
- `src/pages/student/AdvisingStudentDashboard.jsx`
- `src/pages/student/NotificationsPage.jsx`
- `src/pages/student/SchedulePage.jsx`
- `src/pages/student/StudentExtraHoursPage.jsx`
- `src/pages/student/WalletPage.jsx`
