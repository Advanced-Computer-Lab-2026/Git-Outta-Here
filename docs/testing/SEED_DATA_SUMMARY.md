# Seed Data Summary — University Advising System

This document is a quick-reference summary of all data seeded under `server/seed/`.
It covers the data fixture files, user credentials (emails + passwords), the
student↔advisor relationships, and a guide to which seeding scripts seed what.

---

## 1. Seed Directory Layout

```
server/seed/
├── seed.js                        # MAIN seeding script (self-contained; does NOT call helping scripts)
├── data/                          # JSON fixtures consumed directly by seed.js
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
│   ├── extraHours2.json
│   ├── graduationPlans.json
│   ├── normalStudents.json
│   ├── registeredStaff.json
│   ├── req128_test_courses.json
│   ├── schedulingPreferences.json
│   ├── studentPref.json
│   ├── studentSchedules.json
│   ├── swapRequest.json
│   └── transcripts.json
└── helping-scripts/               # Standalone helper scripts (NOT run by seed.js)
    ├── reset_advising_reminder_demo.js
    ├── reset_probation_demo.js
    ├── seed_notifications.js
    ├── seed_profiles.js
    ├── seed_testing_student.js
    ├── seed_transcripts.js
    └── seed_wallet.js
```

---

## 2. Data Files Reference (`server/seed/data/`)

| File | Entity | Records | Consumed by main `seed.js`? | Purpose |
|---|---|---|---|---|
| `academicTerm.json` | AcademicTerm | 3 | **Yes** | Winter 2026 (ACTIVE), Spring 2026 (INACTIVE), Spring 2027 (INACTIVE) |
| `administrator.json` | User (ADMINISTRATOR) | 1 | **Yes** | Albus Dumbledore (`albus.dumbledore@guc.edu.eg`) |
| `advisingStudents.json` | Student (ADVISING) | 14 | **Yes** | Overload / graduation demo students |
| `advisors.json` | Advisor (+ linked User) | 6 | **Yes** | Academic advisors |
| `coordinator.json` | User (COORDINATOR) | 1 | **Yes** | Minerva McGonagall (`minerva.mcgonagall@guc.edu.eg`) |
| `course.json` | Course | 77 | **Yes** | Course catalog (majors, prerequisites, credit hours, status) |
| `courseOffering.json` | CourseOffering | 42 | **Yes** | Course offerings for terms (offers for `ELCT301` are skipped) |
| `courseSlot.json` | CourseSlot | 168 | **Yes** | Offering component slots (lecture/tutorial/lab) |
| `exitExamRequests.json` | ExitExamRequest | 4 | **Yes** | Exit-exam substitution requests |
| `extraHours.json` | ExtraHoursRequest | 2 | **No** | Legacy fixtures; only referenced from commented-out code — effectively unused (superseded by `extraHours2.json`) |
| `extraHours2.json` | ExtraHoursRequest | 11 | **Yes** | Real extra-hours pipeline data (Req 83–95) incl. costs, settlements, refunds |
| `graduationPlans.json` | GraduationPlan | 21 | **Yes** | Graduation/degree-plan drafts, submissions, decisions |
| `normalStudents.json` | Student (NORMAL) | 14 | **Yes** | Regular students (no advisor assigned) |
| `registeredStaff.json` | RegisteredStaff | 10 | **Yes** | Staff registry (emails only; no passwords) |
| `req128_test_courses.json` | — | 3 | **No** | Test courses; never required by any seed script |
| `schedulingPreferences.json` | SchedulingPreference | 2 | **Yes** | Student scheduling preferences (term + preferences) |
| `studentPref.json` | — | 1 | **No** | Test preference; never required by any seed script |
| `studentSchedules.json` | ProcessedSchedule | 4 | **Yes** | Fake/seeded weekly student schedules |
| `swapRequest.json` | SwapRequest | 1 | **No** | Only referenced from commented-out code in `seed.js` — effectively unused |
| `transcripts.json` | — | 10 | **No** | Legacy transcript fixtures; required by `seed.js` but never used in its logic (main seed generates deterministic `AcademicRecord`s instead) |

