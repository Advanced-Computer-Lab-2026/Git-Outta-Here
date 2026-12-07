# Exam Schedules Requirements (156–177)

These requirements continue the numbering after 155, are also listed in `requirements.xlsx` (Functional Requirements sheet), and describe the midterm and final exam schedules as the system behaves. They do not change requirements 16 and 17: the exam dates of a term are the separate requirement 177.

## Workflow

1. The **Administrator** may set, when creating or updating an academic term, the dates by which the Coordinator must publish the draft and the final version of the Midterms and of the Finals schedule (Req. 177). They are optional.
2. The **Coordinator** creates the Midterms or the Finals schedule of the active term with its first and last exam date (Req. 156). It starts as a **working copy** that only the Coordinator sees (the Administrator sees it read only).
3. The Coordinator adds the exam of every course the term offers (published offerings, without HUMA courses) on the schedule grid, and removes it to move or swap it. Trying to publish lists what the automatic checks still find (Req. 157–160).
4. When the checks pass the Coordinator publishes the **draft version** (Req. 161). From then on students and advisors can see it (Req. 162, 163).
5. The Coordinator turns **voting** on (Req. 167). Everyone is notified (Req. 171). Each student marks, on their schedule grid, the exams they want moved to another slot; courses shared between semesters cannot be marked (Req. 168, 169).
6. The Coordinator turns voting off (Req. 170). Everyone is notified (Req. 172). The Coordinator and the Administrator read the results as a bar graph, one semester at a time, without names (Req. 173).
7. The Coordinator moves (removes and adds again) the exams they decide to change (Req. 159), then publishes the **final version** (Req. 175), which records each voted course as changed or kept (Req. 174). Everyone is notified (Req. 176) and the schedule can no longer change.
8. The Administrator can read every schedule at any time (Req. 164). Every change is recorded (Req. 165); the history is served by the API but no page shows it.

## Slots

| Day | Slots (30-minute break between each) |
| :--- | :--- |
| Midterm day | 08:30–10:30, 11:00–13:00, 13:30–15:30, 16:00–18:00 (2 hours each) |
| Finals day | 08:30–10:30 second-chance midterm, 11:00–14:00 final, 14:30–17:30 final, 18:00–20:00 second-chance midterm |

A final is always placed with the second-chance midterm of the same course on the same day: the 11:00 final with the 08:30 midterm, the 14:30 final with the 18:00 midterm. Exam days are Saturday to Thursday. No venue is recorded.

## Shared rules

- **One schedule per type per term:** a term has at most one Midterms and one Finals schedule. Each has its own versions and its own voting.
- **Courses:** only the published offerings of the term can be scheduled; HUMA courses have no midterm or final and are left out. So are CSEN 706, DMET 706 and DMET 602 (no exams), and CHEMp 102 (no midterm, and no final in a Winter term because it is given in another term). Every remaining course needs its exam before publishing.
- **Suggested schedule:** the Coordinator can fill every course that has no exam yet with a default place, then change it. Courses with a student in both never share a slot; courses of the same semester and major are kept apart and, where the period allows, on different days; the rest is spread evenly. Exams already placed stay.
- **Clashes:** a student registered (processed schedule) in two courses whose exams share a date and slot is a clash and blocks publishing.
- **Versions:** the draft version is published once, the final version once. Students and advisors see only the latest published version, labelled Draft version or Final version. Changes made after the draft version stay in the working copy until the final version.
- **Voting:** a switch with no dates. Off, on once, then closed for good (no second vote). One vote per student per schedule, changeable while voting is on. Only counts are shown to staff.
- **Submission dates:** when the term sets a date, publishing that version after it is blocked.
- **Notifications:** voting started, voting ended and the final schedule published go to every active student (also one with no registered courses), advisor, coordinator and administrator.

## Requirements

