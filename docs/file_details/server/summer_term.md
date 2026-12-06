# Summer Term (Req. 129-148)

Contract: [`docs/api/summer.md`](../../api/summer.md). Requirements and workflow: [`docs/extra features/summer_term.md`](../../extra%20features/summer_term.md).

## Related Files

### 1. Route and controller
- `routes/summerRoutes.js` (`/api/summer`): student routes (voting, courses, registrations, payments, requests), advisor decision, advisor/coordinator schedules, administrator/coordinator results, coordinator finalization.
- `controllers/summerController.js`: one `handle()` action per route; each only passes the request to a service.

### 2. Services
| File | What it holds |
| :--- | :--- |
| `services/summerRules.js` | `buildSettings` (validates term settings, clears notice stamps of moved dates), `votingState`, `getCurrentSummerTerm`, `requireSummerTerm`, `requireAdvisingStudent`, `transcriptOf`, `ineligibilityReason`, `priceOf`, `termSummary`. |
| `services/summerSeating.js` | Pure functions: `slotsOverlap`, `groupsOf`, `hasFreeSeat`, `planSeat` (clash-free group with the fewest moves of other seats; reports `FULL` or `CLASH`). |
| `services/summerOfferingRules.js` | Used by `offeringService`: voting-list lock, no change under registered students, publication rules, `capacityOf`, one-time "registration open" notice. |
| `services/summerVotingService.js` | `ballot`, `castVote` (replace or withdraw), `results` (totals only, after voting closes). |
| `services/summerRegistrationService.js` | `seatStudent` (transaction serialized by `Student.summerSeatVersion`; seat counts change with a guarded `$inc`), `register`, `withdraw`, `closeRegistration`, `promoteWaitlist` (first come, first served), `releaseExpiredSeats`, `overview`. |
| `services/summerPaymentService.js` | `payWithWallet`, `createCheckout`, `confirmCheckout` (idempotent; a payment for a released seat goes to the wallet), `pendingPayments`, `creditWallet`. |
| `services/summerRequestService.js` | Add summer course requests: `create`, `advisorDecision`, `coordinatorDecision` (called by `extraHoursController`), `expireRequests`. |
| `services/summerFinalizationService.js` | `finalizeOfferings` (cancel below minimum and refund, one transaction per offering), `schedules`, `finalizeSchedule` (writes the Summer term's `ProcessedSchedule` and an activity log entry). |
| `services/summerNotificationService.js` | `toStudent` (in-app, optionally email), `toAllAdvisingStudents`, `toRole`; failures are logged, never thrown. |
| `services/summerSchedulerService.js` | `runSummerJobs(now)`: releases expired holds, sends the timed notices once, warns when a third of a hold is left, retries waiting lists. `startScheduler` runs it every minute (never in tests). |

### 3. Models
- `models/SummerVote.js`: one per student per term, `courses[]`; unique on `term, student`.
- `models/SummerRegistration.js`: one per student per offering (reused when registering again); `status` (`SUMMER_REGISTRATION_STATUSES`), `groupNumber`, `slots[]`, `amount`, `isRepeated`, `paymentDeadline`, `waitlistedAt`, `warningSentAt`, `paidAt`, `paymentMethod`, `refundedAt`, `closedAt`, `closeReason`, `scheduleFinalizedAt`.
- Fields on shared models: `AcademicTerm.termType`, `maxSummerCreditHours`, `summer`; `CourseOffering.publicationStatus` `cancelled` and `minEnrollment`; `ExtraHoursRequest.isSummer`, `summerOffering`, `studentReason`, status `AWAITING_ADVISOR`; `Payment.summerRegistration`; `Student.summerSeatVersion`.

### 4. Utils
- `utils/currentSchedule.js`: `activeSummerTerm`, `regularScheduleFilter`, `currentScheduleFilter`. The Summer schedule is the current one only while the Summer term is active by its dates; advising, swap and slot-change code reads regular schedules only. Used by `scheduleController`, `studentController`, `advisorController`, `graduationController`, `advisingService`, `slotChangeService` and `calendarService`.
- `utils/handle.js` (`handle(action)`) and `utils/serviceError.js` (`ServiceError(status, message, details)`).
- `utils/stripe.js`: `getStripe()`, `null` without `STRIPE_SECRET_KEY`.

## Changes in existing files
- `controllers/termController.js`: creates and validates Summer settings, locks them after votes or publication, refuses deleting a Summer term that has registrations or published offerings.
- `services/offeringService.js`: applies `summerOfferingRules` on create, delete, duplicate, publication and slot time changes; slots of cancelled offerings are ignored by conflict detection.
- `controllers/extraHoursController.js`: refuses Summer terms in `POST /`, hides `AWAITING_ADVISOR` from coordinator and administrator, delegates the coordinator decision on `isSummer` requests, builds their history from recorded events and refuses payment, cancellation and refund actions on them.
- `services/extraHoursLimitService.js` and `services/advisingService.js`: leave `isSummer` requests out; the regular schedule builder refuses Summer slots.
- `services/notificationTemplates.js`, `utils/notificationEvents.js`, `services/emailService.js`: `summer*` templates, the `SUMMER_VOTING`, `SUMMER_REGISTRATION` and `SUMMER_PAYMENT` types and the `SUMMER_NOTICE` email.
- `server.js`: mounts `/api/summer` and starts the Summer scheduler.
