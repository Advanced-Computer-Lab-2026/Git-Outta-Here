# API Endpoint Index

Every one of the 177 HTTP routes of the backend, generated from `server/server.js` and `server/routes/*.js` by `tools/gen-api-index.mjs`. Do not edit by hand: run `node tools/gen-api-index.mjs --write`.

- **Roles**: the roles allowed by `roleMiddleware`. "any logged-in user" means `authMiddleware` only; "public" means no authentication.
- Every response uses `{ success, message, data }`; errors use `{ success: false, message, errors }`.
- Details (inputs, logic, returns, status codes) are in the linked document of each group.

## `/api/auth` (authRoutes.js)

Details: [authentication.md](authentication.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/auth/login` | public | `login` |
| POST | `/api/auth/forgot-password` | public | `forgotPassword` |
| POST | `/api/auth/reset-password` | public | `resetPassword` |
| POST | `/api/auth/setup-password` | public | `setupPassword` |
| GET | `/api/auth/me` | any logged-in user | `getCurrentUser` |
| POST | `/api/auth/logout` | any logged-in user | `logout` |

## `/api/profile` (profileRoutes.js)

Details: [authentication.md](authentication.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/profile/me` | any logged-in user | `inline handler` |

## `/api/users` (userRoutes.js)

Details: [authentication.md](authentication.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/users` | ADMINISTRATOR | `getAll` |
| PUT | `/api/users/status` | ADMINISTRATOR | `updateStatus` |

## `/api/students` (studentRoutes.js)

Details: [students.md](students.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/students/academic-history/:studentIdentifier` | ADVISOR, COORDINATOR, STUDENT | `getStudentAcademicHistory` |
| GET | `/api/students/transcript/:studentIdentifier/:academicYear` | ADMINISTRATOR, ADVISOR, COORDINATOR, STUDENT | `getStudentTranscriptByYear` |
| GET | `/api/students/transcript/:studentIdentifier/:academicYear/pdf` | ADMINISTRATOR, ADVISOR, COORDINATOR, STUDENT | `downloadStudentTranscriptPDF` |
| GET | `/api/students` | COORDINATOR, ADMINISTRATOR | `getAll` |
| GET | `/api/students/filter` | COORDINATOR, ADMINISTRATOR | `filter` |
| GET | `/api/students/search` | COORDINATOR, ADMINISTRATOR | `search` |
| GET | `/api/students/:id` | COORDINATOR, ADMINISTRATOR | `getById` |
| GET | `/api/students/advising-details/:id` | ADVISOR, COORDINATOR, ADMINISTRATOR | `getAdvisingDetails` |
| PATCH | `/api/students/:id/advisor` | COORDINATOR | `assignAdvisor` |

## `/api/advisors` (advisorRoutes.js)

Details: [advisors.md](advisors.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/advisors/advising-students` | ADVISOR | `getAllAdvising` |
| GET | `/api/advisors/advising-students/search` | ADVISOR | `searchAdvisingStudents` |
| GET | `/api/advisors/advising-students/filter` | ADVISOR | `filterAdvisingStudents` |
| GET | `/api/advisors/advising-students/:id` | ADVISOR | `getAdvisingStudentDetails` |
| GET | `/api/advisors/academic-history/:studentIdentifier` | ADVISOR, COORDINATOR, STUDENT | `getStudentAcademicHistory` |
| GET | `/api/advisors/transcript/:studentIdentifier/:academicYear` | ADVISOR, COORDINATOR, STUDENT | `getStudentTranscriptByYear` |
| GET | `/api/advisors/transcript/:studentIdentifier/:academicYear/pdf` | ADVISOR, COORDINATOR, STUDENT | `downloadStudentTranscriptPDF` |
| GET | `/api/advisors/scheduling-preferences/:studentIdentifier` | ADVISOR, COORDINATOR | `getStudentSchedulingPreferences` |
| GET | `/api/advisors/mandatory-candidates/:studentIdentifier` | ADVISOR, COORDINATOR | `getMandatoryCourseCandidates` |
| GET | `/api/advisors/eligible-courses/:studentIdentifier` | ADVISOR, COORDINATOR | `getEligibleOtherCourses` |
| GET | `/api/advisors/students/:studentIdentifier/eligible-courses` | ADVISOR, COORDINATOR | `getEligibleOtherCourses` |
| GET | `/api/advisors/credit-hours/:studentIdentifier` | ADVISOR, COORDINATOR | `getCreditHoursSummary` |
| GET | `/api/advisors/students/:studentIdentifier/credit-hours` | ADVISOR, COORDINATOR | `getCreditHoursSummary` |
| POST | `/api/advisors/students/:studentIdentifier/create-draft-schedule` | ADVISOR, COORDINATOR | `createDraftSchedule` |
| POST | `/api/advisors/students/:studentIdentifier/add-mandatory-courses` | ADVISOR, COORDINATOR | `addMandatoryCourses` |
| POST | `/api/advisors/students/:studentIdentifier/add-bachelor-project` | ADVISOR, COORDINATOR | `addBachelorProject` |
| POST | `/api/advisors/students/:studentIdentifier/request-mandatory-course-removal` | ADVISOR | `requestMandatoryCourseRemoval` |
| POST | `/api/advisors/students/:studentIdentifier/remove-mandatory-course` | COORDINATOR | `removeMandatoryCourseDirectly` |
| POST | `/api/advisors/students/:studentIdentifier/restore-mandatory-course` | ADVISOR, COORDINATOR | `restoreMandatoryCourse` |
| GET | `/api/advisors/students/:studentIdentifier/bachelor-eligibility` | ADVISOR, COORDINATOR | `getBachelorEligibility` |
| PUT | `/api/advisors/students/:studentIdentifier/draft/bachelor-decision` | ADVISOR, COORDINATOR | `saveBachelorDecision` |
| POST | `/api/advisors/students/:studentIdentifier/draft/courses` | ADVISOR, COORDINATOR | `addNonMandatoryCourse` |
| POST | `/api/advisors/students/:studentIdentifier/draft-courses` | ADVISOR, COORDINATOR | `addNonMandatoryCourse` |
| DELETE | `/api/advisors/students/:studentIdentifier/draft/courses/:courseIdentifier` | ADVISOR, COORDINATOR | `removeNonMandatoryCourse` |
| DELETE | `/api/advisors/students/:studentIdentifier/draft-courses/:courseIdentifier` | ADVISOR, COORDINATOR | `removeNonMandatoryCourse` |
| GET | `/api/advisors/students/:studentIdentifier/draft` | ADVISOR, COORDINATOR | `getDraftSchedule` |
| POST | `/api/advisors/students/:studentIdentifier/draft/save` | ADVISOR, COORDINATOR | `saveDraftSchedule` |
| PUT | `/api/advisors/students/:studentIdentifier/draft` | ADVISOR, COORDINATOR | `saveDraftSchedule` |
| GET | `/api/advisors/students/:studentIdentifier/draft/courses/:courseIdentifier/available-slots` | ADVISOR, COORDINATOR | `getCourseSlotsWithCapacity` |
| GET | `/api/advisors/courses/:courseIdentifier/available-slots` | ADVISOR, COORDINATOR | `getCourseSlotsWithCapacity` |
| GET | `/api/advisors/courses/:courseIdentifier/slots` | ADVISOR, COORDINATOR | `getCourseSlotsWithCapacity` |
| POST | `/api/advisors/students/:studentIdentifier/draft/courses/:courseIdentifier/slots` | ADVISOR, COORDINATOR | `assignCourseSlots` |
| POST | `/api/advisors/students/:studentIdentifier/draft/slots` | ADVISOR, COORDINATOR | `assignCourseSlots` |
| PUT | `/api/advisors/students/:studentIdentifier/draft/slots` | ADVISOR, COORDINATOR | `changeAssignedSlot` |
| DELETE | `/api/advisors/students/:studentIdentifier/draft/slots/:slotId` | ADVISOR, COORDINATOR | `removeAssignedSlot` |
| DELETE | `/api/advisors/students/:studentIdentifier/draft/slots` | ADVISOR, COORDINATOR | `removeAssignedSlot` |
| DELETE | `/api/advisors/students/:studentIdentifier/draft/all-slots` | ADVISOR, COORDINATOR | `clearAssignedSlots` |
| GET | `/api/advisors/students/:studentIdentifier/draft/validate` | ADVISOR, COORDINATOR | `validateDraftSchedule` |
| POST | `/api/advisors/students/:studentIdentifier/draft/ready-for-review` | ADVISOR, COORDINATOR | `markScheduleReadyForReview` |
| POST | `/api/advisors/students/:studentIdentifier/draft/mark-ready` | ADVISOR, COORDINATOR | `markScheduleReadyForReview` |
| POST | `/api/advisors/students/:studentIdentifier/draft/process` | ADVISOR, COORDINATOR | `processAdvisingSchedule` |
| POST | `/api/advisors/students/:studentIdentifier/draft/reopen` | ADVISOR, COORDINATOR | `reopenAdvisingSchedule` |
| GET | `/api/advisors/students/:studentIdentifier/activity` | ADVISOR, COORDINATOR | `inline handler` |
| GET | `/api/advisors/students/:studentIdentifier/history` | ADVISOR, COORDINATOR | `inline handler` |
| GET | `/api/advisors/advisor-students` | ADVISOR, COORDINATOR | `getAdvisorStudents` |
| GET | `/api/advisors/advisees` | ADVISOR, COORDINATOR | `getAdvisorStudents` |
| GET | `/api/advisors/lookup` | COORDINATOR | `lookup` |
| GET | `/api/advisors/registered-staff` | COORDINATOR | `getUnlinkedRegisteredStaff` |
| GET | `/api/advisors` | any logged-in user | `getAll` |
| GET | `/api/advisors/students/:studentIdentifier/profile` | ADVISOR | `inline handler` |
| GET | `/api/advisors/:id` | any logged-in user | `getById` |
| POST | `/api/advisors` | COORDINATOR | `create` |
| PUT | `/api/advisors/:id` | COORDINATOR | `update` |
| DELETE | `/api/advisors/:id` | COORDINATOR | `remove` |

## `/api/terms` (termRoutes.js)

Details: [terms.md](terms.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/terms` | any logged-in user | `getAll` |
| GET | `/api/terms/active` | any logged-in user | `getActive` |
| GET | `/api/terms/:id` | any logged-in user | `getById` |
| POST | `/api/terms` | ADMINISTRATOR | `create` |
| PUT | `/api/terms/:id` | ADMINISTRATOR | `update` |
| DELETE | `/api/terms/:id` | ADMINISTRATOR | `remove` |

## `/api/courses` (courseRoutes.js)

Details: [courses.md](courses.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/courses/import-csv` | ADMINISTRATOR | `importCSV` |
| GET | `/api/courses` | any logged-in user | `getAll` |
| GET | `/api/courses/:id` | any logged-in user | `getById` |
| POST | `/api/courses` | ADMINISTRATOR | `create` |
| PUT | `/api/courses/:id` | ADMINISTRATOR | `update` |
| DELETE | `/api/courses/:id` | ADMINISTRATOR | `remove` |

## `/api/offerings` (offeringRoutes.js)

Details: [offerings.md](offerings.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/offerings` | public | `getOfferings` |
| GET | `/api/offerings/:id` | public | `getOfferingById` |
| GET | `/api/offerings/:id/slots` | public | `getOfferingSlots` |
| POST | `/api/offerings/duplicate` | public | `duplicateOfferings` |
| POST | `/api/offerings` | public | `createOffering` |
| POST | `/api/offerings/:id/slots` | public | `createSlot` |
| DELETE | `/api/offerings/:id` | public | `deleteOffering` |
| DELETE | `/api/offerings/:id/slots/:slotId` | public | `deleteSlot` |
| PATCH | `/api/offerings/:id/publish` | public | `togglePublicationStatus` |
| PATCH | `/api/offerings/:id/publication` | public | `togglePublicationStatus` |
| PUT | `/api/offerings/:id` | public | `updateOffering` |
| PUT | `/api/offerings/:id/slots/:slotId` | public | `updateSlot` |

## `/api/schedules` (scheduleRoutes.js)

Details: [scheduling.md](scheduling.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/schedules/assign-group` | COORDINATOR | `assignGroup` |
| GET | `/api/schedules/available-groups` | COORDINATOR, STUDENT | `getAvailableGroups` |
| POST | `/api/schedules/reminders/evaluate` | COORDINATOR, ADMINISTRATOR | `evaluateAdvisingReminders` |
| GET | `/api/schedules/swaps/my` | STUDENT | `getMySwapRequests` |
| POST | `/api/schedules/swaps` | STUDENT | `createSwapRequest` |
| GET | `/api/schedules/swaps/eligible` | STUDENT | `getEligibleOpenSwaps` |
| PATCH | `/api/schedules/swaps/:id/complete` | STUDENT | `completeSwapRequest` |
| PATCH | `/api/schedules/swaps/:id/withdraw` | STUDENT | `withdrawSwapRequest` |
| GET | `/api/schedules/slots/my` | STUDENT | `getMySlotRequests` |
| POST | `/api/schedules/slots/request` | STUDENT | `submitSlotChange` |
| PATCH | `/api/schedules/slots/:id/withdraw` | STUDENT | `withdrawSlotRequest` |
| GET | `/api/schedules/:studentId/weekly` | any logged-in user | `getWeeklySchedule` |
| POST | `/api/schedules/:studentId/accept` | STUDENT | `acceptAdvisingSchedule` |
| GET | `/api/schedules/:studentId/courses` | any logged-in user | `getRegisteredCourses` |
| GET | `/api/schedules/:studentId/courses/:courseCode` | any logged-in user | `getCourseSlots` |
| GET | `/api/schedules/:studentId/swap-eligible-groups` | any logged-in user | `getSwapEligibleGroups` |

## `/api/slot-changes` (slotChangeRoutes.js)

Details: [requests.md](requests.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/slot-changes/my-requests/:id` | STUDENT | service `getRequestDetails` (a student opens only their own request; otherwise 404) |
| GET | `/api/slot-changes/advising-requests` | ADVISOR, COORDINATOR | `listAdvisingRequests` |
| GET | `/api/slot-changes/advising-requests/:id` | ADVISOR, COORDINATOR | `inline handler` |
| POST | `/api/slot-changes/advising-requests/:id/decision` | ADVISOR, COORDINATOR | `inline handler` |
| GET | `/api/slot-changes` | COORDINATOR | `getAll` |

## `/api/mandatory-courses` (mandatoryCourseRoutes.js)

Details: [requests.md](requests.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/mandatory-courses/requests` | COORDINATOR | `listRequests` |
| GET | `/api/mandatory-courses/requests/:id` | COORDINATOR | `getRequestById` |
| PATCH | `/api/mandatory-courses/requests/:id/respond` | COORDINATOR | `respondToRequest` |

## `/api/extra-hours` (extraHoursRoutes.js)

Details: [payments.md](payments.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/extra-hours` | ADVISOR | `create` |
| GET | `/api/extra-hours` | STUDENT, ADVISOR, COORDINATOR | `getAll` |
| GET | `/api/extra-hours/my` | STUDENT | `getMyRequests` |
| GET | `/api/extra-hours/my/settlements` | STUDENT | `getMySettlementHistory` |
| POST | `/api/extra-hours/:id/refund` | COORDINATOR, ADMINISTRATOR | `refundOrCancel` |
| GET | `/api/extra-hours/financials` | COORDINATOR, ADMINISTRATOR | `getFinancialRecords` |
| PATCH | `/api/extra-hours/:id/cancel` | ADVISOR, STUDENT, COORDINATOR | `cancelRequest` |
| GET | `/api/extra-hours/:id` | STUDENT, ADVISOR, COORDINATOR | `getById` |
| PUT | `/api/extra-hours/:id` | COORDINATOR | `update` |
| POST | `/api/extra-hours/:id/settlement-choice` | STUDENT | `chooseSettlement` |
| POST | `/api/extra-hours/:id/pay` | STUDENT | `payRequest` |
| GET | `/api/extra-hours/:id/document` | any logged-in user | `getSettlementDocument` |
| GET | `/api/extra-hours/:id/document/pdf` | any logged-in user | `downloadSettlementDocumentPDF` |
| GET | `/api/extra-hours/:id/history` | any logged-in user | `getRequestHistory` |
| PUT | `/api/extra-hours/:id/withdraw` | ADVISOR | `withdrawRequest` |

## `/api/wallet` (walletRoutes.js)

Details: [payments.md](payments.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/wallet/history/:studentId` | STUDENT, COORDINATOR, ADMINISTRATOR | `getWalletHistory` |

## `/api/payments` (paymentRoutes.js)

Details: [payments.md](payments.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/payments/:id/pdf` | any logged-in user | `downloadReceiptPDF` |

## `/api/graduation` (graduationRoutes.js)

Details: [graduation.md](graduation.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/graduation` | ADVISOR | `createDraftPlan` |
| PUT | `/api/graduation/:id` | ADVISOR | `updateDraftPlan` |
| DELETE | `/api/graduation/:id` | ADVISOR | `deleteDraftPlan` |
| POST | `/api/graduation/:id/submit` | ADVISOR | `submitPlan` |
| PUT | `/api/graduation/:id/decision` | COORDINATOR | `decidePlan` |
| GET | `/api/graduation/my-plan` | STUDENT | `getMyPlan` |
| GET | `/api/graduation/submitted` | ADVISOR, COORDINATOR | `getSubmitted` |
| GET | `/api/graduation/rejected` | COORDINATOR | `getRejectedRecords` |
| GET | `/api/graduation/rejected/:id` | COORDINATOR | `getRejectedRecord` |
| GET | `/api/graduation` | ADVISOR, COORDINATOR | `getAll` |
| GET | `/api/graduation/:id` | any logged-in user | `getById` |

## `/api/exit-exams` (exitExamRoutes.js)

Details: [graduation.md](graduation.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/exit-exams` | ADVISOR | `createExitExamRequest` |
| GET | `/api/exit-exams/mine` | STUDENT | `getMyExitExamRequests` |
| GET | `/api/exit-exams` | ADVISOR, COORDINATOR | `getAllExitExamRequests` |
| PUT | `/api/exit-exams/:id/decision` | COORDINATOR | `updateExitExamDecision` |

## `/api/notifications` (notificationRoutes.js)

Details: [activities.md](activities.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/notifications/read-all` | any logged-in user | `markAllAsRead` |
| GET | `/api/notifications` | any logged-in user | `getMine` |
| PATCH | `/api/notifications/:id/read` | any logged-in user | `markAsRead` |

## `/api/calendar` (calendarRoutes.js)

Details: [calendar.md](calendar.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/calendar/status` | public | `getStatus` |
| GET | `/api/calendar/connect/:provider` | public | `getConnectUrl` |
| POST | `/api/calendar/connect` | public | `connect` |
| POST | `/api/calendar/sync` | public | `sync` |
| POST | `/api/calendar/disconnect` | public | `disconnect` |
| GET | `/api/calendar/export` | public | `exportIcs` |

## `/api/activity` (activityRoutes.js)

Details: [activities.md](activities.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/activity` | COORDINATOR, ADMINISTRATOR | `getAll` |
| GET | `/api/activity/my-history` | STUDENT | `getMyHistory` (own processing and reopening entries, newest first, without snapshots) |
| GET | `/api/activity/my-history/:activityId` | STUDENT | `getMyHistoryEntry` (own entry with the schedule snapshot; another student's entry is 404) |
| GET | `/api/activity/student/:studentId` | COORDINATOR, ADMINISTRATOR, ADVISOR | `getByStudentId` |
| GET | `/api/activity/:activityId` | COORDINATOR, ADMINISTRATOR | `getById` |
| POST | `/api/activity` | COORDINATOR, ADMINISTRATOR, ADVISOR | `create` |

## `/api/preferences` (preferenceRoutes.js)

Details: [scheduling.md](scheduling.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/preferences/submit` | any logged-in user | `submitPreferences` |
| GET | `/api/preferences/my` | any logged-in user | `getMyPreferences` |

## `/api/deferred-charges` (deferredChargeRoutes.js)

Details: [payments.md](payments.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| GET | `/api/deferred-charges/my` | STUDENT | `getMyDeferredCharges` |
| GET | `/api/deferred-charges/:id/pdf` | any logged-in user | `downloadConfirmationPDF` |
| GET | `/api/deferred-charges` | COORDINATOR, ADMINISTRATOR | `getAllDeferredCharges` |

## `/api/probation` (probationRoutes.js)

Details: [probation.md](probation.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/probation/evaluate` | COORDINATOR, ADMINISTRATOR | `evaluate` |
| GET | `/api/probation/status` | COORDINATOR, ADMINISTRATOR | `getStatus` |

## `/api/templates` (templateRoutes.js)

Details: [templates.md](templates.md)

| Method | Path | Roles | Handler |
| :--- | :--- | :--- | :--- |
| POST | `/api/templates` | COORDINATOR | `create` |
| PUT | `/api/templates/:id` | COORDINATOR | `update` |
| GET | `/api/templates` | COORDINATOR, ADMINISTRATOR | `getAll` |
| GET | `/api/templates/:id` | COORDINATOR, ADMINISTRATOR | `getById` |
| GET | `/api/templates/:id/students` | COORDINATOR | `getStudents` |
| POST | `/api/templates/:id/assign` | COORDINATOR | `assignStudents` |
| POST | `/api/templates/:id/unassign` | COORDINATOR | `unassignStudents` |
| POST | `/api/templates/:id/move` | COORDINATOR | `moveStudent` |
| DELETE | `/api/templates/:id/students/:studentId` | COORDINATOR | `removeStudent` |