**Bottom line:** the main `seed.js` is self-contained — it only `require`s the JSON files in
`server/seed/data/`. It does **not** call or import anything from `server/seed/helping-scripts/`.

---

## 3. Users, Emails, and Passwords

### 3.1 Advisors (role: `ADVISOR`)

| Name | Email | Password | Status |
|---|---|---|---|
| Mina Abdelmassih | `mina.abdelmassih@guc.edu.eg` | `Advisor@123` | ACTIVE |
| Mariam Fahmy | `mariam.fahmy@guc.edu.eg` | `Advisor@123` | ACTIVE |
| Kirollos Emad | `kirollos.emad@guc.edu.eg` | `Advisor@123` | ACTIVE |
| Youssef El-Sherbiny | `youssef.elsherbiny@guc.edu.eg` | `Advisor@123` | ACTIVE |
| Nourhan Ahmed | `nourhan.ahmed@guc.edu.eg` | `Advisor@123` | ACTIVE |
| Hadwa Hassan | `hadwa.hassan@guc.edu.eg` | `Password123!` | ACTIVE |

### 3.2 Administrator & Coordinator

| Role | Name | Email | Password |
|---|---|---|---|
| ADMINISTRATOR | Albus Dumbledore | `albus.dumbledore@guc.edu.eg` | `admin123` |
| COORDINATOR | Minerva McGonagall | `minerva.mcgonagall@guc.edu.eg` | `cordin123` |

### 3.3 Advising Students (`studentType: "ADVISING"`, student IDs `64-100xx`)

All use the student password `Password123!`. **Each advising student is assigned an
advisor via the `advisorEmail` field**, which `seed.js` resolves against the advisor map.

| Student ID | Full Name | Email | Password | Major | Study Group | GPA | Standing | Semester | Advisor (name / email) | Advising Reason | Workflow Status | Blocking Step |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 64-10001 | Ahmed Mohamed Ali | `ahmed.ali@student.guc.edu.eg` | `Password123!` | CS | 1 | 2.02 | GOOD | 3 | **Mina Abdelmassih** (`mina.abdelmassih@guc.edu.eg`) | Overload | Processed | None |
| 64-10002 | Sara Hassan Ibrahim | `sara.hassan@student.guc.edu.eg` | `Password123!` | DMET | 3 | 3.85 | PROBATION | 3 | **Mariam Fahmy** (`mariam.fahmy@guc.edu.eg`) | — | Draft | Draft not created by advisor |
| 64-10003 | Omar Khaled Mahmoud | `omar.khaled@student.guc.edu.eg` | `Password123!` | CS | 5 | 2.95 | GOOD | 5 | **Mina Abdelmassih** (`mina.abdelmassih@guc.edu.eg`) | — | Not Started | Draft not created by advisor |
| 64-10004 | Nour Adel Farouk | `nour.adel@student.guc.edu.eg` | `Password123!` | DMET | 7 | 3.10 | GOOD | 7 | **Kirollos Emad** (`kirollos.emad@guc.edu.eg`) | — | Not Started | Draft not created by advisor |
| 64-10005 | Youssef Tarek Samir | `youssef.tarek@student.guc.edu.eg` | `Password123!` | CS | 9 | 3.75 | PROBATION | 9 | **Youssef El-Sherbiny** (`youssef.elsherbiny@guc.edu.eg`) | — | Not Started | Draft not created by advisor |
| 64-10006 | Mariam Hany Rashad | `mariam.hany@student.guc.edu.eg` | `Password123!` | DMET | 1 | 3.40 | GOOD | 1 | **Mariam Fahmy** (`mariam.fahmy@guc.edu.eg`) | — | Not Started | Draft not created by advisor |
| 64-10007 | Karim Mostafa Nabil | `karim.mostafa@student.guc.edu.eg` | `Password123!` | CS | 3 | 3.90 | PROBATION | 3 | **Nourhan Ahmed** (`nourhan.ahmed@guc.edu.eg`) | — | Not Started | Draft not created by advisor |
| 64-10008 | Layla Sherif Amin | `layla.sherif@student.guc.edu.eg` | `Password123!` | DMET | 5 | 2.80 | GOOD | 5 | **Kirollos Emad** (`kirollos.emad@guc.edu.eg`) | — | Not Started | Draft not created by advisor |
| 64-10009 | Hassan Mahmoud Fathy | `hassan.mahmoud@student.guc.edu.eg` | `Password123!` | CS | 7 | 3.55 | GOOD | 7 | **Youssef El-Sherbiny** (`youssef.elsherbiny@guc.edu.eg`) | — | Not Started | Draft not created by advisor |
| 64-10010 | Dina Wael Kamal | `dina.wael@student.guc.edu.eg` | `Password123!` | DMET | 9 | 3.65 | GOOD | 9 | **Nourhan Ahmed** (`nourhan.ahmed@guc.edu.eg`) | — | Not Started | Draft not created by advisor |
| 64-10011 | Ziad Maged | `ziad.maged@student.guc.edu.eg` | `Password123!` | CS | 2 | 3.70 | GOOD | 9 | **Mina Abdelmassih** (`mina.abdelmassih@guc.edu.eg`) | Graduation | Not Started | Draft not created by advisor |
| 64-10100 | Tarek Eligible Bachelor | `tarek.eligible@student.guc.edu.eg` | `Password123!` | CS | 7 | 3.50 | GOOD | 7 | **Mina Abdelmassih** (`mina.abdelmassih@guc.edu.eg`) | Graduation | Not Started | Draft not created by advisor |
| 64-10101 | Fares Failed Senior | `fares.failed@student.guc.edu.eg` | `Password123!` | CS | 7 | 2.85 | GOOD | 7 | **Mina Abdelmassih** (`mina.abdelmassih@guc.edu.eg`) | Graduation | Not Started | Draft not created by advisor |
| 64-10102 | Nour Mixed Senior | `nour.mixed@student.guc.edu.eg` | `Password123!` | CS | 7 | 3.10 | GOOD | 7 | **Mina Abdelmassih** (`mina.abdelmassih@guc.edu.eg`) | Graduation | Not Started | Draft not created by advisor |

