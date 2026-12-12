# Exam Schedules Requirements (166–183)

These requirements carry the numbers and wording of the team's Sprint 3 requirements sheet, and describe the midterm and final exam schedules as the system behaves. They do not change requirements 16 and 17: the exam dates of a term are the separate requirement 166. Code comments and tests use the same numbers.

## Workflow

1. The **Administrator** may set, when creating or updating an academic term, the dates by which the Coordinator must publish the draft and the final version of the Midterms and of the Finals schedule (Req. 166). They are optional.
2. The **Coordinator** creates the Midterms or the Finals schedule of the active term with its first and last exam date (Req. 167). It starts as a **working copy** that only the Coordinator sees (the Administrator sees it read only).
3. The Coordinator adds the exam of every course the term offers (published offerings, without HUMA courses) on the schedule grid, and can move it or swap it with another (Req. 168–171). Trying to publish lists what the automatic checks still find (Req. 172).
4. When the checks pass the Coordinator publishes the **draft version** (Req. 173). From then on students and advisors can see it (Req. 175, 176).
5. In the same step the Coordinator starts **voting** for 2 minutes to 48 hours (Req. 173). Everyone is notified (Req. 179). Each student asks, on their schedule grid, to swap pairs of their exams; courses shared between semesters cannot be swapped (Req. 178).
6. Voting closes by itself at that deadline (Req. 174). Everyone is notified (Req. 180). Students no longer see the draft version; they see the schedule again when the final version is published. The Coordinator and the Administrator read the requested pairs as a table, without names (Req. 181).
7. The Coordinator applies requested swaps from the results, or moves exams on the grid (Req. 171), then publishes the **final version** (Req. 182), which records each voted course as changed or kept. Everyone is notified (Req. 183) and the schedule can no longer change.
8. The Administrator can read every schedule at any time (Req. 177). Every change is recorded; the history is served by the API but no page shows it.

## Slots

| Day | Slots (30-minute break between each) |
| :--- | :--- |
| Midterm day | 08:30–10:30, 11:00–13:00, 13:30–15:30, 16:00–18:00 (2 hours each) |
| Finals day | 08:30–10:30 second-chance midterm, 11:00–14:00 final, 14:30–17:30 final, 18:00–20:00 second-chance midterm |

A final is always placed with the second-chance midterm of the same course on the same day: the 11:00 final with the 08:30 midterm, the 14:30 final with the 18:00 midterm. Exam days are Saturday to Thursday. No venue is recorded.

## Shared rules

- **One schedule per type per term:** a term has at most one Midterms and one Finals schedule. Each has its own versions and its own voting.
- **Courses:** only the published offerings of the term can be scheduled; HUMA courses have no midterm or final and are left out. So are CSEN 706, DMET 706, DMET 602 and the Advanced Computer and Media Labs (CSEN 704, 903, 1002, DMET 904, 1002; no exams), and CHEMp 102 (no midterm, and no final in a Winter term because it is given in another term). Every remaining course needs its exam before publishing.
- **Suggested schedule:** the Coordinator can fill every course that has no exam yet with a default place, then change it. It follows the one-exam-a-day rule below; electives of the same semester and major are also put on different days where the period allows; the rest is spread evenly. Exams already placed stay.
- **One exam a day (clashes):** two courses cannot have their exams on the same day, in any slots, when a student is registered (processed schedule) in both, or when both are core courses of the same semester and major (also before anyone registers). Electives are kept apart only by registrations. Placing, moving or swapping into such a day is refused, and a clash that appears later (new registrations) blocks publishing. A published final version is not rechecked. A course's own final and second-chance midterm stay on one day.
- **Changing the exam period:** the Coordinator can change the first and last exam date until the final version, never while voting is open, with the same date checks as creation. It cannot be shortened over an exam of the working copy or of the published draft. The new dates show to everyone at once.
- **Versions:** the draft version is published once, the final version once. Students and advisors see only the latest published version, labelled Draft version or Final version, except that students see no draft once voting has closed. Changes made after the draft version stay in the working copy until the final version. Second-chance midterms appear under Finals, and advising students see only the courses of a processed schedule.
- **Voting:** a switch with a deadline. Off, on once for 2 minutes to 48 hours, then closed for good (no early closing, extension or second vote). The deadline is before the final submission date when the term sets one. One vote per student per schedule, changeable while voting is on. A vote is one or more swaps, each of two of the student's own exams, with each course in at most one. A swap is offered only if it keeps the one-exam-a-day rule for everyone, judged on the published draft. Advisors cannot vote. Only counts are shown to staff.
- **Decisions:** the Coordinator decides by moving an exam or leaving it. Publishing the final version records each voted course as changed or kept. The page has no separate decision step (the API still accepts one, with a note), and the API also accepts a final version when voting was never turned on.
- **Submission dates:** when the term sets a date, publishing that version after it is blocked.
- **Notifications:** voting started, voting ended and the final schedule published go to every active student (also one with no registered courses), advisor, coordinator and administrator.
- **History (not a numbered requirement):** the Coordinator and the Administrator can read, filter and search the recorded changes (action, date range, course code or staff name) through the API. Each entry shows the course, exam type, previous and new date and slot, who made the change, and when.

