# Codebase Fast-Lookup Map & Developer Guide
> **Purpose:** Eliminate repetitive scans and full-file analysis for AI agents and developers. Consult this map before searching the repository to immediately locate the exact file, model, controller, service, or component needed for any task.

---

## ⚡ 1. Quick Navigation: "What to Check Where?"

Find your task below and go directly to the referenced files without grepping the codebase.

| Domain / Task | What to Check & Edit |
| :--- | :--- |
| **Advising Schedule Builder & Drafts** | • Service: [advisingService.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/services/advisingService.js)<br>• Controller: [advisorController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/advisorController.js)<br>• Routes: [advisorRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/advisorRoutes.js)<br>• Models: [DraftSchedule.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/DraftSchedule.js), [ProcessedSchedule.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/ProcessedSchedule.js)<br>• Frontend: [ScheduleBuilderPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/advisor/ScheduleBuilderPage.jsx), [AdvisingScheduleBuilder.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/components/advising/AdvisingScheduleBuilder.jsx) |
| **Normal Student Scheduling & Groups** | • Service: [scheduleService.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/services/scheduleService.js)<br>• Controller: [scheduleController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/scheduleController.js), [templateController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/templateController.js)<br>• Routes: [scheduleRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/scheduleRoutes.js), [templateRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/templateRoutes.js)<br>• Models: [ScheduleTemplate.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/ScheduleTemplate.js), [ScheduleGroup.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/ScheduleGroup.js)<br>• Frontend: [ScheduleTemplate.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/components/schedule/ScheduleTemplate.jsx), [ScheduleGroup.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/components/schedule/ScheduleGroup.jsx) |
| **Schedule Swaps (Normal Students)** | • Controller: [swapController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/swapController.js)<br>• Routes: [swapRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/swapRoutes.js)<br>• Model: [SwapRequest.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/SwapRequest.js)<br>• Frontend: [RequestsPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/student/RequestsPage.jsx), [SwapRequests.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/components/schedule/SwapRequests.jsx) |
| **Slot Changes (Advising Students)** | • Service: [slotChangeRequestService.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/services/slotChangeRequestService.js)<br>• Controller: [slotChangeController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/slotChangeController.js)<br>• Routes: [slotChangeRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/slotChangeRoutes.js)<br>• Model: [SlotChangeRequest.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/SlotChangeRequest.js)<br>• Frontend: [SlotChangeRequestsPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/advisor/SlotChangeRequestsPage.jsx) |
| **Extra Hours & Financial Settlements** | • Controller: [extraHoursController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/extraHoursController.js)<br>• Routes: [extraHoursRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/extraHoursRoutes.js), [deferredChargeRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/deferredChargeRoutes.js)<br>• Models: [ExtraHoursRequest.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/ExtraHoursRequest.js), [DeferredCharge.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/DeferredCharge.js), [Wallet.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/Wallet.js)<br>• PDF Utility: [receiptPDF.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/utils/receiptPDF.js)<br>• Frontend: [StudentFinancialHub.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/student/StudentFinancialHub.jsx), [ExtraHoursFinancialsPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/coordinator/ExtraHoursFinancialsPage.jsx) |
| **Mandatory Course Removal / Waiver** | • Controller: [mandatoryCourseController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/mandatoryCourseController.js)<br>• Routes: [mandatoryCourseRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/mandatoryCourseRoutes.js)<br>• Model: [MandatoryCourseRemovalRequest.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/MandatoryCourseRemovalRequest.js)<br>• Frontend: [MandatoryRemovalRequestsPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/coordinator/MandatoryRemovalRequestsPage.jsx) |
| **Graduation Plans (Senior Roadmaps)** | • Service: [graduationService.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/services/graduationService.js)<br>• Controller: [graduationController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/graduationController.js)<br>• Routes: [graduationRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/graduationRoutes.js)<br>• Model: [GraduationPlan.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/GraduationPlan.js)<br>• Frontend: [GraduationPlansPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/advisor/GraduationPlansPage.jsx), [GraduationPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/student/GraduationPage.jsx)<br>• Req 110-112 (submitted plans list, filters, search): [graduationPlanQueryService.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/services/graduationPlanQueryService.js), `GET /api/graduation/submitted`, [SubmittedPlansView.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/components/graduation/SubmittedPlansView.jsx), [PlanDetailsDrawer.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/components/graduation/PlanDetailsDrawer.jsx), coordinator [GraduationPlansPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/coordinator/GraduationPlansPage.jsx) |
| **Exit Exam Requests** | • Controller: [exitExamController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/exitExamController.js)<br>• Routes: [exitExamRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/exitExamRoutes.js)<br>• Model: [ExitExamRequest.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/ExitExamRequest.js)<br>• Frontend: [ExitExamRequestsPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/advisor/ExitExamRequestsPage.jsx) |
| **Terms, Deadlines & Offerings** | • Controllers: [termController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/termController.js), [offeringController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/offeringController.js)<br>• Routes: [termRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/termRoutes.js), [offeringRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/offeringRoutes.js)<br>• Models: [AcademicTerm.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/AcademicTerm.js), [CourseOffering.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/CourseOffering.js), [CourseSlot.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/CourseSlot.js)<br>• Frontend: [TermsPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/administrator/TermsPage.jsx), [OfferingsPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/administrator/OfferingsPage.jsx) |
| **Courses Catalog & Bulk Import** | • Controller: [courseController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/courseController.js)<br>• Routes: [courseRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/courseRoutes.js)<br>• Model: [Course.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/Course.js)<br>• Frontend: [CoursesPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/administrator/CoursesPage.jsx), [ImportCoursesPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/administrator/ImportCoursesPage.jsx) |
| **Live Notifications & Realtime** | • Server Realtime: [socket.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/socket.js), [notificationService.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/services/notificationService.js)<br>• Client Realtime: [realtime.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/services/realtime.js), [NotificationsView.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/components/common/NotificationsView/NotificationsView.jsx) |
| **Calendar Sync & .ics Export** | • Server Service: [calendarService.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/services/calendarService.js)<br>• Controller: [calendarController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/calendarController.js)<br>• Routes: [calendarRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/calendarRoutes.js)<br>• Model: [CalendarIntegration.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/CalendarIntegration.js)<br>• Frontend: [CalendarSyncPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/student/CalendarSyncPage.jsx) |
| **Auth, Users & Staff Assignment** | • Controller: [authController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/authController.js), [userController.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/controllers/userController.js)<br>• Routes: [authRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/authRoutes.js), [userRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/userRoutes.js)<br>• Models: [User.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/User.js), [Advisor.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/Advisor.js), [Student.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/models/Student.js)<br>• Coordinator Assign: [AdvisorsPage.jsx](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/client/src/pages/coordinator/AdvisorsPage.jsx) |

