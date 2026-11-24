# Agent Instructions - University Advising System

These instructions apply to every AI agent or assistant (Claude, Codex, Copilot, Antigravity and others) working in this repository. Read this file first. Where an agent supports it, this file is the single source of truth: do not keep separate rule files elsewhere.

Related files:

- [`tools/README.md`](tools/README.md) - reusable maintenance scripts: regenerate the client file tree, the page map and the API endpoint index (`gen-client-tree.mjs`, `gen-page-map.mjs`, `gen-api-index.mjs`), check the docs against the code (`verifydocs.mjs`), find dead CSS (`dead-css.mjs`) and compare UI computed styles before and after a refactor (`domstyles.mjs`, `domcmp.mjs`). Use them instead of writing new one-off scripts.
- [`agents/UI_UX_DESIGN_GUIDELINES.md`](agents/UI_UX_DESIGN_GUIDELINES.md) - mandatory design system and anti-"AI slop" rules. Read it before writing, changing or reviewing any frontend component, layout, modal, form or style.

## 1. Hard Rules

1. **NEVER run git commands.** This includes read-only ones (`git status`, `git diff`, `git log`, `git check-ignore`) and anything that changes history or the remote (`git add`, `git commit`, `git push`, `git pull`, `git checkout`, `git stash`, `git reset`, `git merge`, `git rebase`). The user handles all version control. Inspect the project with the file tools and the filesystem instead.
2. **Writing code locally is fine.** Changes stay in the working tree for the user to review.
3. **Update the documentation after every change.** Any change to code, routes, models, seed data, tests or configuration must be followed, in the same task, by the matching documentation update (see section 3). A change is not finished until the docs match it.
4. **Do not change behavior during a refactor** unless the user asked for a behavior change. Say so when a request would change behavior.
5. **Ask before destructive actions** (deleting files, emptying or reseeding a real database, overwriting data). Tests use an in-memory database and never touch real data.
6. **Never commit secrets.** `.env` files stay local; use `server/.env.example` for the list of variables.

## 2. Working in the Codebase

- **Layout**: `university-advising-system/client` (React + Vite), `university-advising-system/server` (Express + Mongoose), `university-advising-system/testing` (Jest), `docs/` (all documentation), `requirements.xlsx` (the source of truth for requirements).
- **Navigation**: use `docs/file_structure/` and `docs/frontend/page_map.md` to find files, routes and components instead of scanning the whole repository. Ignore `node_modules`, `dist` and lockfiles.
- **Backend conventions**: files are camelCase with a layer suffix (`<feature>Controller.js`, `<feature>Routes.js`, `<feature>Service.js`, `<name>Middleware.js`, `<feature>Validator.js`); models are PascalCase. Flow is route -> controller -> service -> model. Controllers export handlers as `exports.<handler>`; routes and middleware use `module.exports`. Every file starts with `// Requirements: <numbers> - <topic>`; controller handlers carry `// Req. <numbers>`.
- **Responses** use `utils/response.js` (`{ success, message, data }`). Status values come from `server/constants/statuses.js` (copied from `requirements.xlsx`) and `Student.workflowStatus` is written only through `utils/workflowStatus.js`.
- **Frontend conventions**: follow `docs/frontend/styling.md` (design tokens, shared components, no inline styles) and `agents/UI_UX_DESIGN_GUIDELINES.md`.
- **Tests**: `npm test` (from `university-advising-system/`) must pass before a task is reported as done. New behavior needs a test named after its test-case ID, and `testing/TEST_MASTER.xlsx` is rebuilt with `python testing/tools/build_workbook.py`.
- **A change in behavior updates the tests in the same task.** When a request, a pull from `main` or another developer's change alters how the code behaves (a new validation rule, a different status, an extra call a test's mocks do not expect), update the existing tests that describe the old behavior so they match the new one, and add tests for anything new. Check the docs (`docs/api/`, `docs/file_details/`) first: if they describe the new behavior, the test is out of date, not the code. Never loosen or delete an assertion just to make a failing test pass, and never change application code to satisfy an outdated test. Say in the report which tests were updated and why.
- **Report honestly**: say what was run, what failed and what was not verified.

