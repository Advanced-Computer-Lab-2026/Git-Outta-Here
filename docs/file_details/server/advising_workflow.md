# Advising Workflow (Advisors and Advising Students)

Trace for the advisor routes: managing advisors, viewing advising students, and building, validating, reviewing, processing and reopening an advising schedule. HTTP contract and status codes: [`docs/api/advisors.md`](../../api/advisors.md).

## Trace: Route -> Middleware -> Controller -> Service -> Model

### 1. Routes: `routes/advisorRoutes.js` (`/api/advisors`)
Middleware chain on the draft write routes: `authMiddleware` (valid token, active account) -> `roleMiddleware(['ADVISOR', 'COORDINATOR'])` -> `assignedAdvisorMiddleware` (an advisor may only act on students assigned to them; coordinators pass; an unknown student is left to the controller's 404). Read routes use `authMiddleware` and `roleMiddleware` only.

| Route group | Handler (`advisorController.js`) | Service / model |
| :--- | :--- | :--- |
| Advisor accounts: `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`, `GET /lookup`, `GET /registered-staff` | `getAll`, `getById`, `create`, `update`, `remove`, `lookup`, `getUnlinkedRegisteredStaff` | `Advisor`, `User`, `RegisteredStaff`, `Student` (`advisorHistory`), `emailService` (invitation, reactivation, removal emails) |
| Advising students: `GET /advising-students[/search\|/filter\|/:id]`, `GET /advisor-students`, `GET /advisees`, `GET /students/:id/profile` | `getAllAdvising`, `searchAdvisingStudents`, `filterAdvisingStudents`, `getAdvisingStudentDetails`, `getAdvisorStudents`; the profile route uses `studentController.getAdvisingStudentProfile` | `Student`, `User`, `Advisor`; `utils/pendingRequests.js` for the pending-request filter |
| Academic records: `GET /academic-history/:id`, `GET /transcript/...` | `getStudentAcademicHistory`, `getStudentTranscriptByYear`, `downloadStudentTranscriptPDF` | `AcademicRecord`, `Course`; `utils/transcriptData.js`, `utils/transcriptPdf.js` |
| Preferences and candidates: `GET /scheduling-preferences/:id`, `GET /mandatory-candidates/:id` | `getStudentSchedulingPreferences`, `getMandatoryCourseCandidates` | `SchedulingPreference`, `DraftSchedule`, `MandatoryCourseRemovalRequest`, `AcademicRecord`, `CourseOffering` |
| Eligibility and hours: `GET /students/:id/eligible-courses`, `GET /students/:id/credit-hours` (and the id-first aliases) | `getEligibleOtherCourses`, `getCreditHoursSummary` | `advisingService.getEligibleOtherCourses`, `getCreditHoursSummary`, `calculateCreditHourAllowance` |
| Create the draft: `POST .../create-draft-schedule`, `.../add-mandatory-courses`, `.../add-bachelor-project` | `createDraftSchedule`, `addMandatoryCourses`, `addBachelorProject` | `DraftSchedule`, `CourseSlot`, `ExtraHoursRequest` (bachelor project); `advisingService.checkBachelorProjectEligibility`, `validateBachelorProjectConstraints`; `utils/workflowStatus.js` |
| Removal request: `POST .../request-mandatory-course-removal` | `requestMandatoryCourseRemoval` | `advisingService.validateRemovalReason`; `MandatoryCourseRemovalRequest`; `notificationService.notifyCoordinators` |
| Edit the draft: `POST/DELETE .../draft/courses`, `GET/POST/PUT .../draft[/save]`, `GET .../available-slots`, `POST/PUT/DELETE .../draft/slots` | `addNonMandatoryCourse`, `removeNonMandatoryCourse`, `getDraftSchedule`, `saveDraftSchedule`, `getCourseSlotsWithCapacity`, `assignCourseSlots`, `changeAssignedSlot`, `removeAssignedSlot` | the `advisingService` function of the same name; `DraftSchedule`, `CourseSlot` (seats are reserved and released with conditional `$inc` updates), `CourseOffering`, `Course` |
| Review and finalize: `GET .../draft/validate`, `POST .../draft/ready-for-review`, `.../mark-ready`, `.../draft/process`, `.../draft/reopen` | `validateDraftSchedule`, `markScheduleReadyForReview`, `processAdvisingSchedule`, `reopenAdvisingSchedule` | the `advisingService` function of the same name; `DraftSchedule`, `ProcessedSchedule`, `ActivityLog` (audit), `notificationService` |
| History: `GET .../activity`, `GET .../history` | delegates to `activityController.getByStudentId` | `ActivityLog` |

### 2. Controller behavior shared by the draft handlers
Each handler resolves `:studentIdentifier` (Mongo id or student ID) to a `Student`, validates the required body or query fields (`400`), calls the service and answers through `utils/response.js`. Errors thrown by the service carry `statusCode`; the handler forwards `error.message` and `statusCode` (with `validationIssues`, `pendingSlotChanges` or `unresolvedExtraHours` as `errors` where present).

### 3. Service: `services/advisingService.js`
- `calculateCreditHourAllowance(student)`: 34 (semesters 1-4), 30 (5-6), 28 (7), 24 (8+), reduced by 25% rounded up on probation. Also used by the extra-hours and graduation controllers.
- `checkBachelorProjectEligibility(student)`, `validateBachelorProjectConstraints(slots)`: eligibility (English courses done, semester 1-6 core attempted, at most two failed) and the draft limits (four courses, two core, two humanities, counted from the catalogue).
- `validateRemovalReason(student, reason)`, `processRemovalRequest(requestId, status, note, respondedById)`: reason rules for Req. 64 and the single decision of Req. 69 (releases seats and removes the course from drafts on approval).
- `getEligibleOtherCourses`, `getUnresolvedMandatoryCourses`, `getCreditHoursSummary`: course eligibility and live hour summary.
- Draft editing (`addNonMandatoryCourse`, `removeNonMandatoryCourse`, `getDraftSchedule`, `saveDraftSchedule`, `getCourseSlotsWithCapacity`, `assignCourseSlots`, `changeAssignedSlot`, `removeAssignedSlot`): every edit is refused on a `Processed` schedule and moves a `Ready for Student Review` / `Ready to Process` schedule back to `Draft`.
- `validateDraftSchedule`: issue types `NO_DRAFT`, `EMPTY_SCHEDULE`, `MISSING_MANDATORY_COURSE`, `MISSING_REQUIRED_SLOT`, `UNMET_PREREQUISITE`, `UNPUBLISHED_OFFERING`, `CAPACITY_EXCEEDED`, `TIMETABLE_CLASH`, `CREDIT_HOURS_EXCEEDED`, `PENDING_EXTRA_HOURS`.
- `markScheduleReadyForReview`, `processAdvisingSchedule`, `reopenAdvisingSchedule`: state changes of the draft, the student's workflow status (`Ready for Student Review`, `Processed`, `Reopened`), the `ProcessedSchedule` copy and the audit entry.
- `calculateScheduleStatus(student)`, `refreshWorkflowStatus(student)`: derive an advising student's workflow status from pending requests, payment choices and the schedule state (precedence: Processed, Change Request Pending, Pending Approval, Awaiting Payment Choice, Ready to Process, Ready for Student Review, Deferred to Next Installment, Reopened, Draft, Not Started). Status values come from `constants/statuses.js`.
- `doSlotsOverlap(a, b)`, `resolveAcademicTerm(term)`: shared helpers.

### 4. Models
`Advisor.js`, `RegisteredStaff.js`, `Student.js` (`advisor`, `advisorHistory`, `workflowStatus`, `blockingStep`, `approvedExtraHours`), `DraftSchedule.js` (`student`, `term`, `courses`, `slots`, `status`, `version`), `ProcessedSchedule.js`, `CourseSlot.js` (`maxCapacity`, `assignedCount`), `SchedulingPreference.js`, `MandatoryCourseRemovalRequest.js`, `ActivityLog.js`.

## Functionality Summary
Create draft -> add mandatory courses and eligible courses -> assign slots (capacity reserved at once) -> validate -> mark ready (student reviews, may request slot changes, then accepts) -> process (audit entry, student notified) -> reopen with a reason when changes are needed (version increases).