---

## 🏛 2. Architecture & Directory Overview

```text
c:\Users\janam\OneDrive\Desktop\Git-Outta-Here\
├── .antigravityignore              # Context optimization rule (excludes node_modules, dist, builds, locks)
├── .gitignore                      # Git exclusion rules
├── AGENTS.md                       # AUTHORITATIVE system specs, workflow states & Egyptian voice note rules
├── UI_UX_DESIGN_GUIDELINES.md      # MANDATORY design system standards (anti-slop, 8px grid, tokens)
├── CODEBASE_MAP.md                 # Fast developer & agent lookup index (THIS FILE)
├── docs/                           # In-depth architectural & API documentation
│   ├── api/                        # REST endpoint specs
│   ├── file_details/               # Client and server technical deep-dives
│   ├── file_structure/             # Layout details
│   └── frontend/                   # UI page maps
└── university-advising-system/
    ├── client/                     # Vite + React SPA
    │   ├── src/
    │   │   ├── components/         # Reusable widgets organized by domain (student, advisor, etc.)
    │   │   ├── pages/              # Role-specific route views (administrator, advisor, coordinator, student)
    │   │   ├── routes/             # AppRoutes.jsx, ProtectedRoute.jsx, RoleRoute.jsx
    │   │   ├── services/           # Axios API services matching backend routes
    │   │   └── utils/              # Helper utilities (date, format, validation)
    │   └── package.json
    └── server/                     # Express + Mongoose Backend
        ├── config/                 # db.js, env.js
        ├── controllers/            # Express request handlers
        ├── middleware/             # authMiddleware.js, roleMiddleware.js, errorMiddleware.js
        ├── models/                 # Mongoose schema definitions
        ├── routes/                 # Express routers mounted under /api/*
        ├── services/               # Core business logic (advising, scheduling, notifications)
        ├── socket.js               # Socket.IO realtime connection & event emitting
        ├── utils/                  # receiptPDF.js, transcriptPDF.js, notificationEvents.js
        └── server.js               # Entry point mounting all routes & Socket.IO
```

---

## 📋 3. Server Route to Controller & Service Map

All routes are mounted at `/api/<prefix>` in [server.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/server.js).