> **Note:** `seed_profiles.js` later overrides some advising-student fields for demo purposes
> (e.g., Ahmed Mohamed Ali gets `currentSemester: 1` and `gpa: 3.2`, advisor assigned to Mina).

### 3.4 Normal Students (`studentType: "NORMAL"`, student IDs `64-200xx` + `61-13007`)

All use the student password `Password123!`. In the main seed they are created **without an
advisor** (`advisor: null`).

| Student ID | Full Name | Email | Password | Major | Study Group | GPA | Standing | Semester | Workflow Status |
|---|---|---|---|---|---|---|---|---|
| 64-20001 | Nadia Hassan Saleh | `nadia.hassan@student.guc.edu.eg` | `Password123!` | CS | 1 | 3.42 | GOOD | 1 | Schedule Assigned |
| 64-20002 | Ali Youssef Nasser | `ali.youssef@student.guc.edu.eg` | `Password123!` | DMET | 3 | 3.68 | GOOD | 3 | Schedule Assigned |
| 64-20003 | Rania Mostafa Ibrahim | `rania.mostafa@student.guc.edu.eg` | `Password123!` | CS | 5 | 2.91 | GOOD | 5 | Not Assigned |
| 64-20004 | Tarek Samir Ali | `tarek.samir@student.guc.edu.eg` | `Password123!` | DMET | 7 | 3.14 | GOOD | 7 | Not Assigned |
| 64-20005 | Lina Adel Farouk | `lina.adel@student.guc.edu.eg` | `Password123!` | CS | 9 | 3.81 | PROBATION | 9 | Not Assigned |
| 64-20006 | Mahmoud Hassan Ezzat | `mahmoud.hassan@student.guc.edu.eg` | `Password123!` | DMET | 1 | 3.06 | GOOD | 1 | Not Assigned |
| 64-20007 | Salma Khaled Ramadan | `salma.khaled@student.guc.edu.eg` | `Password123!` | CS | 3 | 3.59 | GOOD | 3 | Not Assigned |
| 64-20008 | Yasmin Wael Nabil | `yasmin.wael@student.guc.edu.eg` | `Password123!` | DMET | 5 | 2.73 | GOOD | 5 | Not Assigned |
| 64-20009 | Omar Reda Ibrahim | `omar.reda@student.guc.edu.eg` | `Password123!` | CS | 7 | 3.93 | PROBATION | 7 | Not Assigned |
| 64-20010 | Heba Mohamed Tarek | `heba.mohamed@student.guc.edu.eg` | `Password123!` | DMET | 9 | 3.47 | GOOD | 9 | Not Assigned |
| 64-20011 | Ziad Ashraf Mahmoud | `ziad.ashraf@student.guc.edu.eg` | `Password123!` | CS | 1 | 3.50 | GOOD | 1 | Schedule Assigned |
| 64-20012 | Mona Sherif Kamal | `mona.sherif@student.guc.edu.eg` | `Password123!` | CS | 2 | 3.60 | GOOD | 1 | Schedule Assigned |
| 64-20013 | Kareem Hany Fathy | `kareem.hany@student.guc.edu.eg` | `Password123!` | CS | 3 | 3.20 | GOOD | 1 | Schedule Assigned |
| 61-13007 | Rana Walid Abdelrazek | `rana.abdelrazek@student.guc.edu.eg` | `Password123!` | CS | 5 | 0.70 | GOOD | 7 | Not Assigned |