## Requirements

| Req | Depends on | As a | I should be able to | Rules |
| :--- | :--- | :--- | :--- | :--- |
| 166 | 16 | Administrator | set the draft and final version submission dates of the Midterms and Finals exam schedules of an academic term | The four dates are optional, set when creating or updating a term, fall inside the term and are in order: Midterms draft, Midterms final, Finals draft, Finals final. Without a date there is no deadline. |
| 167 | 16, 27 | Coordinator | create the Midterms or Finals exam schedule of the active term with its first and last exam date | At most one Midterms and one Finals schedule per term. Dates are inside the term and fall Saturday to Thursday. Only the term's published offerings can be scheduled; HUMA courses and courses without an exam are left out. The dates can be changed later (see Changing the exam period). |
| 168 | 167 | Coordinator | add each course's midterm to a slot of an exam day | Midterm slots: 08:30-10:30, 11:00-13:00, 13:30-15:30, 16:00-18:00. One midterm per course. Courses can be searched and filtered by semester and by core or elective. |
| 169 | 167 | Coordinator | add each course's final together with its second-chance midterm | Finals day: 08:30-10:30 second-chance midterm, 11:00-14:00 final, 14:30-17:30 final, 18:00-20:00 second-chance midterm. The 11:00 final pairs with 08:30 and the 14:30 final with 18:00. Adding or removing either one does the same to the other. |
| 170 | 168, 169 | Coordinator | get a suggested default schedule that I can change | Fills only courses with no exam yet. Follows the one-exam-a-day rule; a course with no day free of a clash is left out. Electives of the same semester and major are spread out where the period allows. |
| 171 | 168, 169 | Coordinator | move a course's exam to another slot, swap it with another course's exam, or remove it | An empty slot offers Move here and an occupied slot offers Swap. Placing, moving or swapping that would cause a clash (two exams a day) is not allowed. A final moves with its second-chance midterm. Not possible after the final version is published. |
| 172 | 168, 169 | Coordinator | see what is missing or clashing before publishing a schedule | Every course needs its exam. Two exams on one day are a clash when a student is registered (processed schedule) in both courses, or both are core courses of the same semester and major. Publishing is blocked until both checks pass. |
| 173 | 166, 172 | Coordinator | publish the draft version and start voting with a deadline, in one step | The deadline is 2 minutes to 48 hours, and ends before the final submission date if one is set. Published once, up to the draft submission date. Midterms and Finals vote separately. Nothing is visible to students or advisors before it. |
| 174 | 173 | Coordinator | have voting close by itself at the deadline | It cannot be closed early, extended or turned on again. A vote sent after the deadline is refused. |
| 175 | 31, 32, 173 | Normal Student / Advising Student | view the published exam schedule of my registered courses | Shows dates and slots, with tabs only when both Midterms and Finals are published. Labelled Draft version or Final version. No draft is shown once voting closes; a message says the final version is awaited. |
| 176 | 173 | Advisor | view the published exam schedule and filter it by advising student, semester and course type | Read only. Published versions only. |
| 177 | 167 | Coordinator / Administrator | view all exam schedules, including past terms, filtered by exam type and term | Shows the exam period, version and voting status. The Administrator sees the same details as the Coordinator, read only. |
| 178 | 173, 175 | Normal Student / Advising Student | vote to swap pairs of exams of my registered courses, and withdraw my vote | Allowed only while voting is open, and the time left is shown. Each course is in at most one of my swaps. Courses shared between semesters cannot be swapped, and a swap that would give anyone two exams on one day is not allowed. |
| 179 | 5, 173 | Normal Student / Advising Student / Advisor / Coordinator / Administrator | receive a notification when voting on an exam schedule starts | Sent to every active user of these roles. States the exam type and the term. |
| 180 | 5, 174 | Normal Student / Advising Student / Advisor / Coordinator / Administrator | receive a notification when voting on an exam schedule ends | Sent to every active user of these roles. States the exam type and the term. |
| 181 | 174, 178 | Coordinator / Administrator | view the voting results as a table of the requested swaps | Only pairs at least one student asked for, most requested first, filtered by semester. Each shows the percentage of the students registered in both courses who asked. Individual votes are never shown. After voting closes the Coordinator can apply a swap from the table. |
| 182 | 166, 172, 174 | Coordinator | publish the final version of an exam schedule | Allowed after voting has closed, once the checks pass and up to the final submission date. The schedule can no longer change, and moved exams are marked Changed. |
| 183 | 5, 182 | Normal Student / Advising Student / Advisor / Coordinator / Administrator | receive a notification when the final exam schedule is published | Sent to every active user of these roles. States the exam type and the term. |

Where it is in the system: [API](../api/exam_schedules.md), [client files](../file_details/client/exam_schedules.md), [server files](../file_details/server/exam_schedules.md).
