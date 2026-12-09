# Testing Guide

All backend tests live in `university-advising-system/testing/` and run with Jest. They never touch a real database: each run starts an in-memory MongoDB (a one-node replica set, because wallet payments use transactions), seeds it with `server/seed/seed.js`, and gives every test file its own copy.

## 1. Preparation

- Node.js 18 or newer and the installed dependencies (`npm install` at `university-advising-system/`, which also installs `mongodb-memory-server` for the server workspace).
- The first run downloads a MongoDB binary (about 100 MB) into the local cache. After that, runs work offline.
- No `.env` values are needed for the tests: the test setup (`testing/setup/perFile.js`) sets `NODE_ENV=test`, a test `JWT_SECRET`, and clears the mail credentials so the email service uses its console fallback (no mail is ever sent).
- Mongo, Gmail, Google OAuth and the payment gateway are never contacted: the setup blanks the mail and Google variables, and the calendar and meeting tests stub `fetch`.

## 2. Execution

From `university-advising-system/`:

```powershell
npm --prefix server run test
```

Other scripts (all in `server/package.json`):

| Script | Runs |
| :--- | :--- |
| `test` | everything (unit + integration) |
| `test:unit` | `testing/unit/` (pure logic, mocks, no database) |
| `test:integration` | `testing/integration/` (Express app through supertest + in-memory database) |
| `test:extraHours`, `test:graduation`, `test:req89-97`, `test:req110-112`, `test:req113-115` | the original per-feature groups |

Run a single file or test name with Jest arguments, for example:

```powershell
npm --prefix server run test -- integration/schedules/slotChanges.test.js -t "TC-097"
```

## 3. Verification

### Test matrix (workbook -> test)

The master list of test cases is `testing/TEST_MASTER.xlsx` (595 cases: the 349 from `test cases - ACL.xlsx`, 158 from the gap analysis, 38 for the Summer term, the bugs fixed since and the seed rules, and 50 for office hours and meetings, with the accounts and data to use). Every automated test has its test-case ID in its title (`TC-097: ...`, `DB-02: ...`, `X-03: ...`), so a search for the ID finds the test. Regenerate the workbook (it re-scans the tests) with:

```powershell
python -X utf8 university-advising-system/testing/tools/build_workbook.py "C:\path\to\test cases - ACL.xlsx"
```

The script reads the original `test cases - ACL.xlsx`; keep a copy of it to regenerate the workbook.

Sheets: Test Cases (with test data, automation status and file), Test Accounts, Seed - Advising Students, Seed - Terms, Seed - Additions, Gap - Resolutions, NFR - DB - Cross-cutting, Traceability (requirement -> cases), Fixed Bugs.

### Folder -> goal

| Folder (`testing/`) | Goal |
| :--- | :--- |
| `integration/auth` | Reqs 1-5: login, deactivation, password reset, logout, profile, notifications |
| `integration/users` | Reqs 6-17: student list/search/filter, activation, advisors, reassignment, terms |
| `integration/catalogue` | Reqs 18-30, 128: courses, CSV import, offerings, duplication, publication, templates, group assignment |
| `integration/schedules` | Reqs 31-49: weekly schedule, registered courses, swaps, slot-change requests |
| `integration/advising` | Reqs 50-82: advising lists, history, transcripts, preferences, allowance, bachelor project, mandatory removal, draft rules |
| `integration/finance`, `integration/*extraHours*`, `integration/req89_97_integration` | Reqs 83-102: extra hours, wallet, payments, receipts, refunds |
| `integration/graduation`, `integration/graduation*` | Reqs 103-115: graduation plans and exit exams |
| `integration/notifications` | Reqs 116-121: calendar sync, notification events, probation warning, deadline reminders |
| `integration/meetings` | Reqs 149-155: office hours, booking, changes, reminders, calendar events and files, records (`testing/helpers/meetings.js` mocks Google) |
| `integration/history` | Reqs 122-126: pending-work data, schedule activity history |
| `integration/security` | X-01/X-02: route-by-role matrix (`rbac.test.js`) |
| `integration/summer` | Reqs 129-148: Summer settings, voting, publishing, registration, payment, requests, finalization, and the seeded voting list in graduation plans (`unit/summerSeating.test.js` covers group choice) |
| `integration/exams` | Reqs 166-183: exam schedules (create, place, move, swap, clear, finals pairing, one exam a day, checks, versions, who sees what, swap voting, notifications, decisions, history, term exam dates); `unit/examScheduleRules.test.js` covers the pure rules (slots, pairing, swaps, checks, swap voting and results, notification copy) |
| `integration/crosscutting` | DB-01..DB-07 (seed content), X-01..X-10 |
| `integration/misc` | remaining single cases |
| `unit` | pure logic and PDF/email rendering, plus the standalone scripts that used to live in `tests/` |

### Bug report

`testing/BUG_REPORT.md` was started again with the Summer term work: fixed bugs (also the Fixed Bugs sheet of the workbook) and open issues. Manual-only cases (UI layout, browser back button, client-side CSV export) are marked in the workbook.

### Environment notes

- The seed holds requests, schedules and plans for manual demos. A test that needs to start without them removes them in its setup (`clearSchedules` and `clearSwapRequests` in `testing/helpers/factories.js`, or a `deleteMany`). `passElectives` gives a student the four electives a submitted graduation plan needs.
- Client rules are tested on the real client source: `testing/helpers/clientSource.js` evaluates a top-level declaration or a service object taken from a client file (used by `unit/ported/mandatoryRemovalList.test.js` and `unit/ported/slotChangeCourseFilter.test.js`). Do not copy client logic into a test.
- A refused request is asserted with the one status the API answers (for example `403`), not a list of acceptable ones. The exception is `TC-367` (invalid course type), which currently answers `500`.
- Tests that depend on a deadline create or move term dates themselves; the seeded ACTIVE term's dates are relative to the day the seed runs.
- `submitPlan` skips the "every remaining course assigned" check when `NODE_ENV` is `test`; the graduation tests switch `config.NODE_ENV` to `development` to exercise the real rule (see BUG-028).

## 4. Seed data for manual testing

Everything needed for hand testing comes from the single seed script (`npm run seed`, which empties the collections first): the five main accounts, advising and normal students, schedules, wallets, extra-hours requests with their receipts and deferred charges, swap, slot-change and mandatory-removal requests, graduation plans, exit-exam requests, schedule history, transcripts, probation history and demo notifications for the five main accounts. To repeat a demo (for example the probation warning or the advising-deadline reminder), run the seed again. The active term's advising deadline is seeded 6 days ahead, inside the 7-day reminder window, so the Req. 121 reminder can be triggered with `POST /api/schedules/reminders/evaluate`.

The full seed (`npm run seed`) and its accounts are described in [SEED_DATA_SUMMARY.md](SEED_DATA_SUMMARY.md).
