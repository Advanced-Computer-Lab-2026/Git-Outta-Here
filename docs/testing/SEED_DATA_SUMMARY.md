# Seed Data Summary — University Advising System

This document is the complete reference for all data seeded by `server/seed/seed.js` from `server/seed/data/`. It covers every JSON fixture file, user credentials, student↔advisor mappings, Bachelor Project eligibility, financial/wallet records, graduation plans, exit exams, and probation test cases.

---

## 1. Seed Directory Layout

```
server/seed/
├── seed.js                        # MAIN seeding script (`npm run seed`)
├── data/                          # JSON fixtures consumed by seed.js
│   ├── academicTerm.json
│   ├── administrator.json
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
│   ├── schedulingPreferences.json
│   ├── studentSchedules.json
│   ├── transcripts.json
│   └── wallets.json
```

---

## 2. Active JSON Fixture Files (`server/seed/data/`)

| File | Model(s) Populated | Records | Purpose |
| :--- | :--- | :---: | :--- |
| `academicTerm.json` | `AcademicTerm` | 4 | `Winter 2026` (`ACTIVE`, dates relative to the day the seed runs: advising deadline +6 days, swap deadline +30 days), `Spring 2026` (`INACTIVE`), `Spring 2027` (`INACTIVE`), `Summer 2027` (`INACTIVE`, 26 Jun – 28 Aug 2027) |
| `administrator.json` | `User` (`ADMINISTRATOR`) | 1 | Albus Dumbledore (`albus.dumbledore@guc.edu.eg`) |
| `coordinator.json` | `User` (`COORDINATOR`) | 1 | Minerva McGonagall (`minerva.mcgonagall@guc.edu.eg`) |
| `registeredStaff.json` | `RegisteredStaff` | 11 | Pre-registered GUC staff emails |
| `advisors.json` | `User` (`ADVISOR`) + `Advisor` | 7 | Academic advisors (6 active, `filius.flitwick@guc.edu.eg` is `INACTIVE`) |
| `advisingStudents.json` | `User` (`STUDENT`) + `Student` | 16 | Advising students (IDs `64-10001` – `64-10104`) |
| `normalStudents.json` | `User` (`STUDENT`) + `Student` | 15 | Normal students (IDs `64-20001` – `64-20014`, `61-13007`; `64-20014` is `INACTIVE`) |
| `course.json` | `Course` | 77 | Full MET (CS & DMET) course catalog + prerequisites. The 14 courses offered in Summer 2027 list `Summer` among their offering seasons. So that every remaining course of Youssef (`64-10005`) can go into Winter or Spring, `CSEN 1001`–`CSEN 1003`, `HUMA 1001`, `MNGT 601` and `SEM 1000` also list `Winter`, and `CSEN 901` and `CSEN 903` also list `Spring` |
| `courseOffering.json` | `CourseOffering` | 89 | Published & draft course offerings across terms. Summer 2027 has 14 published offerings, one group each: every math course (`MATH 103`, `203`, `301`, `401`, `501`), `CSEN 102`, `CSEN 202`, `CSEN 301`, `PHYS 101`, `PHYS 202`, the core `CSEN 903`, the electives `CSEN 907` and `CSEN 911`, and `RPW 401`. Not every core course is in Summer: `CSEN 901` stays Winter only and `ELCT 301` has no offering in any term (Youssef's exit-exam course). Spring 2027 has 9 published offerings: `CSEN 202`, `CSEN 403`, `CSIS 402`, `CSEN 602`, `DMET 602` and `CSEN 1016` (two groups each), and `CSEN 907`, `CSEN 911` and `RPW 401` (one group each, so Youssef has Spring options). **Youssef's remaining courses:** each of his 18 remaining courses except `ELCT 301` (his exit-exam course, offered in no term) has a published offering in both Winter 2026 and Spring 2027. For this, Winter 2026 gains 9 published offerings (`CSEN 1001`–`1004`, `CSEN 906`, `CSEN 910`, `HUMA 1001`, `MNGT 601`, `SEM 1000`) and its `RPW 401` draft is published, and Spring 2027 gains 13 (`CSEN 1001`–`1005`, `CSEN 901`, `CSEN 903`, `CSEN 905`, `CSEN 906`, `CSEN 910`, `HUMA 1001`, `MNGT 601`, `SEM 1000`). All are one group, open to CS (and DMET where the course allows) semesters 9 and 10. Includes 4 Spring 2026 demo offerings for duplicating into Spring 2027: `CSEN 604` is copied with a room conflict (`H1`, Saturday 08:15, with `CSEN 403`), `CSEN 909` (DMET semesters 9 and 10) is copied with an instructor conflict (`Dr. Karim Zaki`, Thursday 08:15, with `CSEN 1016`), and `CSIS 402` & `CSEN 602` are skipped because they already exist in Spring 2027. Winter 2026 humanities are offered to the semester of their chain only: `AS 102` and `DE 101` to CS/DMET semester 1, `CPS 402` and `DE 303` to semester 3 (the drafts `SM 101`/`DE 202` to semester 2 and `DE 404` to semester 4, and the published `RPW 401` to semester 4), so each published offering is in every group schedule of its cohort |
| `courseSlot.json` | `CourseSlot` | 323 | Lecture, tutorial, and lab slots (Saturday–Thursday, Slots 1–5). Every group has one slot per 2 contact hours of each type it offers (e.g. `MATH 103` 2 lectures + 2 tutorials, `PHYS 101` 2 lectures + 1 tutorial, German `DE 101`–`DE 404` 2 tutorials and no lecture). The Spring 2027 electives and `RPW 401` add 5 slots (rooms `H21`–`H23`, `C7.221`–`C7.222`). Youssef's Winter 2026 and Spring 2027 offerings add 40 slots (rooms `H51`–`H72`, `C8.6xx`, `C8.7xx LAB`); in the full Winter 2026 timetable of semesters 9–10 some of them share a time with one other senior course. Summer 2027 has 38 slots (rooms `H1`–`H14`, `C7.2xx`, `C7.3xx LAB`) where no course of the same semester overlaps. No room or instructor is double-booked |
| `transcripts.json` | `AcademicRecord` | 16 students | Explicit per-student transcript histories (passed & failed courses). Humanities follow their chain one term at a time (`AS 102` → `SM 101` → `CPS 402` → `RPW 401`), each after its prerequisite |
| `schedulingPreferences.json` | `SchedulingPreference` | 2 | Student scheduling preferences (Ahmed Ali & Sara Hassan) |
| `studentSchedules.json` | `ProcessedSchedule` + `ActivityLog` | 8 | Processed weekly schedules + schedule activity history logs |
| `notifications.json` | `Notification` | 15 | Demo notifications (3 each, mixed read/unread) for the student Rana, advising student Ahmed, advisor Mina, the coordinator and the administrator |
| `wallets.json` | `Wallet` + `WalletTransaction` | 16 | Active wallets for all 16 advising students. Sara Hassan holds `3,000 EGP` from one refund; the others start at `0 EGP` with no transactions |
| `extraHours.json` | `ExtraHoursRequest` + `DeferredCharge` | 1 | Ahmed Ali's approved & deferred extra-hours request (`3,200 EGP`) |
| `graduationPlans.json` | `GraduationPlan` | 0 (`[]`) | Empty by default for live manual testing on Youssef Ayman (`64-10005`) |
| `exitExamRequests.json` | `ExitExamRequest` | 0 (`[]`) | Empty by default for live manual testing on Youssef Ayman (`64-10005`) |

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
| **Mina Abdelmassih** | `mina.abdelmassih@guc.edu.eg` | `Advisor@123` | Ahmed Ali (`64-10001`), Salma Ahmed (`64-10003`), Youssef Ayman (`64-10005`), Marwan Tamer (`64-10011`), Seif Amr (`64-10100`), Fares Medhat (`64-10101`) |
| **Mariam Fahmy** | `mariam.fahmy@guc.edu.eg` | `Advisor@123` | Sara Hassan (`64-10002`), Mariam Alaa (`64-10006`) |
| **Kirollos Emad** | `kirollos.emad@guc.edu.eg` | `Advisor@123` | Nour Essam (`64-10004`), Layla Fouad (`64-10008`) |
| **Nourhan Ahmed** | `nourhan.ahmed@guc.edu.eg` | `Advisor@123` | Hazem Magdy (`64-10007`), Dina Hatem (`64-10010`) |
| **Youssef El-Sherbiny** | `youssef.elsherbiny@guc.edu.eg` | `Advisor@123` | Hesham Sameh (`64-10009`) |
| **Hadwa Hassan** | `hadwa.hassan@guc.edu.eg` | `Password123!` | Adham Ehab (`64-10102`) |

---

## 4. Advising Students Master Table (`advisingStudents.json`)

All advising students use password **`Password123!`** and have an active wallet in `wallets.json` (see 6.3 for balances).

| # | Student ID | Full Name | Email | Sem | Major | Group | GPA | Standing | Advisor | Bachelor (`BACH801`) Eligible? | Workflow Status |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| **1** | `64-10001` | **Ahmed Mohamed Ali** | `ahmed.ali@student.guc.edu.eg` | 3 | CS | 1 | 2.02 | `GOOD_ACADEMIC_STANDING` | **Mina Abdelmassih** | ❌ No *(Sem 3; missing `CPS 402`, `RPW 401` & Sem 3–6)* | `Deferred to Next Installment` |
| **2** | `64-10002` | **Sara Hassan Ibrahim** | `sara.hassan@student.guc.edu.eg` | 3 | DMET | 1 | 3.85 | `PROBATION` | **Mariam Fahmy** | ❌ No *(Sem 3; missing `CPS 402`, `RPW 401` & Sem 3–6)* | `Draft` |
| **3** | `64-10003` | **Salma Ahmed** | `salma.elghroury@student.guc.edu.eg` | 5 | CS | 1 | 3.70 | `PROBATION` | **Mina Abdelmassih** | ❌ No *(Sem 5; missing `RPW 401` & Sem 5–6)* | `Not Started` |
| **4** | `64-10004` | **Nour Essam El-Din** | `nour.essam@student.guc.edu.eg` | 7 | DMET | 1 | 3.10 | `GOOD_ACADEMIC_STANDING` | **Kirollos Emad** | ✅ **YES** *(All 4 English + Sem 1–6 completed)* | `Not Started` |
| **5** | `64-10005` | **Youssef Ayman Mansour** | `youssef.ayman@student.guc.edu.eg` | 9 | CS | 1 | 3.75 | `PROBATION` | **Mina Abdelmassih** | ❌ No *(Missing English `RPW 401`)* | `Not Started` |
| **6** | `64-10006` | **Mariam Alaa El-Gohary** | `mariam.alaa@student.guc.edu.eg` | 1 | DMET | 1 | 3.40 | `GOOD_ACADEMIC_STANDING` | **Mariam Fahmy** | ❌ No *(Sem 1; all English & Sem 1–6 unattempted)* | `Not Started` |
| **7** | `64-10007` | **Hazem Magdy Kassem** | `hazem.magdy@student.guc.edu.eg` | 3 | CS | 1 | 3.90 | `PROBATION` | **Nourhan Ahmed** | ❌ No *(Sem 3; missing `CPS 402`, `RPW 401` & Sem 3–6)* | `Not Started` |
| **8** | `64-10008` | **Layla Fouad Zahran** | `layla.fouad@student.guc.edu.eg` | 5 | DMET | 1 | 2.80 | `GOOD_ACADEMIC_STANDING` | **Kirollos Emad** | ❌ No *(Sem 5; missing `RPW 401` & Sem 5–6)* | `Not Started` |
| **9** | `64-10009` | **Hesham Sameh Darwish** | `hesham.sameh@student.guc.edu.eg` | 7 | CS | 1 | 3.55 | `GOOD_ACADEMIC_STANDING` | **Youssef El-Sherbiny** | ❌ No *(Missing English `RPW 401`)* | `Not Started` |
| **10** | `64-10010` | **Dina Hatem Shawky** | `dina.hatem@student.guc.edu.eg` | 9 | DMET | 1 | 3.65 | `GOOD_ACADEMIC_STANDING` | **Nourhan Ahmed** | ✅ **YES** *(All 4 English + Sem 1–6 completed)* | `Not Started` |
| **11** | `64-10011` | **Marwan Tamer Radwan** | `marwan.tamer@student.guc.edu.eg` | 9 | CS | 2 | 3.20 | `GOOD_ACADEMIC_STANDING` | **Mina Abdelmassih** | ✅ **YES** *(All 4 English + Sem 1–6 completed)* | `Not Started` |
| **12** | `64-10100` | **Seif Amr El-Kady** | `seif.amr@student.guc.edu.eg` | 7 | CS | 1 | 3.50 | `GOOD_ACADEMIC_STANDING` | **Mina Abdelmassih** | ✅ **YES** *(All 4 English + Sem 1–6 completed)* | `Not Started` |
| **13** | `64-10101` | **Fares Medhat Rostom** | `fares.medhat@student.guc.edu.eg` | 9 | CS | 1 | 2.85 | `GOOD_ACADEMIC_STANDING` | **Mina Abdelmassih** | ❌ No *(3 failed Sem 1–6 courses: `MATH 301`, `CSEN 501`, `CSEN 502`)* | `Not Started` |
| **14** | `64-10102` | **Adham Ehab Ghoneim** | `adham.ehab@student.guc.edu.eg` | 9 | CS | 1 | 3.10 | `GOOD_ACADEMIC_STANDING` | **Hadwa Hassan** | ✅ **YES** *(All 4 English + Sem 1–6 completed)* | `Not Started` |

---

## 5. Normal Students Table (`normalStudents.json`)

All normal students use password **`Password123!`** and have `advisor: null`.

| # | Student ID | Full Name | Email | Sem | Major | Group | GPA | Standing | Workflow Status | Seeded Schedule Free Days |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- | :--- |
| **1** | `64-20001` | **Nadia Hassan Saleh** | `nadia.hassan@student.guc.edu.eg` | 1 | CS | 1 | 3.42 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` | Thursday |
| **2** | `64-20002` | **Ali Youssef Nasser** | `ali.youssef@student.guc.edu.eg` | 3 | DMET | 1 | 3.68 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` | Tuesday, Wednesday, Thursday |
| **3** | `64-20003` | **Rania Mostafa Ibrahim** | `rania.mostafa@student.guc.edu.eg` | 5 | CS | 5 | 2.91 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") | — |
| **4** | `64-20004` | **Tarek Samir Ali** | `tarek.samir@student.guc.edu.eg` | 7 | DMET | 7 | 3.14 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") | — |
| **5** | `64-20005` | **Lina Adel Farouk** | `lina.adel@student.guc.edu.eg` | 9 | CS | 9 | 3.81 | `PROBATION` | `null` (shown as "—") | — |
| **6** | `64-20006` | **Mahmoud Hassan Ezzat** | `mahmoud.hassan@student.guc.edu.eg` | 1 | DMET | 1 | 3.06 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` | Thursday (via template) |
| **7** | `64-20007` | **Salma Khaled Ramadan** | `salma.khaled@student.guc.edu.eg` | 3 | CS | 3 | 3.59 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") | — |
| **8** | `64-20008` | **Yasmin Wael Nabil** | `yasmin.wael@student.guc.edu.eg` | 5 | DMET | 5 | 2.73 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") | — |
| **9** | `64-20009` | **Omar Reda Ibrahim** | `omar.reda@student.guc.edu.eg` | 7 | CS | 1 | 3.93 | `PROBATION` | `Schedule Assigned` | Thursday |
| **10** | `64-20010` | **Heba Mohamed Tarek** | `heba.mohamed@student.guc.edu.eg` | 9 | DMET | 9 | 3.47 | `GOOD_ACADEMIC_STANDING` | `null` (shown as "—") | — |
| **11** | `64-20011` | **Ziad Ashraf Mahmoud** | `ziad.ashraf@student.guc.edu.eg` | 1 | CS | 1 | 3.50 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` | Thursday |
| **12** | `64-20012` | **Mona Sherif Kamal** | `mona.sherif@student.guc.edu.eg` | 1 | CS | 2 | 3.60 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` | Thursday |
| **13** | `64-20013` | **Kareem Hany Fathy** | `kareem.hany@student.guc.edu.eg` | 1 | CS | 3 | 3.20 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` | None (classes Sat–Thu) |
| **14** | `61-13007` | **Rana Walid Abdelrazek** | `rana.abdelrazek@student.guc.edu.eg` | 7 | CS | 5 | 0.70 | `GOOD_ACADEMIC_STANDING` | `Schedule Assigned` | Thursday |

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
- **Pre-Seeded Records:** `graduationPlans.json` (`[]`) and `exitExamRequests.json` (`[]`) are intentionally empty so all requirements 103–115 can be tested live from scratch on **Youssef Ayman Mansour** (`64-10005`, `youssef.ayman@student.guc.edu.eg`, Sem 9 CS, Advisor: **Mina Abdelmassih**).
- **Youssef's Remaining Core Courses (`transcripts.json`):**
  1. **`ELCT 301`** Electric Circuits I (6 credits, `Winter`, `F` / `FAILED` in Winter 2023-2024) — His **single failed course**. It has no course offering in any term, so it cannot be placed in a graduation plan and the exit exam is the only way to cover it (appears in the **Failed Courses Bank** when requesting an Exit Exam under **Req 108**). `CSEN 502` is passed (`D`).
  2. **`CSEN 901`** (4 credits, `Winter`) — Assign to `Winter 2026` in his Graduation Plan.
  3. **`CSEN 903`** (4 credits, `Winter`) — Assign to `Winter 2026` in his Graduation Plan.
- **German finished:** Youssef and Marwan Tamer (`64-10011`) both passed `DE 101`–`DE 404` in semesters 1–4 (Winter 2022 to Spring 2024), so German never shows in their remaining courses. German has to be taken one level per term and is not offered in Summer, so it could not be finished inside a graduation plan. `ELCT 301` is left out of every planned term: it is left for the exit exam.
- **Current courses:** neither student has a processed schedule, so the plan page's Current courses table shows its empty state for them.
- **Step-by-Step Manual Testing Flow on Youssef (`64-10005`):**
  1. **Advisor (`mina.abdelmassih@guc.edu.eg`):** Open **Graduation Plans**, select **Youssef Ayman (`64-10005`)**, add `CSEN 901` & `CSEN 903` to `Winter 2026`, and click **Save Draft** (Reqs 103, 104, 106; or delete the draft with the trash icon in the plans list for Req 105).
  2. **Advisor (`mina.abdelmassih@guc.edu.eg`):** Open **Exit Exam Requests**, click **New Request**, select **Youssef Ayman**, pick failed course **`ELCT 301`**, enter a reason, and submit (Req 108).
  3. **Coordinator (`minerva.mcgonagall@guc.edu.eg`):** Open **Exit Exam Requests** and **Approve** Youssef's `ELCT 301` exit exam with a response note (Req 109).
  4. **Student (`youssef.ayman@student.guc.edu.eg`):** View the approved Exit Exam status and Coordinator response note (Req 115).
  5. **Advisor (`mina.abdelmassih@guc.edu.eg`):** Return to Youssef's draft Graduation Plan and click **Save & Submit** (Req 107).
  6. **Coordinator (`minerva.mcgonagall@guc.edu.eg`):** View, filter, and search Youssef's submitted plan (Reqs 110–112), then **Accept** (or **Reject**) it with a response note (Req 113).
  7. **Student (`youssef.ayman@student.guc.edu.eg`):** View his **Accepted Graduation Plan** (Req 114).

### 6.3 Extra Credit Hours, Wallets & Financial Records (Reqs 83–102, 127)
- **Wallets (`wallets.json`):** Every advising student has an active `Wallet`. There is no opening deposit: a wallet only gains money from a coordinator refund (Req 102). Only **Sara Hassan** (`64-10002`) has a balance, **`3,000 EGP`**, from the refund below; the other 15 start at `0 EGP` with no transactions. A transaction's `relatedRequest` may be a 24-character request id (stored as an ObjectId) and its date may be given as `date` (ISO) instead of `daysAgo`.
- **Seeded Extra-Hours Record (`extraHours.json`):**
  - **Ahmed Mohamed Ali** (`64-10001`, `ahmed.ali@student.guc.edu.eg`, Advisor: **Mina Abdelmassih**) has 1 accepted & deferred extra-hours request:
    - `#673c00000000000000000312` (`DMET 501`, 4 credit hours, `3,200 EGP`): `status: "APPROVED"`, `settlementOption: "INSTALLMENT"`, `settlementStatus: "DEFERRED"`, `isApplied: true` (Generates `DeferredCharge` `DEF-INST-64-10001-00312` and sets his student status to `Deferred to Next Installment` with `+4` approved extra hours).
  - **Sara Hassan Ibrahim** (`64-10002`, Advisor: **Mariam Fahmy**) has 1 cancelled and refunded request from a past term, which explains her wallet balance:
    - `#673c00000000000000000313` (`Spring 2026`, `EDPT 201` repeated, 3 credit hours × `1,000 EGP` = `3,000 EGP`). She failed EDPT 201 (`FF`) in Winter, so her advisor requested it as an overload. Approved 10 Feb 2026, paid by sandbox card 11 Feb 2026 (`Payment` `PAY-GATEWAY-64-10002-0313`, status `REFUNDED`), cancelled by her advisor on 12 Mar 2026, before the swap deadline, because she was placed on academic probation and probation students are not eligible for extra credit hours, and refunded to her wallet by the coordinator the same day (wallet transaction `refund +3,000`, balance `3,000`). EDPT 201 stays `FAILED` on her transcript because the refund reversed the overload. Dates come from the record's `timeline` field.
    - Hand test of Req 89 and Req 94 (view) with Sara: Payments shows the `3,000 EGP` balance beside the tabs, the refund on the Transactions tab, whose View icon opens the refund record; the Awaiting payment tab is empty. She is on probation, so the server rejects a new extra-hours request for her; test paying and deferring (Reqs 90-93) with a student in good standing, for example Omar Samy (`64-10103`, advisor Hadwa Hassan) with a course of at most 3 hours (for example `ENGD 301`, `EGP 2,400`). Sandbox card `4242 4242 4242 4242` succeeds and `4000 0000 0000 0002` is declined (then Retry).

### 6.4 Advising Schedule Validation & Unresolved Mandatory Courses (Req 79)
- **Sara Hassan Ibrahim** (`64-10002`, Sem 3 DMET, Advisor: **Mariam Fahmy**):
  - Has a seeded `DraftSchedule` containing `EDPT 201`, `CHEMt 102`, and `MATH 301` (group 2: 2 lectures and 2 tutorials, Thursday kept free and no Slot 1, per her preferences). The draft is stored as saved by her advisor (`savedCopy`, as the builder's Save draft does), so the administrator sees it read-only on her details page (Req. 31). The draft holds its seats: every entry is linked to its `CourseSlot` (`slotId`) and counted in `assignedCount`, so removing or changing it gives the seat back. Every Winter 2026 `assignedCount` equals the processed schedules plus this draft, while missing failed Sem 2 course `CSEN 202` (`F`) and mandatory Sem 3 courses (`PHYSP 301`, `PHYST 301`, `DE 201`), immediately demonstrating **Requirement 79** validation when clicking *"Mark Ready for Review"*.
- **Ahmed Mohamed Ali** (`64-10001`, Sem 3 CS): Has a `Processed` schedule (`EDPT 201`, `MATH 301`, `CSEN 301`, `PHYSt 301`, `PHYSp 301`) with Monday and Thursday `Free` and no overlapping slots. Every course has its full slot count: `MATH 301` lectures in G1 and tutorials in G3, `PHYSt 301` 2 lectures in G1 and its tutorial in G2 (Tuesday 11:45).

### 6.5 Student Scheduling Preferences (`schedulingPreferences.json` — Reqs 44–48, 74)
- **1. Ahmed Mohamed Ali** (`64-10001`, `ahmed.ali@student.guc.edu.eg`):
  - **Preferred Days Off:** `Saturday`, `Thursday` | **Preferred Days to Attend:** `Sunday`, `Monday`, `Tuesday` | **Avoided Days:** `Wednesday`
  - **Preferred Time Slots:** `Slot 1`, `Slot 2` | **Avoided Time Slots:** `Slot 4`, `Slot 5` | **Preferred Groups:** `null`
  - **Notes:** *"I commute from very far away."*
- **2. Sara Hassan Ibrahim** (`64-10002`, `sara.hassan@student.guc.edu.eg`):
  - **Preferred Days Off:** `Thursday` | **Preferred Days to Attend:** `Saturday`, `Sunday`, `Monday` | **Avoided Days:** `Tuesday`
  - **Preferred Time Slots:** `Slot 3`, `Slot 4` | **Avoided Time Slots:** `Slot 1` | **Preferred Groups:** `null`
  - **Notes:** *"I work part time in the mornings."*

### 6.6 Standard Schedule Templates (`ScheduleTemplate` — Reqs 28–43)
Seeded in `seed.js` for Normal Student group assignment and group schedule swaps (`Winter 2026`):
1. **`CS` · Semester `1` · Group `1`:** 18 slots, every published semester-1 course in group 1 (`DE 101` 2 tutorials, `AS 102`, `CSEN 102`, `MATH 103` 2 lectures + 2 tutorials, `CHEMt 102`, `CHEMp 102`, `PHYS 101` 2 lectures, `EDPT 201`)
2. **`CS` · Semester `1` · Group `2`:** 18 slots, every published semester-1 course in group 2 (`DE 101` 2 tutorials, `AS 102`, `CSEN 102`, `MATH 103` 2 lectures + 2 tutorials, `CHEMt 102`, `CHEMp 102`, `PHYS 101` 2 lectures, `EDPT 201`)
3. **`CS` · Semester `1` · Group `3`:** 18 slots, every published semester-1 course in group 3 (`DE 101` 2 tutorials, `AS 102`, `CSEN 102`, `MATH 103` 2 lectures + 2 tutorials, `CHEMt 102`, `CHEMp 102`, `PHYS 101` 2 lectures, `EDPT 201`)
4. **`CS` · Semester `7` · Group `1`:** 13 slots (`DMET 502`, `CSEN 701`, `CSEN 702`, `CSEN 703`, `CSEN 704`)
5. **`DMET` · Semester `3` · Group `1`:** 14 slots (`MATH 301`, `CSEN 301`, `PHYSt 301`, `PHYSp 301`, `CPS 402`, `DE 303` 2 tutorials)

---

## 7. Changes made for the test work

| ID | Change |
| :--- | :--- |
| S1 | The `Winter 2026` term dates are computed from the day the seed runs, so advising, preference and swap actions are open for hand testing |
| S2 | Inactive accounts added: student `hossam.medhat@student.guc.edu.eg` (`64-20014`) and advisor `filius.flitwick@guc.edu.eg`, password `Password123!` / `Advisor@123` |
| S3 | `advisingReason` now uses the Req 59 wording (`Probation`, `More than two failed courses in a season`, `Unattended courses`, `Transfer from another major/university`). "Undeclared major" cannot be seeded because `Student.major` is required |
| S4 | Advising student `64-10103` Omar Samy Fouad, semester 3, GPA 3.69 (not probation), advisor Hadwa Hassan, `omar.samy@student.guc.edu.eg` |
| S5 | Advising student `64-10104` Nadine Karim Salem, semester 7, GPA 3.80, `PROBATION`, advisor Nourhan Ahmed, `nadine.karim@student.guc.edu.eg` |

Both new advising students use password `Password123!`, have an empty (0 EGP) wallet and a transcript cloned from an existing student.

### Workflow statuses in the seed

Normal students without a schedule have **no status** (`null`, shown as "—"); advising students start at `Not Started`. Ahmed Ali (`64-10001`) is `Processed` (he also has an approved, deferred 4-hour extra-hours request). All values come from `server/constants/statuses.js`.

### Counts used by the tests

16 advising students, 15 normal students, 7 advisor accounts, 1 coordinator, 1 administrator, 77 courses (10 electives). The seed has no slot-change, swap, removal, graduation-plan or exit-exam records: the tests build those states themselves (`testing/helpers/factories.js`).
