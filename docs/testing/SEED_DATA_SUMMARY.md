# Seed Data Summary — University Advising System

This document is the complete reference for all data seeded by `server/seed/seed.js` from `server/seed/data/`. It covers every JSON fixture file, user credentials, student↔advisor mappings, Bachelor Project eligibility, financial/wallet records, graduation plans, exit exams, and probation test cases.

---

## 1. Seed Directory Layout

```
server/seed/
├── seed.js                        # MAIN seeding script (`npm run seed`)
├── data/                          # JSON fixtures consumed by seed.js
│   ├── academicTerm.json
│   ├── activityHistory.json
│   ├── administrator.json
│   ├── advisingSchedules.json
│   ├── advisingStudents.json
│   ├── advisors.json
│   ├── coordinator.json
│   ├── course.json
│   ├── courseOffering.json
│   ├── courseSlot.json
│   ├── exitExamRequests.json
│   ├── extraHours.json
│   ├── graduationPlans.json
│   ├── normalStudents.json
│   ├── notifications.json
│   ├── registeredStaff.json
│   ├── removalRequests.json
│   ├── advisorFeedback.json
│   ├── schedulingPreferences.json
│   ├── slotChangeRequests.json
│   ├── studentSchedules.json
│   ├── swapRequests.json
│   ├── transcripts.json
│   └── wallets.json
```

---

## 2. Active JSON Fixture Files (`server/seed/data/`)

