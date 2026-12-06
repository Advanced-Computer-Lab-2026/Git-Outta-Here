# Summer Term Requirements (129–148)

These requirements continue the numbering after 128, are also listed in `requirements.xlsx`, and describe the Summer term as the system behaves.

## Workflow

1. The **Administrator** creates a Summer term with its credit-hour limit, voting window, minimum votes, registration deadline and seat hold time.
2. The **Administrator** adds the term's course offerings and slots in Course Offerings. These offerings are the voting list.
3. **Advising Students** vote.
4. The **Administrator** publishes the qualified offerings with a minimum enrolment.
5. **Advising Students** register for courses and pay.
6. The **Coordinator** finalizes the offerings after the registration deadline.
7. The **Advisor** or **Coordinator** finalizes each paid student's Summer schedule.

## Shared rules

- **Allowed course:** the course belongs to the student's major (or to both majors), every prerequisite is completed, the student has not already passed it, and it is not the bachelor project. The recommended semester is not a restriction.
- **Price:** EGP 800 per credit hour, or EGP 1000 per credit hour when the student previously failed the course.
- **Groups:** students select courses only. The system seats them in a group that holds all the course's lecture, tutorial and lab slots.

## Requirements

| Req | Depends on | As a | I should be able to | Rules |
| :--- | :--- | :--- | :--- | :--- |
| 129 | 16, 17 | Administrator | configure a Summer term and its voting and registration settings | When the season is Summer, a second card under the term card holds: maximum Summer credit hours, voting start, voting deadline (date and time), minimum votes, registration deadline (date and time) and seat hold time in minutes (default 15). Voting must start before its deadline, registration must close after voting, and no later than the term end. The voting start cannot change once a vote exists; the voting settings cannot change once an offering is published. |
| 130 | 129, 22 | Administrator | set the voting list by adding the Summer term's course offerings | Every offering of the Summer term is a candidate course. Once voting starts, offerings can no longer be added to or removed from that term. There is no separate voting page. A graduation plan may use a course while it is on the voting list. |
| 131 | 130, 5 | Administrator / Coordinator | receive a notification when voting ends | The Administrator is asked to publish the winners and the Coordinator to review the results. Sent once. |
| 132 | 130 | Administrator / Coordinator | view the total votes of every candidate course after the voting deadline | Courses below the minimum votes are marked "Ineligible to Offer". Votes are anonymous: only totals are shown. |
| 133 | 132, 22, 27 | Administrator | publish the qualified Summer offerings with a minimum enrolment | Done in Course Offerings. Refused before the voting deadline, below the minimum votes, without a minimum enrolment that fits the group capacities, after the registration deadline, or when a group is missing a slot. An offering with registrations cannot be unpublished, deleted or set to cancelled by hand, and its slot times cannot change. |
| 134 | 133, 5 | Coordinator | receive a notification when the registration deadline passes | Sent once per term, asking to finalize the offerings. |
| 135 | 133, 102 | Coordinator | finalize the Summer offerings after the registration deadline | An offering with fewer paid students than its minimum enrolment is cancelled: seats, rooms and instructors are released, every paid amount is refunded to the student's wallet, unpaid and waiting registrations are cancelled, and the course is removed from any finalized Summer schedule. Others are confirmed. |
| 136 | 130 | Advising Student | cast, change or withdraw my vote for Summer courses | Only courses I am allowed to take are shown and accepted. A course counts once per student. Changes are refused before voting starts and after the deadline. |
| 137 | 136, 70, 76 | Advising Student | register for published Summer courses | Refused when a prerequisite is missing, the course was already passed, the registration deadline passed, no group has a free seat, no clash-free combination of groups exists, or the credit-hour limit would be exceeded. The system chooses the group and may move another of my not-yet-finalized Summer courses to another group to avoid a clash. |
| 138 | 137 | Advising Student | join the waiting list of a full course | First come, first served. A freed seat is held for the first waiting student who can take it, who is notified. The list closes at the registration deadline. |
| 139 | 137, 89, 91, 93 | Advising Student | pay my Summer tuition by wallet or card | Paid from the Payments page. Card payments use the same Stripe test checkout as extra hours; a card payment that completes after the seat was lost is credited to the wallet. An unpaid seat is released when its hold ends (never later than the registration deadline), and I can give it up earlier. |
| 140 | 139, 62 | Advisor / Coordinator | finalize the Summer schedule of a student who registered and paid | Done in Advising Schedules. The Advisor sees assigned students, the Coordinator all. The paid courses and their assigned slots become the student's Summer schedule; groups are not changed. The action is recorded in the schedule activity history and the student is notified. |
| 141 | 140, 31 | Advising Student | view my finalized Summer schedule | It is shown in Weekly Schedule while the Summer term is the active term. The Summer Courses page lists the registered courses and their slots at any time. |
| 142 | 137, 83 | Advising Student | send an "add summer course request" when a course would exceed the credit-hour limit | One course per request, sent to my Advisor. Not available on academic probation. No seat is held while it waits. |
| 143 | 142, 83, 87 | Advisor, then Coordinator | forward or decline the request, then approve or reject it | The Advisor forwards or declines; the Coordinator decides a forwarded request. An approval lets that course be taken above the limit, for that student and term only. It creates no separate charge: the student pays the normal Summer tuition. Undecided requests expire at the registration deadline. |
| 144 | 143, 5 | Advising Student | receive a notification when my request is approved or rejected | In-app. |
| 145 | 130, 5, 117 | Advising Student | be told when Summer voting opens, and be reminded before it closes | In-app and email when voting starts; a reminder 24 hours before the deadline (not sent for voting windows of 24 hours or less). |
| 146 | 133, 5, 117 | Advising Student | be told when Summer registration opens, and be reminded before it closes | In-app and email when the first offering of the term is published; a reminder 24 hours before the registration deadline. |
| 147 | 139, 5, 117 | Advising Student | be warned before an unpaid seat is released | In-app and email when a third of the hold time is left; a second notice when the seat is released. |
| 148 | 135, 5, 117, 102 | Advising Student | be told immediately when a course I registered for is cancelled | In-app and email, stating any amount refunded to the wallet. |