Registered staff (from `registeredStaff.json`) have **no password field**; they are linked to
advisor/admin/coordinator user accounts by email:

`albus.dumbledore@guc.edu.eg`, `minerva.mcgonagall@guc.edu.eg`,
`mina.abdelmassih@guc.edu.eg`, `mariam.fahmy@guc.edu.eg`, `kirollos.emad@guc.edu.eg`,
`youssef.elsherbiny@guc.edu.eg`, `nourhan.ahmed@guc.edu.eg`, `severus.snape@guc.edu.eg`,
`dimitri.blaiddyd@guc.edu.eg`, `hadwa.hassan@guc.edu.eg`

---

## 4. Relationships

### 4.1 Advisor ↔ Advising Student (primary relationship)

Resolved by `advisorEmail` → advisor user/advisor record.

| Advisor | Advised Students |
|---|---|
| Mina Abdelmassih (`mina.abdelmassih@guc.edu.eg`) | Ahmed Mohamed Ali (overload, Processed), Omar Khaled Mahmoud, Ziad Maged, Tarek Eligible Bachelor, Fares Failed Senior, Nour Mixed Senior |
| Mariam Fahmy (`mariam.fahmy@guc.edu.eg`) | Sara Hassan Ibrahim (probation, Draft), Mariam Hany Rashad |
| Kirollos Emad (`kirollos.emad@guc.edu.eg`) | Nour Adel Farouk, Layla Sherif Amin |
| Youssef El-Sherbiny (`youssef.elsherbiny@guc.edu.eg`) | Youssef Tarek Samir (probation), Hassan Mahmoud Fathy |
| Nourhan Ahmed (`nourhan.ahmed@guc.edu.eg`) | Karim Mostafa Nabil (probation), Dina Wael Kamal |

Hadwa Hassan (`hadwa.hassan@guc.edu.eg`) is an advisor but currently advises no seeded student.

### 4.2 Student Lifecycle / Workflow Statuses

- `Not Started` — advisor has not created a draft plan yet (`blockingStep: "Draft not created by advisor"`).
- `Draft` — advisor draft created, not yet submitted (Sara Hassan Ibrahim).
- `Processed` — advising workflow completed (Ahmed Mohamed Ali — overload processed).
- `Schedule Assigned` — normal student received a processed schedule (Nadia Hassan Saleh, Ali Youssef Nasser, Ziad Ashraf Mahmoud, Mona Sherif Kamal, Kareem Hany Fathy).
- `Not Assigned` — normal student has no advisor / workflow pending.

### 4.3 Academic Standing / Probation

- **Sara Hassan Ibrahim** (`sara.hassan@student.guc.edu.eg`) is the probation case:
  standing `PROBATION`, with an `academicStandingHistory` entry for **Summer 2026**
  (standing `PROBATION`, GPA 3.85).
