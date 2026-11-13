# Client File Structure & Overview

This document details the frontend architecture of the University Advising System, describing the purpose of each file and directory.

```text
university-advising-system/client/
├── public/                         # Static assets available to the browser
│   └── favicon.ico                 # Application icon
├── src/                            # Frontend source code
│   ├── assets/                     # Static media files
│   │   ├── icons/                  # UI icons and vector graphics
│   │   └── images/                 # Application images and logos
│   ├── components/                 # Reusable UI components divided by domain
│   │   ├── administrator/          # Admin-specific UI
│   │   │   ├── AdminSidebar.jsx         # Sidebar for admin panel
│   │   │   ├── CourseManagement.jsx      # Interface for editing courses
│   │   │   ├── CourseOfferingManagement.jsx # Interface for managing term offerings
│   │   │   ├── ImportCourses.jsx          # CSV upload interface for courses
│   │   │   ├── OfferingFormModal.jsx      # Modal for course offering details
│   │   │   ├── SlotFormModal.jsx         # Modal for time slot details
│   │   │   ├── TermManagement.jsx         # Academic term creation and editing
│   │   │   └── UserManagement.jsx         # User account and role management
│   │   ├── advisor/                # Advisor-specific UI
│   │   │   ├── AdviseeDetails.jsx        # Detailed view of a specific student
│   │   │   ├── AdviseeList.jsx            # List of students assigned to advisor
│   │   │   ├── CourseSelector.jsx        # Component for choosing courses for students
│   │   │   ├── GraduationPlan.jsx        # Advisor's view of student graduation path
│   │   │   ├── RequestList.jsx            # Queue of pending student requests
│   │   │   ├── ScheduleBuilder.jsx       # Interactive schedule creation tool
│   │   │   ├── ScheduleValidation.jsx     # Conflict detection and verification UI
│   │   │   └── SlotSelector.jsx           # Time slot selection tool
│   │   ├── auth/                   # Authentication UI
│   │   │   ├── ForgotPasswordForm.jsx     # Request password reset interface
│   │   │   ├── LoginForm.jsx              # User login interface
│   │   │   └── ResetPasswordForm.jsx      # New password entry interface
│   │   ├── common/                 # Shared global components
│   │   │   ├── Button/Button.jsx          # Standardized button component
│   │   │   ├── ErrorMessage/ErrorMessage.jsx # Global error display
│   │   │   ├── Filter/Filter.jsx          # Generic data filtering component
│   │   │   ├── Loading/Loading.jsx        # Spinner/Loading state indicator
│   │   │   ├── Modal/Modal.jsx            # Pop-up dialog container
│   │   │   ├── Navbar/Navbar.jsx          # Top navigation bar
│   │   │   ├── NotificationBell/NotificationBell.jsx # Notification alert icon
│   │   │   ├── NotificationsView/NotificationsView.jsx # Shared notification list; role-aware deep links (Reqs 117/119/121)
│   │   │   ├── ProfileView/ProfileView.jsx # User profile display and settings
│   │   │   ├── SearchBar/SearchBar.jsx     # Global search input
│   │   │   ├── Sidebar/Sidebar.jsx        # Side navigation menu
│   │   │   ├── StatusBadge/StatusBadge.jsx # Color-coded status indicators
│   │   │   ├── StudentManagement/
│   │   │   │   ├── StudentManagement.jsx # High-level student record management
│   │   │   │   └── StudentManagement.css # Component styling
│   │   │   └── Table/Table.jsx            # Standardized data table component
│   │   ├── coordinator/              # Coordinator-specific UI
│   │   │   ├── AdvisorManagement.jsx      # Managing advisor assignments
│   │   │   ├── Dashboard.jsx              # Coordinator activity overview
│   │   │   ├── ExtraHoursManagement.jsx    # Approval flow for extra hours
│   │   │   ├── GraduationPlanManagement.jsx # Reviewing student graduation paths
│   │   │   ├── RequestManagement.jsx       # Global request handling
│   │   │   └── StudentManagement.jsx       # High-level student records
│   │   ├── extraHours/             # Financial and extra hours UI
│   │   │   ├── ExtraHoursDetails.jsx       # Detailed extra hours request view
│   │   │   ├── ExtraHoursRequest.jsx      # Form to request extra hours
│   │   │   ├── Payment.jsx                # Payment processing interface
│   │   │   ├── PaymentReceipt.jsx         # Transaction confirmation view
│   │   │   └── Wallet.jsx                 # Digital wallet balance view
│   │   ├── graduation/             # Graduation tracking UI
│   │   │   ├── ExitExamRequest.jsx        # Interface for exit exam application
│   │   │   ├── GraduationPlan.jsx         # Student's graduation progress view
│   │   │   └── GraduationProgress.jsx     # Progress bars and milestone tracking
│   │   ├── schedule/               # Scheduling and modification UI
│   │   │   ├── ScheduleGroup.jsx          # Grouped view of related schedules
│   │   │   ├── ScheduleSwap.jsx          # Interface for requesting slot swaps
│   │   │   ├── ScheduleTemplate.jsx       # View and select schedule patterns
│   │   │   ├── SlotChangeRequest.jsx      # Form to request time slot change
│   │   │   └── WeeklySchedule.jsx         # Calendar view of the weekly plan
│   │   └── student/                # Student-specific UI
│   │       ├── CourseList.jsx             # List of registered/available courses
│   │       ├── NotificationList.jsx       # Personal notification center
│   │       ├── ScheduleView.jsx          # Personal weekly schedule view
│   │       ├── StudentDetails.jsx         # Personal academic info view
│   │       ├── StudentList.jsx            # (Internal) List of student records
│   │       ├── StudentProfile.jsx         # Profile editing interface
│   │       └── TranscriptView.jsx        # Academic transcript display
│   ├── context/                    # State Management (React Context)
│   │   ├── AuthContext.jsx                # Global user authentication state
│   │   └── NotificationContext.jsx        # Global notification state; subscribes to Socket.IO (Reqs 117/119)
│   ├── hooks/                      # Custom React Hooks
│   │   ├── useAuth.js                     # Hook for accessing auth state/methods
│   │   └── useNotifications.js             # Hook for managing notifications
│   ├── pages/                      # Route-level page components
│   │   ├── administrator/          # Admin page views
│   │   │   ├── AdminDashboard.jsx        # Admin main activity overview
│   │   │   ├── CoursesPage.jsx            # Management page for all courses
│   │   │   ├── ImportCoursesPage.jsx      # Interface for CSV course import
│   │   │   ├── ImportCoursesPage.css      # Page styling
│   │   │   ├── OfferingDetailsPage.jsx    # Detailed view of a course offering
│   │   │   ├── OfferingsPage.jsx          # Management page for term offerings
│   │   │   ├── ProfilePage.jsx            # Admin profile settings
│   │   │   ├── StudentDetailsPage.jsx     # Detailed student view for admins
│   │   │   ├── StudentsPage.jsx           # Management page for all students
│   │   │   ├── TermsPage.jsx              # Academic term management
│   │   │   └── UsersPage.jsx              # User account and role management
│   │   ├── advisor/                # Advisor page views
│   │   │   ├── AdvisingStudentList.css    # Styling
│   │   │   ├── AdvisorDashboard.jsx       # Advisor main activity overview
│   │   │   ├── GraduationPlansPage.jsx    # Reviewing student graduation paths
│   │   │   ├── ProfilePage.jsx            # Advisor profile settings
│   │   │   ├── RequestsPage.jsx           # Advisor's request queue
│   │   │   ├── ScheduleBuilderPage.jsx    # Full-page schedule builder tool
│   │   │   ├── StudentDetailsPage.jsx     # Detailed view of an advisee
│   │   │   └── StudentsPage.jsx            # List of students assigned to advisor
│   │   ├── auth/                   # Auth page views
│   │   │   ├── ForgotPasswordPage.jsx             # Password reset request page
│   │   │   ├── ForgotPasswordPage.module.css      # Page styling
│   │   │   ├── LoginPage.jsx               # User login page
│   │   │   ├── LoginPage.module.css        # Page styling
│   │   │   ├── ResetPasswordPage.jsx              # New password entry page
│   │   │   ├── ResetPasswordPage.module.css       # Page styling
│   │   │   └── SetupPasswordPage.jsx      # Initial password setup page
│   │   ├── coordinator/            # Coordinator page views
│   │   │   ├── ActivityHistoryPage.jsx    # Global system activity logs
│   │   │   ├── AdvisorsPage.jsx           # Managing advisor assignments
│   │   │   ├── CoordinatorDashboard.jsx    # Coordinator main overview
│   │   │   ├── FinancialRecordsPage.jsx    # Wallet and payment records
│   │   │   ├── GraduationPlansPage.jsx    # Global graduation plan review
│   │   │   ├── ProfilePage.jsx            # Coordinator profile settings
│   │   │   ├── RequestsPage.jsx           # Global request management
│   │   │   ├── SchedulerBuilder.jsx       # Coordinator's schedule tool
│   │   │   ├── StudentDetailsPage.jsx     # Detailed student view for coordinators
│   │   │   └── StudentsPage.jsx            # Global student record management
│   │   └── student/                # Student page views
│   │       ├── AdvisingStudentDashboard.jsx # Student's personalized overview
│   │       ├── AdvisingStudentsList.jsx     # Styling
│   │       ├── CoursesPage.jsx            # Student's registered courses
│   │       ├── GraduationPage.jsx         # Personal graduation progress
│   │       ├── NotificationsPage.jsx       # Personal notification center
│   │       ├── PreferencesPage.jsx         # Scheduling preferences settings
│   │       ├── PreferencesPage.module.css  # Page styling
│   │       ├── CalendarSyncPage.jsx        # Google Calendar connection and schedule sync (Req. 116)
│   │       ├── CalendarSyncPage.module.css # Page styling
│   │       ├── ProfilePage.jsx            # Personal profile settings
│   │       ├── RequestsPage.jsx           # Student's personal request history
│   │       ├── SchedulePage.jsx           # Personal weekly schedule view
│   │       ├── StudentDashboard.jsx        # General student overview
│   │       ├── TranscriptPage.jsx          # Academic transcript view
│   │       └── WalletPage.jsx              # Personal wallet and transactions
│   ├── routes/                     # Navigation and Access Control
│   │   ├── AppRoutes.jsx                  # Main route mapping
│   │   ├── ProtectedRoute.jsx             # Guard for authenticated users
│   │   └── RoleRoute.jsx                   # Guard for specific user roles
│   ├── services/                   # API Communication Layer
│   │   ├── adminService.js                # API calls for admin functions
│   │   ├── advisorService.js              # API calls for advisor functions
│   │   ├── api.js                         # Axios base configuration
│   │   ├── authService.js                # API calls for login/logout/reset
│   │   ├── authStorage.js                # Token and session storage management
│   │   ├── calendarService.js             # API calls for calendar sync
│   │   ├── coordinatorService.js         # API calls for coordinator functions
│   │   ├── courseService.js               # API calls for course data
│   │   ├── exitExamService.js             # API calls for exit exams
│   │   ├── extraHoursService.js           # API calls for extra hours
│   │   ├── graduationService.js           # API calls for graduation tracking
│   │   ├── mandatoryCourseService.js      # API calls for mandatory course removals
│   │   ├── notificationService.js        # API calls for notifications
│   │   ├── offeringService.js             # API calls for term offerings
│   │   ├── paymentService.js              # API calls for payments
│   │   ├── profileService.js              # API calls for user profiles
│   │   ├── realtime.js                    # Socket.IO client for live notifications (Req. 117)
│   │   ├── scheduleService.js             # API calls for schedule management
│   │   ├── slotChangeService.js           # API calls for slot changes
│   │   ├── studentService.js              # API calls for student records
│   │   ├── swapService.js                 # API calls for slot swaps
│   │   ├── templateService.js             # API calls for schedule templates
│   │   ├── termService.js                 # API calls for academic terms
│   │   ├── userService.js                 # API calls for user accounts
│   │   └── walletService.js              # API calls for wallet transactions
│   ├── utils/                      # Utility helper functions
│   │   ├── dateUtils.js                   # Formatting and manipulating dates
│   │   ├── formatUtils.js                # String and currency formatting
│   │   ├── scheduleUtils.js               # Schedule-specific logic helpers
│   │   └── validation.js                 # Client-side form validation
│   ├── App.jsx                     # Root component providing context and routes
│   ├── index.css                   # Root styling
│   └── main.jsx                    # Application mounting point
└── index.html                      # HTML entry point
```