| File | Model(s) Populated | Records | Purpose |
| :--- | :--- | :---: | :--- |
| `academicTerm.json` | `AcademicTerm` | 4 | `Winter 2026` (`ACTIVE`, dates relative to the day the seed runs: advising deadline +6 days, swap deadline +30 days), `Spring 2026` (`INACTIVE`), `Spring 2027` (`INACTIVE`), `Summer 2027` (`INACTIVE`, 26 Jun – 28 Aug 2027; credit limit 9, voting 1–15 May 2027, minimum 2 votes, registration until 20 Jun 2027, 15-minute seat hold) |
| `administrator.json` | `User` (`ADMINISTRATOR`) | 1 | Albus Dumbledore (`albus.dumbledore@guc.edu.eg`) |
| `officeHours.json` | `OfficeHourSlot`, `Meeting` | 14 times, 5 meetings (the Coordinator has 6 open times to pick from for Coordinator meetings) | Req. 149-155 demo data, dated from the seed run (section 6.9) |
| `coordinator.json` | `User` (`COORDINATOR`) | 1 | Minerva McGonagall (`minerva.mcgonagall@guc.edu.eg`) |
| `registeredStaff.json` | `RegisteredStaff` | 11 | Pre-registered GUC staff emails |
| `advisors.json` | `User` (`ADVISOR`) + `Advisor` | 7 | Academic advisors (6 active, `filius.flitwick@guc.edu.eg` is `INACTIVE`) |
| `advisingStudents.json` | `User` (`STUDENT`) + `Student` | 16 | Advising students (IDs in section 4) |
| `normalStudents.json` | `User` (`STUDENT`) + `Student` | 15 | Normal students (IDs in section 5; `hossam.medhat` is `INACTIVE`) |
| `course.json` | `Course` | 77 | Full MET (CS & DMET) course catalog + prerequisites. The 14 courses offered in Summer 2027 list `Summer` among their offering seasons. So that every remaining course of Youssef (`58-10005`) can go into Winter or Spring, `CSEN 1001`–`CSEN 1003`, `HUMA 1001`, `MNGT 601` and `SEM 1000` also list `Winter`, and `CSEN 901` and `CSEN 903` also list `Spring` |
| `courseOffering.json` | `CourseOffering` | 91 | Published & draft course offerings across terms. Winter 2026 has 49 offerings (46 published; `SM 101`, `DE 202` and `DE 404` are drafts). Summer 2027 has 16 unpublished offerings (its voting list), one group each: every math course (`MATH 103`, `203`, `301`, `401`, `501`), `CSEN 102`, `CSEN 202`, `CSEN 301`, `PHYS 101`, `PHYS 202`, `CSEN 903`, `CSEN 905`, `CSEN 907`, `CSEN 911`, `CSEN 1005` and `RPW 401`. Not every core course is in Summer: `CSEN 901` stays Winter only and `ELCT 301` has no offering in any term (Youssef's exit-exam course). Spring 2027 has 22 published offerings. 9 of them are `CSEN 202`, `CSEN 403`, `CSIS 402`, `CSEN 602`, `DMET 602` and `CSEN 1016` (two groups each), and `CSEN 907`, `CSEN 911` and `RPW 401` (one group each, so Youssef has Spring options). **Youssef's remaining courses:** every course he still needs except `ELCT 301` (his exit-exam course, offered in no term) has a published offering in Winter 2026 and Spring 2027. For this, Winter 2026 has 9 further published offerings (`CSEN 1001`–`1004`, `CSEN 906`, `CSEN 910`, `HUMA 1001`, `MNGT 601`, `SEM 1000`) and a published `RPW 401`, and Spring 2027 has 13 further ones (`CSEN 1001`–`1005`, `CSEN 901`, `CSEN 903`, `CSEN 905`, `CSEN 906`, `CSEN 910`, `HUMA 1001`, `MNGT 601`, `SEM 1000`). All are one group, open to CS (and DMET where the course allows) semesters 9 and 10. Includes 4 Spring 2026 demo offerings for duplicating into Spring 2027: `CSEN 604` is copied with a room conflict (`H1`, Saturday 08:15, with `CSEN 403`), `CSEN 909` (DMET semesters 9 and 10) is copied with an instructor conflict (`Dr. Karim Zaki`, Thursday 08:15, with `CSEN 1016`), and `CSIS 402` & `CSEN 602` are skipped because they already exist in Spring 2027. Winter 2026 humanities are offered to the semester of their chain only: `AS 102` and `DE 101` to CS/DMET semester 1, `CPS 402` and `DE 303` to semester 3 (the drafts `SM 101`/`DE 202` to semester 2 and `DE 404` to semester 4, and the published `RPW 401` to semester 4), so each published offering is in every group schedule of its cohort |
| `courseSlot.json` | `CourseSlot` | 327 | Lecture, tutorial, and lab slots (Saturday–Thursday, Slots 1–5). Every group has one slot per 2 contact hours of each type it offers (e.g. `MATH 103` 2 lectures + 2 tutorials, `PHYS 101` 2 lectures + 1 tutorial, German `DE 101`–`DE 404` 2 tutorials and no lecture). The Spring 2027 electives and `RPW 401` add 5 slots (rooms `H21`–`H23`, `C7.221`–`C7.222`). Youssef's Winter 2026 and Spring 2027 offerings add 40 slots (rooms `H51`–`H72`, `C8.6xx`, `C8.7xx LAB`); in the full Winter 2026 timetable of semesters 9–10 some of them share a time with one other senior course. Summer 2027 has 42 slots (rooms `H1`–`H14`, `C7.2xx`, `C7.3xx LAB`) where no course of the same semester overlaps. No room or instructor is double-booked. Two Winter 2026 slots are full: `DE 101` tutorial G1 (Thursday 10:00, 5/5) and `CSEN 102` lab G1 (Tuesday 10:00, 3/3) |
| `transcripts.json` | `AcademicRecord` | 16 students | Explicit per-student transcript histories (passed & failed courses), for advising students only; an advising student without an entry gets a generated history. Normal students are seeded without any academic record, so they have no transcript. Humanities follow their chain one term at a time (`AS 102` → `SM 101` → `CPS 402` → `RPW 401`), each after its prerequisite |
| `schedulingPreferences.json` | `SchedulingPreference` | 2 | Student scheduling preferences (Ahmed Ali & Sara Hassan) |
| `studentSchedules.json` | `ProcessedSchedule` + `ActivityLog` | 8 | Processed weekly schedules, each with its first history entry |
| `activityHistory.json` | `ActivityLog` | 2 | Ahmed Ali's reopening and second processing (version 2) |
| `advisingSchedules.json` | `DraftSchedule` (+ `ProcessedSchedule`, `ActivityLog`) | 11 | Advising schedules: 6 `Draft`, 3 `Ready for Student Review`, 2 `Processed` (section 6.4) |
| `slotChangeRequests.json` | `SlotChangeRequest` | 6 | 3 `Pending`, 1 `Approved`, 1 `Rejected`, 1 `Withdrawn` (section 6.7) |
| `removalRequests.json` | `MandatoryCourseRemovalRequest` | 6 | 2 `PENDING`, 3 `APPROVED`, 1 `REJECTED` (section 6.7) |
| `advisorFeedback.json` | `AdvisorRating`, `AdvisorFeedback`, `CoordinatorMeeting` | 42 / 15 / 26 | Ratings for Spring and Winter 2026, problem reports and meetings (section 6.8) |
| `swapRequests.json` | `SwapRequest` | 5 | 3 `Open`, 1 `Completed`, 1 `Withdrawn` (section 6.7) |
| `notifications.json` | `Notification` | 15 | Demo notifications (3 each, mixed read/unread) for the student Rana, advising student Ahmed, advisor Mina, the coordinator and the administrator |
| `wallets.json` | `Wallet` + `WalletTransaction` | 16 | Active wallets for all 16 advising students with 4 transactions in total. Sara Hassan holds `3,000 EGP` and Dina Hatem `3,200 EGP`; the others are at `0 EGP` |
| `extraHours.json` | `ExtraHoursRequest` + `Payment` + `DeferredCharge` | 15 | Requests in every status and settlement state, with 5 payments and 2 deferred charges (section 6.3) |
| `graduationPlans.json` | `GraduationPlan` | 3 | One `ACCEPTED`, one `SUBMITTED`, one `DRAFT` (section 6.2) |
| `exitExamRequests.json` | `ExitExamRequest` | 4 | 2 `PENDING`, 1 `APPROVED`, 1 `REJECTED`, all for `ELCT 301` (section 6.2) |

---

## 3. Staff & Advisor Credentials

### 3.1 Administrator & Coordinator

| Role | Full Name | Email | Password |
| :--- | :--- | :--- | :--- |
| `ADMINISTRATOR` | Albus Dumbledore | `albus.dumbledore@guc.edu.eg` | `admin123` |
| `COORDINATOR` | Minerva McGonagall | `minerva.mcgonagall@guc.edu.eg` | `cordin123` |

### 3.2 Academic Advisors (`advisors.json`)

| Advisor Name | Email | Password | Assigned Advising Students |
| :--- | :--- | :--- | :--- |
| **Mina Abdelmassih** | `mina.abdelmassih@guc.edu.eg` | `Advisor@123` | Ahmed Ali (`67-10001`), Salma Ahmed (`64-10003`), Youssef Ayman (`58-10005`), Marwan Tamer (`58-10011`), Seif Amr (`61-10100`), Fares Medhat (`58-10101`) |
| **Mariam Fahmy** | `mariam.fahmy@guc.edu.eg` | `Advisor@123` | Sara Hassan (`67-10002`), Mariam Alaa (`70-10006`) |
| **Kirollos Emad** | `kirollos.emad@guc.edu.eg` | `Advisor@123` | Nour Essam (`61-10004`), Layla Fouad (`64-10008`) |
| **Youssef El-Sherbiny** | `youssef.elsherbiny@guc.edu.eg` | `Advisor@123` | Hesham Sameh (`61-10009`), Adham Ehab (`58-10102`), Omar Samy (`67-10103`) |
| **Nourhan Ahmed** | `nourhan.ahmed@guc.edu.eg` | `Advisor@123` | Hazem Magdy (`67-10007`), Dina Hatem (`58-10010`), Nadine Karim (`61-10104`) |
| **Filius Flitwick** | `filius.flitwick@guc.edu.eg` | `Advisor@123` | None (`INACTIVE` account). Former advisor of Adham Ehab and Omar Samy in the advisor feedback data |

---

## 4. Advising Students Master Table (`advisingStudents.json`)

All advising students use password **`Password123!`** and have a wallet in `wallets.json` (see 6.3 for balances). **Workflow Status** is the status after the seed has run (`seed.js` derives it from the schedules and requests).

| # | Student ID | Full Name | Email | Sem | Major | GPA | Standing | Advisor | Bachelor (`BACH801`) Eligible? | Workflow Status |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| **1** | `67-10001` | **Ahmed Mohamed Ali** | `ahmed.ali@student.guc.edu.eg` | 3 | CS | 2.02 | `GOOD_ACADEMIC_STANDING` | **Mina Abdelmassih** | ❌ No *(Sem 3; English and Sem 1–6 courses missing)* | `Processed` |
| **2** | `67-10002` | **Sara Hassan Ibrahim** | `sara.hassan@student.guc.edu.eg` | 3 | DMET | 3.85 | `PROBATION` | **Mariam Fahmy** | ❌ No *(Sem 3; English and Sem 1–6 courses missing)* | `Draft` |
| **3** | `64-10003` | **Salma Ahmed** | `salma.elghroury@student.guc.edu.eg` | 5 | CS | 3.70 | `PROBATION` | **Mina Abdelmassih** | ❌ No *(Sem 5; English and Sem 5–6 courses missing)* | `Not Started` |
| **4** | `61-10004` | **Nour Essam El-Din** | `nour.essam@student.guc.edu.eg` | 7 | DMET | 3.10 | `GOOD_ACADEMIC_STANDING` | **Kirollos Emad** | ✅ **YES** | `Not Started` |
| **5** | `58-10005` | **Youssef Ayman Mansour** | `youssef.ayman@student.guc.edu.eg` | 9 | CS | 3.75 | `PROBATION` | **Mina Abdelmassih** | ❌ No *(`RPW 401` missing; project already completed)* | `Not Started` |
| **6** | `70-10006` | **Mariam Alaa El-Gohary** | `mariam.alaa@student.guc.edu.eg` | 1 | DMET | 3.40 | `GOOD_ACADEMIC_STANDING` | **Mariam Fahmy** | ❌ No *(Sem 1; nothing attempted yet)* | `Draft` |
| **7** | `67-10007` | **Hazem Magdy Kassem** | `hazem.magdy@student.guc.edu.eg` | 3 | CS | 3.90 | `PROBATION` | **Nourhan Ahmed** | ❌ No *(Sem 3; English and Sem 1–6 courses missing)* | `Pending Approval` |
| **8** | `64-10008` | **Layla Fouad Zahran** | `layla.fouad@student.guc.edu.eg` | 5 | DMET | 2.80 | `GOOD_ACADEMIC_STANDING` | **Kirollos Emad** | ❌ No *(Sem 5; English and Sem 5–6 courses missing)* | `Draft` |
| **9** | `61-10009` | **Hesham Sameh Darwish** | `hesham.sameh@student.guc.edu.eg` | 7 | CS | 3.55 | `GOOD_ACADEMIC_STANDING` | **Youssef El-Sherbiny** | ❌ No *(English course missing)* | `Processed` |
| **10** | `58-10010` | **Dina Hatem Shawky** | `dina.hatem@student.guc.edu.eg` | 9 | DMET | 3.65 | `GOOD_ACADEMIC_STANDING` | **Nourhan Ahmed** | ✅ **YES** | `Pending Approval` |
| **11** | `58-10011` | **Marwan Tamer Radwan** | `marwan.tamer@student.guc.edu.eg` | 9 | CS | 3.20 | `GOOD_ACADEMIC_STANDING` | **Mina Abdelmassih** | ✅ **YES** | `Processed` |
| **12** | `61-10100` | **Seif Amr El-Kady** | `seif.amr@student.guc.edu.eg` | 7 | CS | 3.50 | `GOOD_ACADEMIC_STANDING` | **Mina Abdelmassih** | ✅ **YES** | `Ready for Student Review` |
| **13** | `58-10101` | **Fares Medhat Rostom** | `fares.medhat@student.guc.edu.eg` | 9 | CS | 2.85 | `GOOD_ACADEMIC_STANDING` | **Mina Abdelmassih** | ❌ No *(3 failed courses: `MATH 301`, `CSEN 501`, `CSEN 502`)* | `Pending Approval` |
| **14** | `58-10102` | **Adham Ehab Ghoneim** | `adham.ehab@student.guc.edu.eg` | 9 | CS | 3.10 | `GOOD_ACADEMIC_STANDING` | **Youssef El-Sherbiny** | ✅ **YES** | `Pending Approval` |
| **15** | `67-10103` | **Omar Samy Fouad** | `omar.samy@student.guc.edu.eg` | 3 | CS | 3.69 | `GOOD_ACADEMIC_STANDING` | **Youssef El-Sherbiny** | ❌ No *(Sem 3; English and Sem 1–6 courses missing)* | `Change Request Pending` |
| **16** | `61-10104` | **Nadine Karim Salem** | `nadine.karim@student.guc.edu.eg` | 7 | DMET | 3.80 | `PROBATION` | **Nourhan Ahmed** | ❌ No *(one Sem 1–6 course and one English course missing)* | `Change Request Pending` |

---

## 5. Normal Students Table (`normalStudents.json`)

All normal students use password **`Password123!`** and have `advisor: null`. Students with a `Group` have a processed Winter 2026 schedule, except the inactive account. **Workflow Status** is the status after the seed has run.

| # | Student ID | Full Name | Email | Sem | Major | Group | GPA | Standing | Workflow Status |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **1** | `70-20001` | **Nadia Hassan Saleh** | `nadia.hassan@student.guc.edu.eg` | 1 | CS | 1 | 1.70 | `GOOD_ACADEMIC_STANDING` | `Swap Request Open` |
| **2** | `67-20002` | **Ali Youssef Nasser** | `ali.youssef@student.guc.edu.eg` | 3 | DMET | 1 | 1.80 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` |
| **3** | `67-20003` | **Rania Mostafa Ibrahim** | `rania.mostafa@student.guc.edu.eg` | 3 | CS | — | 2.40 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") |
| **4** | `70-20004` | **Tarek Samir Ali** | `tarek.samir@student.guc.edu.eg` | 1 | DMET | — | 2.50 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") |
| **5** | `67-20005` | **Lina Adel Farouk** | `lina.adel@student.guc.edu.eg` | 3 | CS | — | 1.30 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") |
| **6** | `70-20006` | **Mahmoud Hassan Ezzat** | `mahmoud.hassan@student.guc.edu.eg` | 1 | DMET | — | 2.00 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") |
| **7** | `67-20007` | **Salma Khaled Ramadan** | `salma.khaled@student.guc.edu.eg` | 3 | CS | — | 1.50 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") |
| **8** | `70-20008` | **Yasmin Wael Nabil** | `yasmin.wael@student.guc.edu.eg` | 1 | DMET | — | 2.20 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") |
| **9** | `61-20009` | **Omar Reda Ibrahim** | `omar.reda@student.guc.edu.eg` | 7 | CS | 2 | 1.90 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` |
| **10** | `70-20010` | **Heba Mohamed Tarek** | `heba.mohamed@student.guc.edu.eg` | 1 | DMET | — | 2.10 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") |
| **11** | `70-20011` | **Ziad Ashraf Mahmoud** | `ziad.ashraf@student.guc.edu.eg` | 1 | CS | 1 | 2.10 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` |
| **12** | `70-20012` | **Mona Sherif Kamal** | `mona.sherif@student.guc.edu.eg` | 1 | CS | 2 | 1.40 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` |
| **13** | `70-20013` | **Kareem Hany Fathy** | `kareem.hany@student.guc.edu.eg` | 1 | CS | 3 | 2.30 | `GOOD_ACADEMIC_STANDING` | `Swap Request Open` |
| **14** | `61-13007` | **Rana Walid Abdelrazek** | `rana.abdelrazek@student.guc.edu.eg` | 7 | CS | 1 | 0.70 | `GOOD_ACADEMIC_STANDING` | `Swap Request Open` |
| **15** | `67-20014` | **Hossam Medhat Anwar** | `hossam.medhat@student.guc.edu.eg` | 3 | CS | 3 | 1.70 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") |

---

## 6. Feature-by-Feature Testing & Demo Guide

### 6.1 Probation & Consecutive Probation Warning Email (Req 118)
- **Primary Test Student:** **Salma Ahmed** (`64-10003`, `salma.elghroury@student.guc.edu.eg`, GPA `3.70`, `PROBATION`, Advisor: **Mina Abdelmassih**).
- **Seeded History (`academicStandingHistory`):**
  - `Winter 2025` (`termOrdinal: 6077`, `standing: "PROBATION"`, `gpa: 3.7`)
  - `Summer 2026` (`termOrdinal: 6079`, `standing: "PROBATION"`, `gpa: 3.7`)
- **How It Works:**
  1. **Automatic Server Boot Scheduler:** 30 seconds after the server starts, `probationService.runDueEvaluations()` evaluates the finished term `Spring 2026` (`termOrdinal: 6078`). Combined with `Winter 2025` (`6077`), Salma reaches **2 consecutive semesters on probation (`streak = 2`)** and automatically receives the `PROBATION_WARNING` email to `salma.elghroury@student.guc.edu.eg` and an in-app notification.
  2. **Manual API Trigger:** Calling `POST /api/probation/evaluate` (which defaults to active term `Winter 2026`, `termOrdinal: 6080`) combines with `Summer 2026` (`6079`) to also trigger the warning email and in-app notification.
  3. **Repeating the demo:** run `npm run seed` again to restore Salma's history and clear the evaluation.

### 6.2 Graduation Plans & Exit Exam Requests (Reqs 103–115)
- **Seeded plans (`graduationPlans.json`):**

  | Student | Status | Advisor | What it shows |
  | :--- | :--- | :--- | :--- |
  | Marwan Tamer (`58-10011`) | `ACCEPTED` | Mina Abdelmassih | Accepted plan with the coordinator's note (Reqs 110–114) |
  | Hesham Sameh (`61-10009`) | `SUBMITTED` | Youssef El-Sherbiny | A plan waiting for the coordinator's decision (Req 113) |
  | Dina Hatem (`58-10010`) | `DRAFT` | Nourhan Ahmed | A private draft the advisor can edit, delete or submit (Reqs 104–107) |

- **Seeded exit-exam requests (`exitExamRequests.json`, all `ELCT 301`):** Marwan `APPROVED`, Dina one `REJECTED` and one `PENDING`, Seif Amr (`61-10100`) `PENDING`.
- **Left empty for a live demo:** Youssef Ayman Mansour (`58-10005`, `youssef.ayman@student.guc.edu.eg`, Sem 9 CS, probation, advisor **Mina Abdelmassih**) has no plan and no exit-exam request.
- **Youssef's remaining core courses:** `ELCT 301` Electric Circuits I (6 credits, `FAILED`, his single failed course, offered in no term), `CSEN 901`, `CSEN 903`, `CSEN 1001`, `CSEN 1002` and `CSEN 1003` (4 credits each). A submitted plan must also give him exactly four electives, and he has passed none. His limit is 18 credit hours per term.
- **German finished:** Youssef and Marwan passed `DE 101`–`DE 404`, so German never shows in their remaining courses.
- **Current courses:** Youssef has no processed schedule, so the plan page's Current courses table shows its empty state.
- **Step-by-step flow on Youssef (the API calls behind these steps were checked on a seeded test database):**
  1. **Advisor (`mina.abdelmassih@guc.edu.eg`):** create a plan with `CSEN 901`, `903`, `1001`, `1002` in `Winter 2026`; `CSEN 1003`, `905`, `906`, `910` in `Spring 2027`; `CSEN 907` in `Summer 2027`, then **Save Draft** (Reqs 103, 104, 106; Req 105 deletes a draft with the trash icon in the plans list). Submitting now is blocked because `ELCT 301` is not covered.
  2. **Advisor:** open **Exit Exam Requests**, **New Request**, select Youssef and `ELCT 301`, enter a reason and submit (Req 108).
  3. **Coordinator (`minerva.mcgonagall@guc.edu.eg`):** **Approve** the request with a response note (Req 109).
  4. **Student (`youssef.ayman@student.guc.edu.eg`):** view the approved exit exam and the note (Req 115).
  5. **Advisor:** open the draft and **Save & Submit** (Req 107).
  6. **Coordinator:** view, filter and search the plan (Reqs 110–112), then **Accept** or **Reject** it with a note (Req 113).
  7. **Student:** view the accepted plan (Req 114).

### 6.3 Extra Credit Hours, Wallets & Financial Records (Reqs 83–102, 127)
- **Wallets (`wallets.json`):** every advising student has an active `Wallet`. A wallet only gains money from a coordinator refund (Req 102). Sara Hassan holds `3,000 EGP` and Dina Hatem `3,200 EGP`; the others are at `0 EGP`. A transaction's `relatedRequest` may be a 24-character request id (stored as an ObjectId) and its date may be given as `date` (ISO) instead of `daysAgo`.
- **Seeded requests (`extraHours.json`, 15):**

  | Request | Student | Term | Course | Cost (EGP) | Status / settlement |
  | :---: | :--- | :--- | :--- | ---: | :--- |
  | `…313` | Sara Hassan | `Spring 2026` | `EDPT 201` | 3,000 | `CANCELLED` / `Refunded` |
  | `…504` | Marwan Tamer | `Winter 2026` | `CSEN 1005` | 3,200 | `APPROVED` / `Paid` |
  | `…505` | Marwan Tamer | `Winter 2026` | `CSEN 1016` | 3,200 | `APPROVED` / `Deferred to Next Installment` |
  | `…501` | Hesham Sameh | `Winter 2026` | `RPW 401` | 1,600 | `CANCELLED` / `Refunded` |
  | `…502` | Hesham Sameh | `Winter 2026` | `RPW 401` | 1,600 | `APPROVED` / `Paid` |
  | `…503` | Dina Hatem | `Winter 2026` | `CSEN 1016` | 3,200 | `CANCELLED` / `Refunded` |
  | `…506` | Dina Hatem | `Winter 2026` | `CSEN 907` | 3,200 | `APPROVED` / `Awaiting Payment Choice` |
  | `…507` | Dina Hatem | `Winter 2026` | `HUMA 1001` | 3,200 | `PENDING` |
  | `…508` | Dina Hatem | `Winter 2026` | `MNGT 601` | 1,600 | `PENDING` |
  | `…509` | Dina Hatem | `Winter 2026` | `CSEN 1005` | 3,200 | `REJECTED` |
  | `…510` | Adham Ehab | `Winter 2026` | `MATH 501` | 4,000 | `APPROVED` / `Awaiting Payment Choice` |
  | `…511` | Adham Ehab | `Winter 2026` | `CSEN 905` | 3,200 | `APPROVED` / `Failed` |
  | `…512` | Adham Ehab | `Winter 2026` | `MNGT 601` | 1,600 | `PENDING` |
  | `…513` | Adham Ehab | `Winter 2026` | `CSEN 1005` | 3,200 | `WITHDRAWN` |
  | `…514` | Adham Ehab | `Winter 2026` | `CSEN 907` | 3,200 | `CANCELLED` / `Cancelled` |

- **Payments:** 5 receipts (2 `COMPLETED`: Marwan by gateway, Hesham by wallet; 3 `REFUNDED`: Sara, Hesham, Dina). **Deferred charges:** Marwan `OUTSTANDING` (`DEF-INST-58-10011-00505`) and Adham `CANCELLED` (`DEF-INST-58-10102-00514`).
- **Sara's refunded request (`…313`, `Spring 2026`):** she failed `EDPT 201`, so her advisor requested it as an overload. Approved 10 Feb 2026, paid by sandbox card 11 Feb 2026 (`PAY-GATEWAY-67-10002-0313`), cancelled on 12 Mar 2026 because she was placed on academic probation, and refunded to her wallet.
- **Hand tests:**
  - **Sufficient balance (Reqs 90–91):** Dina has `CSEN 907` (`3,200`) awaiting payment and a `3,200` wallet.
  - **Insufficient balance and gateway (Reqs 91–93):** Adham has `MATH 501` (`4,000`) awaiting payment with an empty wallet, and `CSEN 905` (`3,200`) with a failed gateway payment to retry. Sandbox card `4242 4242 4242 4242` succeeds and `4000 0000 0000 0002` is declined.
  - **Refund view (Reqs 89, 94):** Sara's Transactions tab shows the refund. She is on probation, so the server rejects a new extra-hours request for her.

### 6.4 Advising Schedules (Reqs 71–82)

| Schedule state | Students |
| :--- | :--- |
| No schedule | Salma Ahmed, Nour Essam, Youssef Ayman |
| `Draft` | Sara Hassan, Mariam Alaa, Hazem Magdy, Layla Fouad, Fares Medhat, Adham Ehab, Dina Hatem |
| `Ready for Student Review` | Omar Samy, Nadine Karim, Seif Amr |
| `Processed` | Ahmed Ali, Marwan Tamer, Hesham Sameh |

A student's workflow status can differ from the schedule state while a request is open (section 4).

- **Incomplete draft with unresolved mandatory courses (Req 79):** Sara Hassan (`67-10002`, Sem 3 DMET, advisor **Mariam Fahmy**) has `EDPT 201`, `CHEMt 102` and `MATH 301`; one `MATH 301` tutorial is still missing. The draft is stored as saved by her advisor (`savedCopy`), so the administrator sees it read-only (Req. 31). Its slots are linked to `CourseSlot` records and counted in `assignedCount`. `PHYSp 301`, `PHYSt 301`, `CSEN 301`, `MNGT 601`, `CPS 402` and `DE 101` are unresolved mandatory courses, which *Mark Ready for Review* reports.
- **Processed schedule:** Ahmed Ali (`67-10001`, Sem 3 CS) has `EDPT 201`, `MATH 301`, `CSEN 301`, `PHYSt 301` and `PHYSp 301`, with Monday and Thursday free.

### 6.5 Student Scheduling Preferences (`schedulingPreferences.json` — Reqs 44–48, 74)
- **1. Ahmed Mohamed Ali** (`67-10001`, `ahmed.ali@student.guc.edu.eg`):
  - **Preferred Days Off:** `Saturday`, `Thursday` | **Preferred Days to Attend:** `Sunday`, `Monday`, `Tuesday` | **Avoided Days:** `Wednesday`
  - **Preferred Time Slots:** `Slot 1`, `Slot 2` | **Avoided Time Slots:** `Slot 4`, `Slot 5` | **Preferred Groups:** `null`
  - **Notes:** *"I commute from very far away."*
- **2. Sara Hassan Ibrahim** (`67-10002`, `sara.hassan@student.guc.edu.eg`):
  - **Preferred Days Off:** `Thursday` | **Preferred Days to Attend:** `Saturday`, `Sunday`, `Monday` | **Avoided Days:** `Tuesday`
  - **Preferred Time Slots:** `Slot 3`, `Slot 4` | **Avoided Time Slots:** `Slot 1` | **Preferred Groups:** `null`
  - **Notes:** *"I work part time in the mornings."*

### 6.6 Standard Schedule Templates (`ScheduleTemplate` — Reqs 28–43)
Seeded in `seed.js` for Normal Student group assignment and group schedule swaps (`Winter 2026`):
1. **`CS` · Semester `1` · Group `1`:** 18 slots, every published semester-1 course in group 1 (`DE 101` 2 tutorials, `AS 102`, `CSEN 102`, `MATH 103` 2 lectures + 2 tutorials, `CHEMt 102`, `CHEMp 102`, `PHYS 101` 2 lectures, `EDPT 201`)
2. **`CS` · Semester `1` · Group `2`:** 18 slots, every published semester-1 course in group 2 (`DE 101` 2 tutorials, `AS 102`, `CSEN 102`, `MATH 103` 2 lectures + 2 tutorials, `CHEMt 102`, `CHEMp 102`, `PHYS 101` 2 lectures, `EDPT 201`)
3. **`CS` · Semester `1` · Group `3`:** 18 slots, every published semester-1 course in group 3 (`DE 101` 2 tutorials, `AS 102`, `CSEN 102`, `MATH 103` 2 lectures + 2 tutorials, `CHEMt 102`, `CHEMp 102`, `PHYS 101` 2 lectures, `EDPT 201`)
4. **`CS` · Semester `7` · Group `1`:** 13 slots (`DMET 502`, `CSEN 701`, `CSEN 702`, `CSEN 703`, `CSEN 704`)
5. **`CS` · Semester `7` · Group `2`:** 13 slots
6. **`DMET` · Semester `3` · Group `1`:** 14 slots (`MATH 301`, `CSEN 301`, `PHYSt 301`, `PHYSp 301`, `CPS 402`, `DE 303` 2 tutorials)

---

### 6.7 Swaps, Requests & History

| Feature | Seeded records |
| :--- | :--- |
| **Swaps (Reqs 34–39)** | Open: Rana, Nadia and Kareem, each wanting group 2. Completed: Mona. Withdrawn: Ziad |
| **Swap matching** | Omar Reda (group 2, same courses as Rana) can take Rana's request. Mona (group 2, same courses as Nadia and Kareem) can take theirs. Ali Youssef's course set matches no open request |
| **Slot changes (Reqs 40–48)** | Pending: Omar Samy (`MATH 301` and `CSEN 301` tutorials), Nadine (`DE 101`). Seif: `CSEN 703` approved, `CSEN 701` rejected, `DE 101` withdrawn |
| **Mandatory-course removals (Reqs 64–69)** | Pending: Hazem (`CPS 402`), Fares (`MNGT 601`). Approved: Fares (`CSEN 501`, `502`, `903`). Rejected: Layla (`DE 101`) |
| **Schedule history (Reqs 122–126)** | 12 entries: 11 `PROCESSED` and 1 `REOPENED`. 8 by the coordinator on 1 Sep 2026; 2 on Ahmed Ali by Mina (20 and 22 Sep 2026); Marwan (by Mina) and Hesham (by Youssef El-Sherbiny) two days before the seed run |

### 6.8 Advisor Ratings, Reports and Meetings (`advisorFeedback.json` — Reqs 158–165)

| Feature | Seeded records |
| :--- | :--- |
| **Ratings (Req 158)** | 50 ratings, most with an anonymous comment (13 comments per term). Spring 2026: every advisor has 3 or 4. Winter 2026: every advisor has 3 or 4 except Youssef El-Sherbiny (2), so the fewer-than-3 rule shows on one row only. A rating with an `advisor` email is about a former advisor (Filius Flitwick has no current students). Ahmed Ali, Fares Medhat, Omar Samy and Adham Ehab have not rated their advisor for Winter 2026, so they can submit one |
| **Dashboard (Reqs 162–164)** | Winter 2026: Nourhan (overall 2.8, responsiveness 2.3), Kirollos (clarity 2.0) and Filius (responsiveness 2.3) are Needs attention; the others are OK. Spring 2026: Nourhan, Kirollos, Filius and Mariam Fahmy were Needs attention, which is why they had Spring meetings. The graph shows both terms |
| **Workload (Req 163)** | Every Winter 2026 advising schedule gets the date it was first sent for review (3 to 9 days after the advisor was assigned), so Days to send has a value for every advisor with students. Only Filius (no students) shows dashes. Spring 2026 has no advising schedules, so its Days to send column is empty |
| **Reports (Reqs 159–160)** | 15 problem reports, no positive feedback, at least one on every advisor. Ahmed Ali has 4 (Spring and Winter 2026, all reviewed) so the student Reports tab shows a full table. Only Dina's (Nourhan) and Hesham's (Youssef) are not reviewed, so no advisor gets the 2-unreviewed flag |
| **Reopened schedules (Req 163)** | `reopenedSchedules` in advisorFeedback.json: two of Mina's schedules (Marwan, Seif) reopened in Winter 2026, so Mina is flagged Many schedules reopened; Mina and Youssef are also flagged Many slot change requests from the slot change seed. |
| **Meetings (Reqs 160–161)** | 26 meetings. Request dates (`createdAt`, shown as Requested on) are 6 days before a booked meeting, or 2 to 6 days ago for one still waiting for a time. Each has a general reason written as the Coordinator would (no dates, course codes or details that could point to a student); it is also the reason of the booked office hour meeting. Four completed Report meetings have follow-up actions the Coordinator gave (for example "Email your advising students to correct the transfer credit advice you gave"), shown in the Meeting record: Completed, Under Review and Open. Three Scheduled meetings (1, 7 and 8 Dec 2026, Kirollos Emad, Dina Hatem and Filius Flitwick) have passed with no outcome, so Record outcome shows on Office Hours, Report Meetings. The Coordinator asks for a meeting and the person picks one of the Coordinator's open office hour times, so every Scheduled or Completed meeting is also seeded as a booked office hour meeting with the Coordinator (B3.105, 30 minutes; completed ones marked Attended). Mina Abdelmassih has 5 (advisor Coordinator Meetings page): 17 Dec (online, scheduled, about Ahmed's report), one waiting for a time, and 30 Apr, 15 Oct and 28 Oct completed. Ahmed Ali has 5 (student Coordinator Meetings page): 15 Dec (online, scheduled), one waiting for a time, and 24 Mar, 28 Apr and 26 Oct completed with outcomes. Waiting for a time: Hazem, Youssef about Hesham's report, Nourhan, Ahmed and Mina. Scheduled: Fares about his report (16 Dec, online), Kirollos (1 Dec, waiting for its outcome), Ahmed (15 Dec) and Mina (17 Dec). Completed with outcomes: Mina (15 Oct), Nour Essam (5 Nov), Mariam (30 Nov), Filius (2 Dec), Youssef (20 May) and Nourhan (10 May) |
| **Result per reason (Reqs 160, 165)** | Spring 2026 advisor meetings record the low scores at the time; Winter 2026 ratings (or the next term's report count) are the after value. Nourhan (10 May): overall 2.3 to 2.8 and responsiveness 1.7 to 2.3, both Improved. Kirollos (12 May): overall 2.6 to 3.2 Improved, clarity 2.3 to 2.0 Worse. Filius (18 May): overall 2.9 to 3.1 and helpfulness 2.3 to 3.3 Improved, responsiveness 2.3 to 2.3 No change. Mariam Fahmy (25 May): attitude 2.3 to 4.5 Improved. Youssef (20 May): reports not reviewed 2 to 1 Improved. Nourhan (25 Nov, Winter 2026): Not compared yet, until Spring 2027 has 3 or more ratings. The seed saves these results at the end (evaluateImprovements), so the Result column on the Meetings page is filled right away. Winter 2026 Needs attention: Nourhan, Kirollos (clarity) and Filius (responsiveness) |

---

### 6.8 Summer Term (Reqs 129–148)
`Summer 2027` is seeded with its settings (section 2) and a voting list of 16 unpublished offerings with slots, so the administrator can move the voting dates straight away. Graduation plans may already use these courses. Nothing can be registered before voting closes. Wallet payments need a balance (section 6.3); card payments need `STRIPE_SECRET_KEY`.
1. **Administrator:** edit `Summer 2027`, move voting so that it is open now, set a small minimum number of votes (**Save**).
2. **Advising students:** vote on **Summer Voting**.
3. **Administrator:** move the voting deadline to the past, then publish courses with enough votes and a minimum enrolment in **Course Offerings**.
4. **Students:** register on **Summer Courses** and pay on **Payments** within the seat hold time.
5. **Administrator:** move the registration deadline to the past. **Coordinator:** **Summer Finalization**, then **Advising Schedules** (or the advisor) to finalize paid schedules.
6. **Administrator:** move the term dates so that today is inside the Summer term; the Weekly Schedule then shows the Summer schedule.

Timed notices and seat releases run every minute while the server is running.

### 6.9 Office Hours and Meetings (Reqs 149–155)
All dates count from the day the seed runs (a Friday moves one day further from today). Everything is in person, because an online time needs a connected Google Calendar. No notifications are seeded.

| Host | Open times | Meetings |
| :--- | :--- | :--- |
| `mina.abdelmassih@guc.edu.eg` (C7.201) | +3, +4 and +10 days | with `ahmed.ali`: one upcoming (+5), one past **Attended** with notes and three follow-ups (-7), one past **No-show** (-14) |
| `minerva.mcgonagall@guc.edu.eg` (B3.105) | +2, +3, +6, +7, +9 and +13 days (also the times advisors and students pick from for Coordinator meetings) | with advisor `mina.abdelmassih`: one upcoming (+8), one past **Attended** with notes and two follow-ups (-6) |

---

## 7. Changes made for the test work

| ID | Change |
| :--- | :--- |
| S1 | The `Winter 2026` term dates are computed from the day the seed runs, so advising, preference and swap actions are open for hand testing |
| S2 | Inactive accounts added: student `hossam.medhat@student.guc.edu.eg` (`67-20014`) and advisor `filius.flitwick@guc.edu.eg`, password `Password123!` / `Advisor@123` |
| S3 | `advisingReason` uses the Req 59 wording (`Probation`, `More than two failed courses in a season`, `Unattended courses`, `Transfer from another major/university`). "Undeclared major" cannot be seeded because `Student.major` is required |
| S4 | Advising student `67-10103` Omar Samy Fouad, semester 3, GPA 3.69 (not probation), advisor Youssef El-Sherbiny, `omar.samy@student.guc.edu.eg` |
| S5 | Advising student `61-10104` Nadine Karim Salem, semester 7, GPA 3.80, `PROBATION`, advisor Nourhan Ahmed, `nadine.karim@student.guc.edu.eg` |

Both students added in S4 and S5 use password `Password123!`.

### Workflow statuses in the seed

Normal students without a schedule have **no status** (`null`, shown as "—"). The other statuses follow from the seeded schedules and requests (sections 4 and 5). All values come from `server/constants/statuses.js`.

### Counts used by the tests

16 advising students, 15 normal students, 6 advisor accounts, 1 coordinator, 1 administrator, 77 courses (10 electives). A test that needs to start without some seeded records removes them first: `clearSchedules` and `clearSwapRequests` in `testing/helpers/factories.js`, or a `deleteMany` in the test file's setup. Other states are built with the same factories.