| Route Path | Route File | Controller | Primary Models / Services |
| :--- | :--- | :--- | :--- |
| `/api/auth` | [authRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/authRoutes.js) | `authController.js` | User |
| `/api/users` | [userRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/userRoutes.js) | `userController.js` | User |
| `/api/students` | [studentRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/studentRoutes.js) | `studentController.js` | Student, AcademicRecord |
| `/api/advisors` | [advisorRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/advisorRoutes.js) | `advisorController.js` | Advisor, DraftSchedule, `advisingService.js` |
| `/api/terms` | [termRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/termRoutes.js) | `termController.js` | AcademicTerm |
| `/api/courses` | [courseRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/courseRoutes.js) | `courseController.js` | Course |
| `/api/offerings` | [offeringRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/offeringRoutes.js) | `offeringController.js` | CourseOffering, CourseSlot |
| `/api/schedules` | [scheduleRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/scheduleRoutes.js) | `scheduleController.js` | ProcessedSchedule, `scheduleService.js` |
| `/api/templates` | [templateRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/templateRoutes.js) | `templateController.js` | ScheduleTemplate |
| `/api/swaps` | [swapRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/swapRoutes.js) | `swapController.js` | SwapRequest |
| `/api/slot-changes` | [slotChangeRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/slotChangeRoutes.js) | `slotChangeController.js` | SlotChangeRequest |
| `/api/mandatory-courses` | [mandatoryCourseRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/mandatoryCourseRoutes.js) | `mandatoryCourseController.js` | MandatoryCourseRemovalRequest |
| `/api/extra-hours` | [extraHoursRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/extraHoursRoutes.js) | `extraHoursController.js` | ExtraHoursRequest, Wallet |
| `/api/deferred-charges` | [deferredChargeRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/deferredChargeRoutes.js) | `deferredChargeController.js` | DeferredCharge |
| `/api/wallet` | [walletRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/walletRoutes.js) | `walletController.js` | Wallet, WalletTransaction |
| `/api/payments` | [paymentRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/paymentRoutes.js) | `paymentController.js` | Payment |
| `/api/graduation` | [graduationRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/graduationRoutes.js) | `graduationController.js` | GraduationPlan |
| `/api/exit-exams` | [exitExamRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/exitExamRoutes.js) | `exitExamController.js` | ExitExamRequest |
| `/api/notifications` | [notificationRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/notificationRoutes.js) | `notificationController.js` | Notification, `notificationService.js` |
| `/api/calendar` | [calendarRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/calendarRoutes.js) | `calendarController.js` | CalendarIntegration, `calendarService.js` |
| `/api/activity` | [activityRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/activityRoutes.js) | `activityController.js` | ActivityLog |
| `/api/preferences` | [preferenceRoutes.js](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/university-advising-system/server/routes/preferenceRoutes.js) | `preferenceController.js` | SchedulingPreference |

---

## 🔒 4. Critical Invariants & Rules (Do Not Break!)

> [!IMPORTANT]
> Always verify compliance with [AGENTS.md](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/AGENTS.md) and [UI_UX_DESIGN_GUIDELINES.md](file:///c:/Users/janam/OneDrive/Desktop/Git-Outta-Here/UI_UX_DESIGN_GUIDELINES.md).

1. **Automated Transitions Only**: Workflow statuses are system-computed; users or admins must NEVER manually select or toggle them from a dropdown.
2. **Normal Student Workflow**:
   `Schedule assigned` $\rightarrow$ `Swap Request Open` $\rightarrow$ `Swap Completed` / `Swap Withdrawn` / `Swap Expired`
   - Swap requests automatically expire when `AcademicTerm.normalSwapDeadline` passes.
3. **Advising Student Workflow**:
   `Not Started` $\rightarrow$ `Draft` $\rightarrow$ `Ready for Student Review` $\rightarrow$ `Ready to Process` $\rightarrow$ `Processed`
   - *Branches*: `Pending Approval` (Extra hours or mandatory removal) $\rightarrow$ `Awaiting Payment Choice` $\rightarrow$ `Deferred to Next Installment` $\rightarrow$ returns to review.
   - *Visibility*: Student CANNOT see `Draft`. Student CAN only see `Ready for Student Review` and `Processed`.
4. **Mandatory Courses Priority**:
   Failed/dropped mandatory courses must be scheduled before any elective or regular semester courses.
5. **UI Anti-Slop Strict Standards**:
   - Zero emojis or icons inside empty states, buttons, badges, or headers.
   - Use standard 8px spacing grid and rounded tokens (`rounded-sm`: 6px, `rounded-md`: 8px, `rounded-lg`: 12px).
   - Only ONE primary CTA per screen; discoverable row actions (no hover-only actions).
   - All 5 states mandatory: loading, empty, error, active/success, disabled.
