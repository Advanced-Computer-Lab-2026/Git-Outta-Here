# Testing Folder Structure

`university-advising-system/testing/` holds every backend test, the test master workbook and the reports written during the test work.

```text
university-advising-system/testing/
├── jest.config.js                  # Jest config: global setup/teardown, per-file setup, module paths
├── setup/
│   ├── globalSetup.js              # Starts one in-memory MongoDB and seeds a template database with server/seed/seed.js
│   ├── globalTeardown.js           # Stops the in-memory MongoDB
│   └── perFile.js                  # Gives each test file a private copy of the seeded database; sets test env values
├── helpers/
│   ├── index.js                    # ACCOUNTS, tokenFor, api.get/post/put/patch/del, model(), connect()
│   └── factories.js                # Builders for states the seed does not contain (courses, extra-hours requests, wallets)
├── integration/                    # Express app through supertest + in-memory database, one folder per feature group
│   ├── auth/  users/  catalogue/  schedules/  advising/  finance/  graduation/  notifications/  history/
│   ├── security/                   # rbac.test.js (route x role matrix) and knownGaps.json (empty: no route lets a denied role through)
│   ├── crosscutting/  misc/        # DB-01..DB-07, X-01..X-10 and single cases
│   └── *.test.js                   # the original Jest suites (advising phases 1-3, extra hours, graduation, notifications)
├── unit/                           # Pure logic and mocks
│   └── ported/                     # The standalone scripts of the old tests/ folder, lifted into Jest unchanged
├── data/
│   ├── curriculum.json             # Course hours and prerequisites from the MET/DMET curriculum sheet
│   └── proposed_test_cases.json    # The 119 gap-analysis cases (TC-350 to TC-468)
├── tools/
│   └── build_workbook.py           # Builds TEST_MASTER.xlsx from the original workbook, the new cases, the seed and the tests
├── TEST_MASTER.xlsx                # All test cases with test data, accounts, seed reference, traceability, known bugs
├── BUG_REPORT.md                   # Backend bugs found by the tests (report only)
├── GAP_AND_SEED_REPORT.md          # Missing test cases and seed gaps found before writing the tests
├── STATUS_MAPPING.md               # Requirement status values vs the code, with the approved decisions
└── STATUS_CHANGE_LOG.md            # What changed when the status values were aligned with the requirements
```
