# Scheduling & Planning Frontend

Weekly schedule views, schedule swaps and slot changes for students, schedule templates and group assignment for coordinators, and the advising schedule builder for advisors and coordinators. Each flow is traced Page → Component → Service → API endpoint. Request and response bodies are in `docs/api/scheduling.md`.

## 1. Student: weekly schedule and slot changes

| Layer | File | What it does |
| :--- | :--- | :--- |
| Route | `/student/schedule` (`routes/AppRoutes.jsx`) | Renders `WeeklySchedule` inside `StudentLayout`. |
| Component | `components/schedule/WeeklySchedule.jsx` | Calendar grid of the student's finalized slots (days Saturday to Thursday, five timetable slots), a PDF print action, the "My Slot Change Requests" table and the slot-change and withdraw dialogs. The same component is routed for `/advisor/schedule/:studentId`, `/coordinator/schedule/:studentId` and `/admin/schedule/:studentId`. |
| Service | `services/scheduleService.js` | `getWeeklySchedule(studentId)` → `GET /schedules/:studentId/weekly`; `acceptAdvisingSchedule(studentId)` → `POST /schedules/:studentId/accept`; `getMySlotRequests()` → `GET /schedules/slots/my`; `submitSlotChange(data)` → `POST /schedules/slots/request`; `withdrawSlotRequest(id)` → `PATCH /schedules/slots/:id/withdraw`. |

**Logic of the slot-change dialog:** the student chooses a slot of the schedule and enters an optional preference note. `submitSlotChange` sends `{ courseCode, componentType, currentGroup, preferenceNote }`; on success the dialog closes and the page reloads, and on failure an error toast shows the API message. The "My Slot Change Requests" table is filled by `getMySlotRequests`, and a pending request can be withdrawn through `withdrawSlotRequest`. Clicking a row opens `SlotRequestDetailsModal` (status badge from `SlotChangeStatus`).

`pages/student/SchedulePage.jsx` is a placeholder heading page and is not routed.

## 2. Student: registered courses

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/student/registered-courses`, `/student/registered-courses/:courseCode`, `/student/registered-courses/:courseCode/slots` | The list and the slot view of one course. |
| Pages | `pages/student/StudentRegisteredCourses.jsx`, `pages/student/StudentRegisteredCourseSlots.jsx` | The list uses the shared filter bar (search only) and `Table`; the slot page shows the course's slots. |
| Service | `scheduleService.getRegisteredCourses(studentId)` → `GET /schedules/:id/courses`; `scheduleService.getCourseSlots(studentId, courseCode)` → `GET /schedules/:id/courses/:courseCode` | |

## 3. Student: schedule swaps

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/student/swaps`, `/student/swaps/request` | List of requests, and the request form. |
| Pages | `pages/student/StudentSwaps.jsx` | Two tabs: *My Requests* (`getMySwapRequests`, withdraw through `withdrawSwapRequest`) and *Eligible Requests* (`getEligibleOpenSwaps`, accept through `completeSwapRequest`). The *Request Swap* button is disabled with a reason when the swap deadline has passed. |
| | `pages/student/StudentRequestSwap.jsx` | Shows the student's current week and one candidate group at a time in `components/student/SwapScheduleCarousel.jsx`; groups come from `getSwapEligibleGroups`, schedules from `getWeeklySchedule`; submitting calls `createSwapRequest`. |
| Service | `scheduleService` | `getMySwapRequests` → `GET /schedules/swaps/my`; `getEligibleOpenSwaps` → `GET /schedules/swaps/eligible`; `createSwapRequest` → `POST /schedules/swaps`; `completeSwapRequest` → `PATCH /schedules/swaps/:id/complete`; `withdrawSwapRequest` → `PATCH /schedules/swaps/:id/withdraw`; `getSwapEligibleGroups` → `GET /schedules/:id/swap-eligible-groups`. |

`services/swapService.js` (`POST /swaps`, `GET /swaps/pending`) exists but no component imports it.

## 4. Student: scheduling preferences

`pages/student/PreferencesPage.jsx` collects preferred days off, preferred slots and groups. It loads `scheduleService.getAvailableGroups(term)` (`GET /schedules/available-groups?term=:term`) and `getWeeklySchedule`, and uses `components/common/Modal/Modal.jsx` for the ranking dialog. Its styles are `PreferencesPage.module.css`.

## 5. Coordinator: group schedules and assigning students

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/coordinator/schedule-templates`, `/coordinator/schedule-templates/:id/students` | Group Schedules list and the Assign Students page. |
| Component | `components/schedule/ScheduleTemplate.jsx` | List of templates for the active term, and the create / edit form: pick major, semester and group, then click available slots (from `components/schedule/TemplateGrid.jsx`) into the template grid. |
| Component | `components/schedule/TemplateStudents.jsx` | Two tabs, *Unassigned* and *Assigned*, with row actions to assign, remove and move a student, and a bulk assign dialog. |
| Service | `services/templateService.js` | `getAll` → `GET /templates`; `create` → `POST /templates`; `update` → `PUT /templates/:id`; `getStudents` → `GET /templates/:id/students`; `assign`, `assignStudent` → `POST /templates/:id/assign`; `unassign` → `POST /templates/:id/unassign`; `removeStudent` → `DELETE /templates/:id/students/:studentId`; `moveStudent` → `POST /templates/:id/move`. `termService.getActive` supplies the term. |

## 6. Advisor and coordinator: advising schedule builder

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/advisor/schedule-builder`, `/coordinator/schedule-builder` | Same builder for both roles. |
| Pages | `pages/advisor/ScheduleBuilderPage.jsx`, `pages/coordinator/SchedulerBuilder.jsx` | Thin pages that render `AdvisingScheduleBuilder`. |
| Component | `components/advising/AdvisingScheduleBuilder.jsx` | Requirements 70-82 and 123: course planning (mandatory core plus eligible electives), slot assignment with live validation, ready-for-review, process and reopen. `userRole` (`ADVISOR` or `COORDINATOR`) selects what the role may do. |
| Service | `services/advisorService.js` | Used for the student list, transcript, eligible courses, bachelor project, slot assignment and change, draft save and validate, credit hours summary, scheduling preferences, mandatory candidates, processing and reopening. Endpoints are listed under `advisorService` in `docs/frontend/page_map.md`. |

## 7. Other files

- `utils/scheduleUtils.js`: time calculations, overlap detection and calendar formatting helpers.
- `services/slotChangeService.js` exists but no component imports it; the advisor and coordinator slot-change pages pass `advisorService` or `coordinatorService` as the `service` prop of the shared `components/common/SlotChangeRequests/SlotChangeRequestsPage.jsx`.
- Shared look: the weekly grid uses the `admin-schedule__*` classes in `components/schedule/adminSchedule.css`; tables use the shared `Table` (see `docs/frontend/styling.md`).

## Unused files in this area

`components/schedule/ScheduleSwap.jsx`, `components/schedule/SlotChangeRequest.jsx`, `components/advisor/ScheduleBuilder.jsx`, `components/advisor/ScheduleValidation.jsx`, `components/advisor/SlotSelector.jsx` and `components/advisor/RequestList.jsx` have no importer; the flows above replaced them.