- Probation demo helper: `helping-scripts/reset_probation_demo.js` reverts the latest
  probation evaluation for a given term/email (defaults: term `Winter 2026`, email
  `sara.hassan@student.guc.edu.eg`).

### 4.4 Cross-Entity Relationships

- **Extra hours** (`extraHours2.json`): student ↔ advisor ↔ coordinator/administrator.
  Ahmed Mohamed Ali has 4 requests (CSEN 102 approved/Unsettled, MATH 301 approved/PAID applied,
  DMET 501 approved/DEFERRED applied, CSEN 503 cancelled/REFUNDED). Final Ahmed state:
  `+7 approved extra hours`, workflow `Deferred to Next Installment`. Wallet seeded for Ahmed
  (balance 2500 EGP; payment 6000 → debit 500 → debit 3000).
- **Graduation plans** (`graduationPlans.json`): student ↔ advisor with statuses
  `DRAFT` / `SUBMITTED` / `REJECTED` / `ACCEPTED` (21 plans across ~11 students) and
  coordinator responses.
- **Exit exam requests** (`exitExamRequests.json`): student ↔ advisor ↔ coordinator with
  statuses `PENDING` / `APPROVED` / `REJECTED` (4 requests, e.g., Youssef Tarek Samir —
  `CSEN 901` approved; Sara Hassan Ibrahim — `CSEN 301` approved; Omar Khaled Mahmoud —
  `CSEN 502` rejected; Hassan Mahmoud Fathy — `CSEN 703` pending).
- **Scheduling preferences** (`schedulingPreferences.json`): student → term (`Winter 2026`
  for Ahmed Ali and Sara Hassan Ibrahim) with day/time/group preferences.
- **Student schedules** (`studentSchedules.json`): student → term → slots (courseCode,
  componentType, groupNumber, day, startTime, endTime, room), e.g. Ahmed Ali —
  `EDPT 201` lecture/tutorial on Saturday; Rana Walid — `CSEN 701` group 5.
- **Swap requests** (`swapRequest.json`): requester normal student (Ali Youssef Nasser,
  group 3 → desired group 1, term `Winter 2027`, status `Open`) — currently **commented out**
  in the main seed, so not inserted into the DB.
- **Notifications** (`helping-scripts/seed_notifications.js`): per-user notification
  fixtures (ACADEMIC, SCHEDULE, PAYMENT, ADVISING, GRADUATION_PLAN, EXTRA_HOURS,
  SWAP_REQUEST, SYSTEM, PROBATION_WARNING, ADVISOR_DEADLINE_REMINDER).

---

## 5. Academic Context

- **Active term:** `Winter 2026` (`6abf8000c872370a0ea11700`) — termStart 2026-09-05, termEnd 2027-01-12;
  advising deadline 2026-11-18; schedule swap deadline 2026-11-01.
- Other terms: `Spring 2026` (INACTIVE), `Spring 2027` (INACTIVE).
- Academic-year anchoring in transcript generation: current semester maps near academic year
  `2025-2026` / `2026-2027`; seasons `WINTER` (odd sem) / `SPRING` (even sem); `SUMMER` reserved
  for retakes.

---

## 6. Failed Courses & Retakes

