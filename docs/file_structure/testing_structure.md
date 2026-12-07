# Testing Folder Structure

`university-advising-system/testing/` holds every backend test, the test master workbook and the bug report.

```text
university-advising-system/testing/
├── jest.config.js                  # Jest config: global setup/teardown, per-file setup, module paths
├── setup/
│   ├── globalSetup.js              # Starts one in-memory MongoDB (a one-node replica set, for transactions) and seeds a template database with server/seed/seed.js
│   ├── globalTeardown.js           # Stops the in-memory MongoDB
│   └── perFile.js                  # Gives each test file a private copy of the seeded database; sets test env values
├── helpers/
│   ├── index.js                    # ACCOUNTS, tokenFor, api.get/post/put/patch/del, model(), connect()
│   ├── meetings.js             # Office hour and meeting set-up and a fake Google Calendar (Req. 149-155)
│   ├── factories.js                # Builders for test states (courses, extra-hours requests, wallets, passed electives) and clean-up of seeded schedules and swaps
│   └── clientSource.js             # Runs plain functions and services cut out of client source files, so tests check the real client code
├── integration/                    # Express app through supertest + in-memory database, one folder per feature group
│   ├── advisorFeedback/  auth/  users/  catalogue/  schedules/  advising/  finance/  graduation/  notifications/  history/  summer/  meetings/
│   ├── security/                   # rbac.test.js (route x role matrix)
│   ├── crosscutting/  misc/        # DB-01..DB-07, X-01..X-10 and single cases
│   └── *.test.js                   # the original Jest suites (advising phases 1-3, extra hours, graduation, notifications)
├── unit/                           # Pure logic and mocks
│   └── ported/                     # The standalone scripts of the old tests/ folder, lifted into Jest
├── data/
│   ├── curriculum.json             # Course hours and prerequisites from the MET/DMET curriculum sheet
│   ├── proposed_test_cases.json    # The 131 gap-analysis cases (TC-350 to TC-480)
│   ├── valid_test_courses.csv      # Sample course import file that passes validation
│   └── invalid_test_courses.csv    # Sample course import file that fails validation
├── tools/
│   └── build_workbook.py           # Builds TEST_MASTER.xlsx from the original workbook, the new cases, the seed and the tests
├── TEST_MASTER.xlsx                # All test cases with test data, accounts, seed reference, traceability, fixed bugs
├── BUG_REPORT.md                   # Fixed bugs and open issues, restarted with the Summer term work
```