| Req | Depends on | As a | I should be able to | Rules |
| :--- | :--- | :--- | :--- | :--- |
| 156 | 16, 27 | Coordinator | create an exam schedule for the active academic term by choosing Midterms or Finals and its first and last exam date | A term has at most one Midterms and one Finals schedule. Exam dates are inside the term dates and fall Saturday to Thursday. The schedule starts as a working copy, visible only to the Coordinator and, read only, to the Administrator. Only the term's published offerings (Req. 22, 27) can be scheduled. |
| 157 | 156 | Coordinator | place each term course's midterm in a midterm slot on an exam day | Each course has exactly one midterm. Midterm slots are 2 hours with a 30-minute break: 08:30–10:30, 11:00–13:00, 13:30–15:30, 16:00–18:00. Several courses may share a slot when no student takes both. |
| 158 | 156 | Coordinator | place each term course's final in a final slot, with its second-chance midterm placed together with it | Final days have four fixed slots (see Slots). A final at 11:00 is paired with the 08:30 second-chance midterm, and a final at 14:30 with the 18:00 one, on the same day. The pair cannot be separated. |
| 159 | 157, 158 | Coordinator | move a course's exam to another slot, swap it with another course's exam, or clear it, in the working copy (on the page: remove and add) | A swap exchanges the two courses' slots. Moving or swapping a final moves its second-chance midterm with it. Changes made after the draft version is published stay in the working copy and are shown to students only when the final version is published. Every change is recorded (Req. 165). |
| 160 | 157, 158 | Coordinator | see automatic checks on the schedule before I publish it | Every term course has its exam(s) placed once. No student registered in two courses has two exams in the same slot; the check names the courses and the number of students affected. Registered students come from processed schedules (Req. 31, 32). Publishing is blocked until every check passes. |
| 161 | 160, 177 | Coordinator | publish the draft version of an exam schedule so students and advisors can view it | Allowed up to the draft submission date set for that term and exam type (Req. 177); blocked after it. Until published, nothing is visible to students or advisors. The draft version is published once. |
| 162 | 31, 32, 161 | Normal Student / Advising Student | view the published exam schedule of my registered courses | Shows each course's exam type, date, day and time, with Midterms and Finals as separate tabs. Second-chance midterms appear under Finals. Only the latest published version is shown, labelled Draft version or Final version, and never the working copy. Advising students see only courses of a processed schedule. |
| 163 | 161 | Advisor | view the published exam schedule and filter it by one of my advising students | Read only; published versions only. |
| 164 | 156 | Administrator | view every exam schedule exactly as the Coordinator sees it, including the working copy | Read only: no create, place, move, publish, voting or decision actions. |
| 165 | 156 | Coordinator / Administrator | view the automatically recorded history of all changes to exam schedules (API only: no page since the interface review) | Recorded: creation, each placement, move, swap and clear, each publish with its version number, voting turned on and off, and each decision. Each entry shows the course, exam type, previous and new date and slot, the staff member's full name, GUC email and role, and the date and time. Read only (like Req. 123). |
| 166 | 165 | Coordinator / Administrator | filter and search the exam schedule history by action, date range, course code or staff name | |
| 167 | 161 | Coordinator | turn voting on for a published exam schedule | A toggle with no start and end dates. Midterms and Finals have separate voting. Voting can be turned on only on a published draft version, and only once per exam type. Turning it on sends the notification in Req. 171. |
| 168 | 162, 167 | Normal Student / Advising Student | vote on which of my registered courses I want the exam moved to a different slot | One vote per student per exam type. Courses not marked mean keep the published time. Only the student's own registered courses of that schedule can be marked, and not a course shared between semesters (its offering is open to groups of more than one semester), because moving it would affect another semester's schedule. A swap icon on the exam marks it and becomes a check mark; pressing the check mark withdraws it. The vote can be changed or withdrawn while voting is on. Advisors cannot vote. |
| 169 | 168 | Normal Student / Advising Student | view my submitted vote and whether voting is on or closed | After voting is closed the vote is read only. |
| 170 | 167 | Coordinator | turn voting off | Turning it off closes voting for that exam type for good; it cannot be turned on again. Sends the notification in Req. 172. |
| 171 | 5, 167 | Normal Student / Advising Student / Advisor / Coordinator / Administrator | receive a notification when voting on an exam schedule starts | Sent to every active user of these roles, including students with no registered courses. States the exam type and the term. |
| 172 | 5, 170 | Normal Student / Advising Student / Advisor / Coordinator / Administrator | receive a notification when voting on an exam schedule ends | Same recipients. States the exam type and the term. |
| 173 | 170 | Coordinator / Administrator | view the voting results of an exam schedule | A bar graph of one semester at a time, with arrows to the other semesters: for each course, the percentage of its registered students who asked to move it. Courses shared between semesters are left out. Counts only; individual votes are never shown. Read only for the Administrator. |
| 174 | 173, 159 | Coordinator | decide for each course that received move requests to keep its exam or change it | The decision is made by moving the exam or leaving it (Req. 159, 160): publishing the final version records each voted course as changed or kept, and the history keeps it. There is no separate decision step on the page since the interface review (the API still accepts one, with a note). |
| 175 | 174, 160, 177 | Coordinator | publish the final version of an exam schedule | Allowed once voting is off (on the page only after a vote was held and closed, since the interface review; the API also accepts it when voting was never turned on), and up to the final submission date for that term and exam type (Req. 177); blocked after it. Students and advisors then see only the final version, with changed exams marked "Changed". A voted course with no recorded decision is recorded as kept, or changed when it was moved. |
| 176 | 5, 175 | Normal Student / Advising Student / Advisor / Coordinator / Administrator | receive a notification when the final exam schedule is published | Same recipients. States the exam type and the term. |
| 177 | 16 | Administrator | set, for each of the Midterms and Finals exam schedules of an academic term, the draft version submission date and the final version submission date | The four dates are optional and are set when creating or updating a term (Req. 16, 17 are not changed). They fall inside the term, and each is on or after the one before it: Midterms draft, Midterms final, Finals draft, Finals final. Without a date there is no deadline. |

Where it is in the system: [API](../api/exam_schedules.md), [client files](../file_details/client/exam_schedules.md), [server files](../file_details/server/exam_schedules.md).
