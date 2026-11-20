# Testing Guide

All backend tests live in `university-advising-system/testing/` and run with Jest. They never touch a real database: each run starts an in-memory MongoDB, seeds it with `server/seed/seed.js`, and gives every test file its own copy.

## 1. Preparation

- Node.js 18 or newer and the installed dependencies (`npm install` at `university-advising-system/`, which also installs `mongodb-memory-server` for the server workspace).
- The first run downloads a MongoDB binary (about 100 MB) into the local cache. After that, runs work offline.
- No `.env` values are needed for the tests: the test setup (`testing/setup/perFile.js`) sets `NODE_ENV=test`, a test `JWT_SECRET`, and clears the mail credentials so the email service uses its console fallback (no mail is ever sent).
- Mongo, Gmail, Google OAuth and the payment gateway are never contacted. The calendar tests stub `fetch`.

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

The master list of test cases is `testing/TEST_MASTER.xlsx` (468 cases: the 349 from `test cases - ACL.xlsx` plus 119 from the gap analysis, with the accounts and data to use). Every automated test has its test-case ID in its title (`TC-097: ...`, `DB-02: ...`, `X-03: ...`), so a search for the ID finds the test. Regenerate the workbook (it re-scans the tests) with:

```powershell
python -X utf8 university-advising-system/testing/tools/build_workbook.py "C:\path\to\test cases - ACL.xlsx"
```

Sheets: Test Cases (with test data, automation status and file), Test Accounts, Seed - Advising Students, Seed - Terms, Seed - Additions, Gap - Resolutions, NFR - DB - Cross-cutting, Traceability (requirement -> cases), Known Bugs.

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
| `integration/history` | Reqs 122-126: pending-work data, schedule activity history |
| `integration/security` | X-01/X-02: route-by-role matrix (`rbac.test.js`) |
| `integration/crosscutting` | DB-01..DB-07 (seed content), X-01..X-10 |
| `integration/misc` | remaining single cases |
| `unit` | pure logic and PDF/email rendering, plus the standalone scripts that used to live in `tests/` |

### Known failures

Backend bugs the tests found are registered with `knownBug(...)` (Jest `test.failing`): the run stays green, and the test fails as soon as the bug is fixed. All of them are described in `testing/BUG_REPORT.md`. Manual-only cases (UI layout, browser back button, client-side CSV export) are marked in the workbook.

### Environment notes

- Tests that depend on a deadline create or move term dates themselves; the seeded ACTIVE term's dates are relative to the day the seed runs.
- `submitPlan` skips the "every remaining course assigned" check when `NODE_ENV` is `test`; the graduation tests switch `config.NODE_ENV` to `development` to exercise the real rule (see BUG-028).

## 4. Manual seeding helpers (for hand testing, not for Jest)

`university-advising-system/server/seed/scripts/` holds helpers for a real development database: `seedProfiles.js` (prints JWT tokens), `seedNotifications.js`, `seedTranscripts.js`, `seedWallet.js`, `seedTestingStudent.js`, `linkTemplateSlots.js`, `resetProbationDemo.js`, `resetAdvisingReminderDemo.js`. Run them from the repo root, for example:

```powershell
node university-advising-system/server/seed/scripts/seedProfiles.js
```

The full seed (`npm run seed`) and its accounts are described in [SEED_DATA_SUMMARY.md](SEED_DATA_SUMMARY.md).
