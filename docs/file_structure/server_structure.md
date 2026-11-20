# Server File Structure & Overview

This document details the backend architecture of the University Advising System, describing the purpose of each file.

Conventions (applied by the backend refactor):

- Layer files are camelCase and carry their layer suffix (`<feature>Controller.js`, `<feature>Routes.js`, `<feature>Service.js`, `<name>Middleware.js`, `<feature>Validator.js`); models are PascalCase; utils are named for what they do, with no `Utils`/`Helper` suffix.
- Every file starts with a `// Requirements: <numbers> — <topic>` comment; controller handlers carry a `// Req. <numbers>` comment (numbers refer to `requirements.xlsx`).
- Controllers export handlers as `exports.<handler>`; routes and middleware export one function or router with `module.exports`; services and utils export with `module.exports = { ... }` (or one instance/function).

```text
university-advising-system/server/
├── config/                                    # Configuration settings
│   ├── db.js                                  # MongoDB connection and database configuration
│   └── env.js                                 # Environment variable management
├── controllers/                               # Request handlers (orchestrate services and responses)
│   ├── activityController.js                  # Handles activity history and logging requests
│   ├── advisorController.js                   # Manages advisor-student assignments and advisor profiles
│   ├── authController.js                      # Handles user login, registration, and password resets
│   ├── calendarController.js                  # Handles Google Calendar OAuth connection and schedule synchronization (Req. 116)
│   ├── courseController.js                    # CRUD operations for academic courses
│   ├── deferredChargeController.js            # Deferred extra-hours charges added to the next installment (Req. 92, 94, 97, 98)
│   ├── exitExamController.js                  # Handles exit exam applications and approvals
│   ├── extraHoursController.js                # Manages requests for extra academic hours
│   ├── graduationController.js                # Logic for graduation plans and tracking
│   ├── mandatoryCourseController.js           # Mandatory-course removal requests list, detail and response (Req. 65-69)
│   ├── notificationController.js              # Manages system notifications and alerts
│   ├── offeringController.js                  # Manages course offerings per term
│   ├── paymentController.js                   # Processes payments for extra hours/services
│   ├── preferenceController.js                # Manages student and advisor scheduling preferences
│   ├── probationController.js                 # Req. 118 end-of-term probation evaluation and status
│   ├── scheduleController.js                  # Core logic for creating and managing student schedules
│   ├── slotChangeController.js                # Handles requests to change time slots
│   ├── studentController.js                   # Manages student profiles and academic records
│   ├── swapController.js                      # Logic for swapping slots between students
│   ├── templateController.js                  # Manages schedule templates
│   ├── termController.js                      # Handles academic term definitions
│   ├── userController.js                      # General user account management
│   └── walletController.js                    # Manages virtual wallets and balances
├── middleware/                                # Request interceptors
│   ├── authMiddleware.js                      # Validates JWT tokens for authentication
│   ├── errorMiddleware.js                     # Centralized error handling and formatting
│   ├── roleMiddleware.js                      # Restricts access based on user roles (Admin, Advisor, etc.)
│   └── validationMiddleware.js                # Validates incoming request bodies using schemas
├── models/                                    # Data schemas (Mongoose/MongoDB)
│   ├── AcademicRecord.js                      # Schema for student academic history and credits
│   ├── AcademicTerm.js                        # Schema for academic terms (e.g., Fall 2026)
│   ├── ActivityLog.js                         # Audit trail of schedule processing and reopening, including the scheduleSnapshot field (Req. 82, 123-126)
│   ├── Advisor.js                             # Schema for advisor-specific data
│   ├── CalendarIntegration.js                 # Schema for encrypted third-party calendar OAuth links
│   ├── Course.js                              # Schema for course definitions
│   ├── CourseOffering.js                      # Schema for courses offered in a specific term
│   ├── CourseSlot.js                          # Schema for specific time slots of a course
│   ├── DeferredCharge.js                      # Schema for pending payments
│   ├── DraftSchedule.js                       # Schema for advising draft schedules (Req. 62-82)
│   ├── ExitExamRequest.js                     # Schema for graduation exit exam requests
│   ├── ExtraHoursRequest.js                   # Schema for extra hours requests
│   ├── GraduationPlan.js                      # Schema for tracking a student's path to graduation
│   ├── MandatoryCourseRemovalRequest.js       # Schema for mandatory course waivers
│   ├── Notification.js                        # Schema for system notifications
│   ├── Payment.js                             # Schema for completed financial transactions
│   ├── ProcessedSchedule.js                   # Schema for finalized student schedules
│   ├── RegisteredStaff.js                     # Schema for university staff registry
│   ├── ScheduleActivity.js                    # Placeholder schema (not used by any controller)
│   ├── ScheduleGroup.js                       # Schema for grouping related schedules
│   ├── ScheduleTemplate.js                    # Schema for reusable schedule patterns
│   ├── SchedulingPreference.js                # Schema for student/advisor time preferences
│   ├── SlotChangeRequest.js                   # Schema for requests to move a course slot
│   ├── Student.js                             # Schema for student academic and personal data
│   ├── SwapRequest.js                         # Schema for slot swap requests between users
│   ├── User.js                                # Core user account schema (credentials, roles)
│   ├── Wallet.js                              # Schema for user financial wallets
│   └── WalletTransaction.js                   # Schema for individual wallet credits/debits
├── routes/                                    # API endpoint definitions (map URLs to controllers)
│   ├── activityRoutes.js                      # Routes for /api/activity
│   ├── advisorRoutes.js                       # Routes for /api/advisor
│   ├── authRoutes.js                          # Routes for /api/auth
│   ├── calendarRoutes.js                      # Routes for /api/calendar
│   ├── courseRoutes.js                        # Routes for /api/courses
│   ├── deferredChargeRoutes.js                # Routes for /api/deferred-charges
│   ├── exitExamRoutes.js                      # Routes for /api/exit-exam
│   ├── extraHoursRoutes.js                    # Routes for /api/extra-hours
│   ├── graduationRoutes.js                    # Routes for /api/graduation
│   ├── mandatoryCourseRoutes.js               # Routes for /api/mandatory-courses
│   ├── notificationRoutes.js                  # Routes for /api/notifications
│   ├── offeringRoutes.js                      # Routes for /api/offerings
│   ├── paymentRoutes.js                       # Routes for /api/payments
│   ├── preferenceRoutes.js                    # Routes for /api/preferences
│   ├── probationRoutes.js                     # Routes for /api/probation (Req. 118)
│   ├── profileRoutes.js                       # Routes for /api/profiles
│   ├── scheduleRoutes.js                      # Routes for /api/schedule
│   ├── slotChangeRoutes.js                    # Routes for /api/slot-change
│   ├── studentRoutes.js                       # Routes for /api/students
│   ├── swapRoutes.js                          # Routes for /api/swap
│   ├── templateRoutes.js                      # Routes for /api/templates
│   ├── termRoutes.js                          # Routes for /api/terms
│   ├── userRoutes.js                          # Routes for /api/users
│   └── walletRoutes.js                        # Routes for /api/wallet
├── scripts/                                   # One-off maintenance and diagnostic scripts
│   ├── diagSlot.js                            # Diagnostic: checks slot-change request data against the advising-requests query
│   └── fixWalletRelatedRequest.js             # One-off data fix for a wallet transaction label (its first require is not resolvable as written)
├── seed/                                      # Database initialization
│   ├── data/                                  # JSON files containing initial seed data
│   ├── scripts/                               # Test-assisting seed scripts (run manually)
│   │   ├── linkTemplateSlots.js               # Links template slots to course slots (supports --dry-run)
│   │   ├── resetAdvisingReminderDemo.js       # Resets the advising-deadline reminder demo (Req. 121)
│   │   ├── resetProbationDemo.js              # Resets the probation warning demo (Req. 118)
│   │   ├── seedNotifications.js               # Populates test notifications for seeded users
│   │   ├── seedProfiles.js                    # Creates test students/advisors and prints JWT tokens. Run first
│   │   ├── seedTestingStudent.js              # Creates a specific student persona for edge-case testing
│   │   ├── seedTranscripts.js                 # Generates AcademicRecord entries for transcript testing
│   │   └── seedWallet.js                      # Initializes test wallets and transactions
│   └── seed.js                                # Script to populate the database with initial data
├── services/                                  # Core business logic used by controllers
│   ├── activityService.js                     # Logic for tracking and retrieving activities
│   ├── advisingReminderService.js             # Req. 121 advising-deadline reminder evaluation, mail + notification, scheduler
│   ├── advisingService.js                     # Advising schedule building, validation, processing and reopening
│   ├── authService.js                         # Logic for password hashing and token generation
│   ├── calendarService.js                     # Google Calendar OAuth, recurring-event generation and .ics export
│   ├── emailService.js                        # Sends transactional emails via SMTP
│   ├── extraHoursService.js                   # Business rules for extra hours allocation
│   ├── graduationPlanQueryService.js          # Graduation plan list, filter and search queries (Req. 110-112)
│   ├── graduationService.js                   # Logic for calculating graduation progress
│   ├── notificationService.js                 # Dispatch/retrieval of user + advisor notifications (Reqs 117/119/121)
│   ├── notificationTemplates.js               # Pure message builders for every Req. 117/119/120/121 notification type
│   ├── offeringService.js                     # Logic for managing course availability
│   ├── paymentService.js                      # Logic for processing financial transactions
│   ├── probationService.js                    # Req. 118 term-ordinal/streak evaluation, warning email and scheduler
│   ├── scheduleValidationService.js           # Placeholder stub for schedule validation
│   ├── slotChangeService.js                   # Slot-change details, alternatives and approve/reject decisions, expiration scheduler
│   ├── templateAssignmentService.js           # Assigns students to standard schedule templates (Req. 28-30)
│   └── userProfileService.js                  # Logic for managing and updating user profiles
├── tests/                                     # Jest tests (supertest + mocks)
│   ├── activityHistory.test.js
│   ├── advisingSchedulePhase1.test.js
│   ├── advisingSchedulePhase2.test.js
│   ├── advisingSchedulePhase3.test.js
│   ├── extraHours_settlement.test.js
│   ├── extraHours.test.js
│   ├── graduationAndExitExam.test.js
│   ├── graduationDecision_req113_115.test.js
│   ├── graduationDecision.unit.test.js
│   ├── graduationPlanQuery.unit.test.js
│   ├── graduationPlans_req110_112.test.js
│   ├── notificationRealtime.test.js
│   ├── req89_97_integration.test.js
│   ├── req89_97_unit.test.js
│   └── slotChangeRequestExpiration.test.js
├── uploads/
├── utils/                                     # Helper utilities
│   ├── csvParser.js                           # Utility to import courses/users from CSV
│   ├── emailValidator.js                      # Utility to check email formats
│   ├── notificationEvents.js                  # Req. 117/119/120/121 notification type/event catalogue and student audience rules
│   ├── otp.js                                 # Utility for generating one-time passwords
│   ├── password.js                            # Utility for password hashing/comparison
│   ├── pdfGenerator.js                        # Utility for creating PDF receipts/transcripts
│   ├── pendingRequests.js                     # Utility for listing students with pending requests
│   ├── receiptPdf.js                          # Utility for creating payment receipt and deferred-payment confirmation PDFs
│   ├── response.js                            # Utility for standardized API responses
│   ├── slotLinking.js                         # Seed helper linking template/schedule slots to course slots
│   ├── tokenCrypto.js                         # AES-256-GCM encryption for stored OAuth tokens
│   ├── transcriptData.js                      # Utility for building transcript data
│   └── transcriptPdf.js                       # Utility for generating PDF transcripts
├── validators/                                # Request validation schemas
│   └── authValidator.js                       # Validation rules for auth requests (email, password length)
├── .env.example                               # Template of required environment variables
├── nodemon.json                               # nodemon config (TLS flag)
├── package-lock.json                          # Server lock file
├── package.json                               # Server dependencies and npm scripts
├── server.js                                  # Entry point: initializes Express, HTTP server, Socket.IO and the schedulers
└── socket.js                                  # Req. 117 Socket.IO server: JWT handshake, per-user rooms, emitToUser
```