## 3. Documentation Must Follow Every Change

After every change, update everything the change touches:

| Change | Update |
| :--- | :--- |
| Added, moved, renamed or deleted a file | `docs/file_structure/` (`server_structure.md`, `client_structure.md`, `testing_structure.md`, `structure.md`); the client tree and page map can be regenerated with `tools/gen-client-tree.mjs --write` and `tools/gen-page-map.mjs --write`, then checked with `tools/verifydocs.mjs` |
| Route, controller, service, model or middleware logic | `docs/file_details/server/` and `docs/api/` (inputs, logic, returns, status codes, auth); regenerate `docs/api/endpoint_index.md` with `tools/gen-api-index.mjs --write` after any route change |
| Page, component, hook, context or client service | `docs/file_details/client/` and `docs/frontend/` |
| Seed data, accounts, test cases or test setup | `docs/testing/` (`README.md`, `SEED_DATA_SUMMARY.md`), `testing/TEST_MASTER.xlsx` |
| Bug fixed or found | `university-advising-system/testing/BUG_REPORT.md` |
| Setup, scripts, features, known issues, dependencies | root `README.md` (Build Status, Features, Installation) |

Remove documentation of anything that was deleted. Never leave a doc describing code that no longer exists.

## 4. Total Project Documentation Sync Protocol

Whenever a request is made to update the whole project documentation, the following protocol must be followed. This is a staged process; do not proceed to the next stage until the current one is verified and approved.

### 1. Objective
Ensure the documentation is a "living mirror" of the code. No file, route, or component should exist in the source code without a corresponding entry in the documentation.

### 2. Documentation Hierarchy & Standards

**Stage 0: Visual Structure (`docs/file_structure/`)**
- **Pattern**: Updated ASCII tree representations.
- **Files**: `structure.md`, `client_structure.md`, `server_structure.md`.
- **Requirement**: Must accurately list every directory and file in the `university-advising-system` folder.

**Stage 1: File Details (`docs/file_details/`)**
- **Pattern**: Trace-Based approach: **Route $\rightarrow$ Controller $\rightarrow$ Service $\rightarrow$ Model $\rightarrow$ Middleware**.
- **Detail Level**: For every function/method, document:
    - **Inputs**: Exact request body or function arguments.
    - **Logic**: Step-by-step business rules.
    - **Returns**: Success response structure and specific error codes.
- **Grouping**: Organize files into logical "Feature Groups".

**Stage 2: API Reference (`docs/api/`)**
- **Pattern**: Technical specification of the HTTP contract.
- **Detail Level**: Include Base URLs, Auth requirements, exact JSON examples, and all possible status codes.

**Stage, 3: Testing Guide (`docs/testing/`)**
- **Pattern**: Preparation $\rightarrow$ Execution $\rightarrow$ Verification.
- **Detail Level**: Update seeding scripts, env requirements, and the test matrix (Script $\rightarrow$ Goal).

**Stage 4: Frontend & Page Mapping (`docs/frontend/` & `docs/file_details/client/`)**
- **Pattern**: **Page $\rightarrow$ Component $\rightarrow$ Service $\rightarrow$ API Endpoint**.
- **Detail Level**: Document UI logic, state management (Context/Hooks), and backend mapping.

**Stage 5: Root README.md**
- **Standard**: Professional template including Motivation, Tech Stack, Installation, and high-level features.

### 3. Execution Workflow
1. **Audit**: Run `ls -R` on source directories to identify changes.
2. **Analyze**: `Read` the actual source code of any changed files immediately before updating the doc. **Never rely on memory for code logic.**
3. **Clean**: Remove legacy/redundant documentation files.
4. **Verify**: Cross-reference final docs against the filesystem.

### 4. Quality Constraints
- **No Hedging**: Be explicit. Use "The `login` function in `authController.js` handles X" instead of "Some functions handle X."
- **Consistency**: Use consistent naming across all documents.
- **Developer-Centric**: Write as if for a developer who has never seen the code.
