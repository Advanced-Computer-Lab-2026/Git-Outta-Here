# Server File Structure & Overview

This document details the backend architecture of the University Advising System, describing the purpose of each file.

Conventions (applied by the backend refactor):

- Layer files are camelCase and carry their layer suffix (`<feature>Controller.js`, `<feature>Routes.js`, `<feature>Service.js`, `<name>Middleware.js`, `<feature>Validator.js`); models are PascalCase; utils are named for what they do, with no `Utils`/`Helper` suffix.
- Every file starts with a `// Requirements: <numbers> — <topic>` comment; controller handlers carry a `// Req. <numbers>` comment (numbers refer to `requirements.xlsx`).
- Controllers export handlers as `exports.<handler>`; routes and middleware export one function or router with `module.exports`; services and utils export with `module.exports = { ... }` (or one instance/function).

```text
university-advising-system/server/
├── config/                               # Configuration settings
│   ├── db.js                             # MongoDB connection and database configuration
│   └── env.js                            # Environment variable management
├── constants/                            # Shared constants (status values from the requirements)
│   ├── examSlots.js                      # The midterm and final exam slots and their pairing (Req. 168, 169)
│   └── statuses.js                       # Status values copied from requirements.xlsx (workflow, swap, slot-change, settlement, schedule)
├── controllers/                          # Request handlers (orchestrate services and responses)
│   ├── activityController.js             # Handles activity history and logging requests
│   ├── advisorController.js              # Manages advisor-student assignments and advisor profiles
│   ├── advisorFeedbackController.js      # Reqs 153-160 advisor ratings, feedback, Coordinator meetings, dashboard and history
│   ├── authController.js                 # Handles user login, registration, and password resets
│   ├── calendarController.js             # Handles Google Calendar OAuth connection and schedule synchronization (Req. 116)
│   ├── courseController.js               # CRUD operations for academic courses
│   ├── deferredChargeController.js       # Deferred extra-hours charges added to the next installment (Req. 92, 94, 97, 98)
│   ├── examScheduleController.js         # Exam schedules: build, publish, vote, decide, history (Req. 166-183)
│   ├── exitExamController.js             # Handles exit exam applications and approvals
│   ├── extraHoursController.js           # Manages requests for extra academic hours
│   ├── graduationController.js           # Logic for graduation plans and tracking
│   ├── mandatoryCourseController.js      # Mandatory-course removal requests list, detail and response (Req. 65-69)
│   ├── meetingController.js              # Office hours and meetings (Req. 149-155)
│   ├── notificationController.js         # Manages system notifications and alerts
│   ├── offeringController.js             # Manages course offerings per term
│   ├── paymentController.js              # Processes payments for extra hours/services
│   ├── preferenceController.js           # Manages student and advisor scheduling preferences
│   ├── probationController.js            # Req. 118 end-of-term probation evaluation and status
│   ├── scheduleController.js             # Core logic for creating and managing student schedules
│   ├── slotChangeController.js           # Handles requests to change time slots
│   ├── studentController.js              # Manages student profiles and academic records
│   ├── summerController.js               # Summer voting, registration, payment, requests, results and finalization (Req. 129-148)
│   ├── swapController.js                 # Logic for swapping slots between students
│   ├── templateController.js             # Manages schedule templates
│   ├── termController.js                 # Handles academic term definitions
│   ├── userController.js                 # General user account management
│   └── walletController.js               # Manages virtual wallets and balances
├── middleware/                           # Request interceptors
│   ├── advisingDeadlineMiddleware.js     # Refuses every advising schedule change after the term's advising deadline (Req. 16, 17)
│   ├── swapDeadlineMiddleware.js         # Refuses group assignment changes after the term's swap deadline (Req. 16, 17, 30)
│   ├── assignedAdvisorMiddleware.js      # An Advisor may only edit the draft of a student assigned to them (Req. 14, 62-82)
│   ├── authMiddleware.js                 # Validates the JWT and that the user still exists and is ACTIVE
│   ├── errorMiddleware.js                # Centralized error handling and formatting
│   ├── roleMiddleware.js                 # Restricts access based on user roles (Admin, Advisor, etc.)
│   └── validationMiddleware.js           # Validates incoming request bodies using schemas
├── models/                               # Data schemas (Mongoose/MongoDB)
│   ├── AcademicRecord.js                 # Schema for student academic history and credits
│   ├── AcademicTerm.js                   # Schema for academic terms (e.g., Fall 2026)
│   ├── ActivityLog.js                    # Newer activity-log schema with scheduleSnapshot (not loaded at runtime, see ActivityLog above)
│   ├── Advisor.js                        # Schema for advisor-specific data
│   ├── AdvisorFeedback.js                # Req 154 positive feedback or problem report about the assigned advisor
│   ├── AdvisorRating.js                  # Req 153 one rating per student per term (four criteria, 1-5, optional comment)
│   ├── CalendarIntegration.js            # Schema for encrypted third-party calendar OAuth links
│   ├── Course.js                         # Schema for course definitions
│   ├── CourseOffering.js                 # Schema for courses offered in a specific term
│   ├── CourseSlot.js                     # Schema for specific time slots of a course
│   ├── CoordinatorMeeting.js             # Reqs 155-156, 160 Coordinator meeting with an advisor or a student, outcome and improvement
│   ├── DeferredCharge.js                 # Schema for pending payments
│   ├── DraftSchedule.js                  # Schema for advising draft schedules (Req. 62-82)
│   ├── ExamSchedule.js                   # Schema for an exam schedule: working copy, published versions, voting, decisions (Req. 166-183)
│   ├── ExamScheduleLog.js                # Schema for the history of exam schedule changes (API only)
│   ├── ExamVote.js                       # Schema for a student's vote on an exam schedule (Req. 178)
│   ├── ExitExamRequest.js                # Schema for graduation exit exam requests
│   ├── ExtraHoursRequest.js              # Schema for extra hours requests
│   ├── GraduationPlan.js                 # Schema for tracking a student's path to graduation
│   ├── MandatoryCourseRemovalRequest.js  # Schema for mandatory course waivers
│   ├── Meeting.js                        # Schema for booked meetings, their changes and records (Req. 150-155)
│   ├── Notification.js                   # Schema for system notifications
│   ├── OfficeHourSlot.js                 # Schema for published office hour times (Req. 149-151)
│   ├── Payment.js                        # Schema for completed financial transactions
│   ├── ProcessedSchedule.js              # Schema for finalized student schedules
│   ├── RegisteredStaff.js                # Schema for university staff registry
│   ├── ReminderPreference.js             # Schema for meeting and follow-up reminder times (Reqs. 152, 190)
│   ├── ScheduleActivity.js               # Audit entry written when an advisor is assigned to a student
│   ├── ScheduleTemplate.js               # Schema for reusable schedule patterns
│   ├── SchedulingPreference.js           # Schema for student/advisor time preferences
│   ├── SlotChangeRequest.js              # Schema for requests to move a course slot
│   ├── SummerRegistration.js             # Schema for Summer seats and waiting-list entries (Req. 135, 137-141)
│   ├── SummerVote.js                     # Schema for a student's Summer course vote (Req. 130, 132, 136)
│   ├── Student.js                        # Schema for student academic and personal data
│   ├── SwapRequest.js                    # Schema for slot swap requests between users
│   ├── User.js                           # Core user account schema (credentials, roles)
│   ├── Wallet.js                         # Schema for user financial wallets
│   └── WalletTransaction.js              # Schema for individual wallet credits/debits
├── routes/                               # API endpoint definitions (map URLs to controllers)
│   ├── activityRoutes.js                 # Routes for /api/activity
│   ├── advisorRoutes.js                  # Routes for /api/advisor
│   ├── advisorFeedbackRoutes.js          # Routes for /api/advisor-feedback (Reqs 153-160)
│   ├── authRoutes.js                     # Routes for /api/auth
│   ├── calendarRoutes.js                 # Routes for /api/calendar
│   ├── courseRoutes.js                   # Routes for /api/courses
│   ├── deferredChargeRoutes.js           # Routes for /api/deferred-charges
│   ├── examScheduleRoutes.js             # Routes for /api/exam-schedules (Req. 166-183)
│   ├── exitExamRoutes.js                 # Routes for /api/exit-exam
│   ├── extraHoursRoutes.js               # Routes for /api/extra-hours
│   ├── graduationRoutes.js               # Routes for /api/graduation
│   ├── mandatoryCourseRoutes.js          # Routes for /api/mandatory-courses
│   ├── meetingRoutes.js                  # Routes for /api/meetings (Req. 149-155)
│   ├── notificationRoutes.js             # Routes for /api/notifications
│   ├── offeringRoutes.js                 # Routes for /api/offerings
│   ├── paymentRoutes.js                  # Routes for /api/payments
│   ├── preferenceRoutes.js               # Routes for /api/preferences
│   ├── probationRoutes.js                # Routes for /api/probation (Req. 118)
│   ├── profileRoutes.js                  # Routes for /api/profile
│   ├── scheduleRoutes.js                 # Routes for /api/schedule
│   ├── slotChangeRoutes.js               # Routes for /api/slot-change
│   ├── studentRoutes.js                  # Routes for /api/students
│   ├── summerRoutes.js                   # Routes for /api/summer (Req. 129-148)
│   ├── templateRoutes.js                 # Routes for /api/templates
│   ├── termRoutes.js                     # Routes for /api/terms
│   ├── userRoutes.js                     # Routes for /api/users
│   └── walletRoutes.js                   # Routes for /api/wallet
├── scripts/                              # One-off maintenance and diagnostic scripts
│   └── migrateStatuses.js                # One-off migration of stored statuses to the requirement values (--dry-run first)
├── seed/                                 # Database initialization
│   ├── data/                             # JSON files containing initial seed data
│   └── seed.js                           # Script to populate the database with initial data
├── services/                             # Core business logic used by controllers
│   ├── advisingReminderService.js        # Req. 121 advising-deadline reminder evaluation, mail + notification, scheduler
│   ├── advisingService.js                # Advising schedule building, validation, processing and reopening
│   ├── advisorFeedbackService.js         # Reqs 153-160 averages, measures, Needs attention flags, meetings, improvement check
│   ├── authService.js                    # Logic for password hashing and token generation
│   ├── calendarService.js                # Google Calendar OAuth, recurring-event generation and .ics export
│   ├── emailService.js                   # Sends transactional emails via SMTP
│   ├── extraHoursLimitService.js         # The extra-hours limit of a student for a term (Req. 83)
│   ├── graduationPlanQueryService.js     # Graduation plan list, filter and search queries (Req. 110-112)
│   ├── meetingCalendarService.js         # Meeting calendar events, Meet links and .ics files (Req. 150, 151, 153)
│   ├── meetingNotificationService.js     # Meeting in-app and email notices
│   ├── meetingReminderService.js         # Reminder preferences and the timed meeting jobs (every minute)
│   ├── meetingRules.js                   # Shared rules of office hours and meetings
│   ├── meetingService.js                 # Booking, changes, cancellation and records of meetings (Req. 150-155)
│   ├── examScheduleRules.js              # Pure rules of the exam schedules: placing, pairing, swaps, checks, results (Req. 168-172, 181)
│   ├── notificationService.js            # Dispatch/retrieval of user + advisor notifications (Reqs 117/119/121)
│   ├── notificationTemplates.js          # Pure message builders for every Req. 117/119/120/121 notification type
│   ├── offeringService.js                # Logic for managing course availability
│   ├── officeHourService.js              # Publishing and listing office hour times (Req. 149, 150)
│   ├── probationService.js               # Req. 118 term-ordinal/streak evaluation, warning email and scheduler
│   ├── removalRequestExpiryService.js    # Expires pending mandatory-course removal requests at the advising deadline (Req. 16, 17, 64-69)
│   ├── slotChangeService.js              # Slot-change details, alternatives and approve/reject decisions, expiration scheduler
│   ├── summerFinalizationService.js      # Finalizes Summer offerings (cancel and refund) and Summer schedules (Req. 135, 140, 141, 148)
│   ├── summerNotificationService.js      # Summer in-app and email notices
│   ├── summerOfferingRules.js            # Voting-list lock and publication rules of Summer offerings (Req. 130, 133)
│   ├── summerPaymentService.js           # Summer tuition by wallet or Stripe, and wallet refunds (Req. 135, 139)
│   ├── summerRegistrationService.js      # Summer registration, seat holds and the waiting list (Req. 137, 138, 147)
│   ├── summerRequestService.js           # Add summer course requests (Req. 142-144)
│   ├── summerRules.js                    # Summer term settings, phases, eligibility and price
│   ├── summerSchedulerService.js         # Timed Summer events: notices, seat releases, warnings (every minute)
│   ├── examVotingService.js              # Closes exam voting at its deadline and sends the exam notices (Req. 173, 174, 179, 180)
│   ├── summerSeating.js                  # Pure choice of a clash-free group (Req. 137)
│   ├── summerVotingService.js            # Summer voting and vote totals (Req. 130, 132, 136)
│   ├── swapExpiryService.js              # Expires open whole-schedule swaps after the swap deadline, expiration scheduler (Req. 6, 38)
│   ├── templateAssignmentService.js      # Assigns students to standard schedule templates (Req. 28-30)
│   └── userProfileService.js             # Logic for managing and updating user profiles
├── assets/                               # Static files used by generated documents
│   └── guc.png                           # University logo drawn at the top right of the receipt, deferred-confirmation and transcript PDFs
├── uploads/                              # Temporary CSV uploads; created when the server starts, not stored in the repository
├── utils/                                # Helper utilities
│   ├── emailValidator.js                 # Utility to check email formats
│   ├── advisorScope.js                   # Which students an advisor may see and act on
│   ├── currentSchedule.js                # Which processed schedule is current when a Summer term exists (Req. 141)
│   ├── handle.js                         # Wraps a controller action that returns data or throws a service error
│   ├── notificationEvents.js             # Req. 117/119/120/121 notification type/event catalogue and student audience rules
│   ├── otp.js                            # Utility for generating one-time passwords
│   ├── password.js                       # Utility for password hashing/comparison
│   ├── pendingRequests.js                # Utility for listing students with pending requests
│   ├── pdfLogo.js                        # Draws the black / red / gold top stripe and the university logo (assets/guc.png) at the top right of a PDF page; the logo is skipped if the file is missing
│   ├── receiptPdf.js                     # Utility for creating payment receipt, deferred-payment confirmation and refund record PDFs
│   ├── response.js                       # Utility for standardized API responses
│   ├── serviceError.js                   # Error a service throws to answer with a given status
│   ├── slotIdentity.js                   # Which schedule slot a slot-change request is about
│   ├── slotRequirements.js               # Slots a course needs per component
│   ├── scheduleVisibility.js             # A schedule not processed by its term's advising deadline is hidden from the student (Req. 16, 17)
│   ├── slotLinking.js                    # Seed helper linking template/schedule slots to course slots
│   ├── stripe.js                         # The Stripe client (test mode), null without a key
│   ├── tokenCrypto.js                    # AES-256-GCM encryption for stored OAuth tokens
│   ├── transcriptData.js                 # Utility for building transcript data
│   ├── transcriptPdf.js                  # Utility for generating PDF transcripts
│   └── workflowStatus.js                 # setWorkflowStatus: the only writer of Student.workflowStatus; rejects values outside the Req 6 lists
├── validators/                           # Request validation schemas
│   └── authValidator.js                  # Validation rules for auth requests (email, password length)
├── .env.example                          # Template of required environment variables
├── nodemon.json                          # nodemon config (TLS flag)
├── package-lock.json                     # Server lock file
├── package.json                          # Server dependencies and npm scripts
├── server.js                             # Entry point: initializes Express, HTTP server, Socket.IO and the schedulers
└── socket.js                             # Req. 117 Socket.IO server: JWT handshake, per-user rooms, emitToUser
```