The main seed (`seed.js` → `seedTranscripts`) deterministically assigns completed-course
grades. Failed attempts are seeded as `status: "COMPLETED"` with grade **`F`**, and failed
courses are retaken in **Summer** of the same academic year with grade **`C`** (with the exception
of Ahmed Ali's EDPT 201 retake, which is skipped).

### Students who have failed a course

| Student | Email | Academic Standing | Advisor | Failed Course | Failed In | Grade | Retake (Season/Year) | Retake Grade |
|---|---|---|---|---|---|---|---|---|
| Sara Hassan Ibrahim | `sara.hassan@student.guc.edu.eg` | PROBATION | Mariam Fahmy (`mariam.fahmy@guc.edu.eg`) | **AS 102** (English for Academic Purposes) | Winter 2026 (semester 1) | F | Summer 2026 | C |
| Youssef Tarek Samir | `youssef.tarek@student.guc.edu.eg` | PROBATION | Youssef El-Sherbiny (`youssef.elsherbiny@guc.edu.eg`) | **AS 102** (English for Academic Purposes) | Winter 2026 (semester 1) | F | Summer 2026 | C |
| Karim Mostafa Nabil | `karim.mostafa@student.guc.edu.eg` | PROBATION | Nourhan Ahmed (`nourhan.ahmed@guc.edu.eg`) | **AS 102** (English for Academic Purposes) | Winter 2026 (semester 1) | F | Summer 2026 | C |
| Lina Adel Farouk | `lina.adel@student.guc.edu.eg` | PROBATION | None (normal student) | **AS 102** (English for Academic Purposes) | Winter 2026 (semester 1) | F | Summer 2026 | C |
| Omar Reda Ibrahim | `omar.reda@student.guc.edu.eg` | PROBATION | None (normal student) | **AS 102** (English for Academic Purposes) | Winter 2026 (semester 1) | F | Summer 2026 | C |
| Ahmed Mohamed Ali | `ahmed.ali@student.guc.edu.eg` | GOOD | Mina Abdelmassih (`mina.abdelmassih@guc.edu.eg`) | **EDPT 201** (Production Technology) | Winter 2026 (semester 1) | F | Retake in current term (Winter 2026 / semester 3) — no Summer retake | Retake (current term) |

**Failed course pattern:** all seeded failures are forced for students whose academic
standing is `PROBATION` (the first planned course of semester 1 — here **AS 102**) with grade `F`,
followed by a Summer retake (grade `C`).

**Ahmed Mohamed Ali** (`ahmed.ali@student.guc.edu.eg`) is an advising student who is **not** on
probation (`GOOD_ACADEMIC_STANDING`). His forced-failure hook in the main seed
(`forceFailCode = 'EDPT 201'`, Production Technology) for semester 1 was previously inert because
the forced course was not part of the planned (top-5) course set; the forced course is now included
in the take set, so **Ahmed Mohamed Ali** is seeded with a failed course (**EDPT 201**, grade `F`).
His retake happens in the current term (Winter 2026 / semester 3) and is not a Summer retake.

---

## 7. Seeding Scripts Guide

### 7.1 Main seed file — `server/seed/seed.js`

Run with: `node seed/seed.js` (from the `server/` directory).

The main script performs the full pipeline itself, in this order:

1. Connect to MongoDB and **clear the database** (refuses in production).
2. Seed **Registered Staff** (`registeredStaff.json`).
3. Seed **Courses** (`course.json` — 77).
4. Seed **Advisors** (`advisors.json` + registered staff link).
5. Seed **Academic Terms** (`academicTerm.json`).
6. Seed **Advising Students** (`advisingStudents.json` — advisor resolved by email).
7. Seed **Normal Students** (`normalStudents.json` — advisor `null`; auto-assigns
   processed schedules from schedule templates).
8. Seed **Transcripts / Academic Records** — generates deterministic completed history
   (legacy `transcripts.json` fixtures are **not** used).
9. Seed **Admin + Coordinator** (`administrator.json`, `coordinator.json`).
10. Seed **Course Offerings** (`courseOffering.json` — skips `ELCT301`) and **Course Slots**
    (`courseSlot.json` + auto-create missing slots for published offerings).
11. Scheduling preferences (`schedulingPreferences.json`).
12. Fake student schedules (`studentSchedules.json`).
13. Wallet + transactions for **Ahmed Ali** (inline logic).
14. Extra hours requests from `extraHours2.json` (incl. payments/deferred charges).
15. Graduation plans (`graduationPlans.json`).
16. Exit exam requests (`exitExamRequests.json`).

Also present but **not executed**:
- Swap request seeding loop — commented out.
- "Extra CSV courses" loop — commented out (empty list).

### 7.2 Helping scripts — `server/seed/helping-scripts/`

These are **standalone scripts**. The main `seed.js` does **not** run any of them; they are
executed manually, e.g. `node seed/helping-scripts/<script>.js`.

| Script | Purpose | Run manually? |
|---|---|---|
| `seed_profiles.js` | Upserts demo users: advisor (Mina Abdelmassih), normal student (Rana Walid / `rana.abdelrazek@student.guc.edu.eg`), advising student (Ahmed Mohamed Ali), coordinator (Minerva), admin (Albus); prints JWT tokens. | **Yes** — standalone |
| `seed_notifications.js` | Seeds in-app notifications; requires users created by `seed_profiles.js` first. | **Yes** — standalone (after `seed_profiles.js`) |
| `seed_testing_student.js` | Upserts Rana Walid Abdelrazek as the testing student. | **Yes** — standalone |
| `seed_wallet.js` | Creates dummy test student + wallet + transactions. | **Yes** — standalone |
| `seed_transcripts.js` | Clears `AcademicRecord` and re-seeds deterministic transcripts (mirrors main-seed logic; legacy `transcripts.json` unused). | **Yes** — standalone |
| `reset_advising_reminder_demo.js` | Resets advising-deadline reminder demo (defaults: term `Winter 2026`, email `sara.hassan@student.guc.edu.eg`). | **Yes** — standalone (supports `--term` / `--email`) |
| `reset_probation_demo.js` | Resets probation evaluation demo (defaults: term `Winter 2026`, email `sara.hassan@student.guc.edu.eg`). | **Yes** — standalone (supports `--term` / `--email`) |

**Key takeaway:** to re-run the *complete* demo dataset, run `server/seed/seed.js` (it wipes and
reseeds everything). The helping scripts are supplemental/standalone utilities used for specific
demo scenarios (profiles, notifications, testing student, wallet, transcripts, resets).

---

## 8. Quick Credential Cheat Sheet

| Account | Email | Password | Role |
|---|---|---|---|
| Advisor | `mina.abdelmassih@guc.edu.eg` | `Advisor@123` | ADVISOR |
| Advisor | `mariam.fahmy@guc.edu.eg` | `Advisor@123` | ADVISOR |
| Advisor | `kirollos.emad@guc.edu.eg` | `Advisor@123` | ADVISOR |
| Advisor | `youssef.elsherbiny@guc.edu.eg` | `Advisor@123` | ADVISOR |
| Advisor | `nourhan.ahmed@guc.edu.eg` | `Advisor@123` | ADVISOR |
| Advisor | `hadwa.hassan@guc.edu.eg` | `Password123!` | ADVISOR |
| Student (advising) | `ahmed.ali@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `sara.hassan@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `omar.khaled@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `nour.adel@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `youssef.tarek@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `mariam.hany@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `karim.mostafa@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `layla.sherif@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `hassan.mahmoud@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `dina.wael@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `ziad.maged@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `tarek.eligible@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `fares.failed@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (advising) | `nour.mixed@student.guc.edu.eg` | `Password123!` | STUDENT (ADVISING) |
| Student (normal) | `nadia.hassan@student.guc.edu.eg`, `ali.youssef@student.guc.edu.eg`, … (all normal-student accounts) | `Password123!` | STUDENT (NORMAL) |
| Testing student | `rana.abdelrazek@student.guc.edu.eg` | `Password123!` | STUDENT (NORMAL) |
| Admin | `albus.dumbledore@guc.edu.eg` | `admin123` | ADMINISTRATOR |
| Coordinator | `minerva.mcgonagall@guc.edu.eg` | `cordin123` | COORDINATOR |

---

## 9. Notes & Gotchas

- Passwords in the JSON fixtures are plaintext and are hashed via `hashPassword` at seed time.
- Advising students without a resolvable advisor get `advisor: null` (main seed logs a warning).
- Normal students always get `advisor: null` in the main seed; their workflow is independent.
- The swap-request data exists (`swapRequest.json`) but the main seed only has it commented out.
- The extra-hours data source used by the main seed is `extraHours2.json`; `extraHours.json` is legacy.
- The transcript source of truth is the deterministic generator inside `seed.js` (plus the
  standalone `seed_transcripts.js` helper); `transcripts.json` is legacy.
- The active academic term drives schedule assignment and reminders/notifications.
