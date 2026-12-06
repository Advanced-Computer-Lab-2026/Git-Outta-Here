# Exam Schedules Frontend (Req. 156-177)

Requirements and workflow: [`docs/extra features/exam_schedules.md`](../../extra%20features/exam_schedules.md). API: [`docs/api/exam_schedules.md`](../../api/exam_schedules.md).

## Routes
| Route | Component | Role |
| :--- | :--- | :--- |
| `/coordinator/exam-schedules` | `components/exams/ExamSchedulesList.jsx` (`canCreate`) | the schedules of the term; the create icon opens a dialog (exam, first and last date) |
| `/coordinator/exam-schedules/:id` | `components/exams/ExamScheduleDetails.jsx` (`canEdit`) | one schedule |
| `/admin/exam-schedules`, `/admin/exam-schedules/:id` | the same two components without `canCreate` / `canEdit` | the Administrator, read only |
| `/advisor/exams` | `components/exams/PublishedExams.jsx` (`role="advisor"`) | the published exams, with a student filter |
| `/student/exams` | `components/exams/PublishedExams.jsx` (`role="student"`) | the student's published exams and the vote |

The sidebar has a new **Exams** section for every role: Exam Schedules (Coordinator, Administrator) and Exam Schedule (Advisor, both kinds of student). Notifications of the type `EXAM_SCHEDULE` open the role's page (`NotificationsView`).

## Pages
- **List:** a `Table` (Exam, Term, Exam Period, Courses Placed, Version, Voting, Submission Dates) with the status as coloured text; a row opens the schedule. The create dialog is the shared `ConfirmDialog` with a `Dropdown` and two `DatePicker`s limited to the term; an exam that already exists is disabled.
- **Schedule (Coordinator / Administrator):** one account card. The head has the title, the exam period, the version as status text and, for the Coordinator, **Publish Draft** (working copy) or **Publish Final** (draft version, voting not on), each behind a confirmation. Under the head the automatic checks (what blocks publishing, with the clashing courses and the number of students). Four tabs:
  - **Courses:** every course of the term with its date and time (and the second-chance midterm time on Finals). Actions, left aligned: `+` to place, the pen to move, the swap icon and the trash icon to clear. Placing, moving, swapping and clearing show no success message; the row changes.
  - **Timetable:** `ExamTimetable`, dates by slots, in the look of the weekly schedule.
  - **Voting:** the switch (turn on once, turn off for good, each behind a confirmation), the number of students who voted and the results table (Registered, Move Requests, Share, Decision). After voting is off the Coordinator records a decision per voted course in a dialog (keep or change, note).
  - **History:** search and Event filter, then the recorded changes with who made them.
  For the Administrator there are no icons, buttons or switch. After the final version everything is read only.
- **Published exams (student, advisor):** tabs for the published schedules (Midterms, Finals), the title and the version as status text, and a `Table` of exams. A student also sees a vote card while voting is on or closed: one check box per exam, Save Vote and Withdraw Vote; after voting closes the vote is read only. An exam changed in the final version shows "Changed". An advisor can narrow the list to one of their advisees.

## Term form
`components/administrator/TermForm.jsx` has two new optional groups, **Midterms Schedule** and **Finals Schedule** (Draft Version Date and Final Version Date). Each is a stepper that starts at "Not set" and has a Clear link; they are checked inside the term and in order. `pages/administrator/TermsPage.jsx` sends them as `examDates` (end of the chosen day, or `null`).

## Other files
`services/examScheduleService.js` (API calls), `utils/examFormat.js` (labels, slots, date formatting), `components/exams/exams.css`, the `SwapIcon` in `components/common/Icons/Icons.jsx`, and the nav and page titles in `components/layout/roles/*.js`.
