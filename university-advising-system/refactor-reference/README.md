# Refactor reference screenshots

Visual baseline captured **before** the frontend refactor. Desktop only (1440x900 viewport; pages are full-page, overlays and drawers are viewport shots).

- `before/<role>/<page>.png` - baseline. `before/_capture-log.tsv` maps each file to the URL it was taken from.
- `after/` - re-captured after each refactor stage with the same script, then compared against `before/`.
- `tools/capture.mjs`, `tools/lib.mjs` - the capture script (Playwright core + local Chrome). Needs `playwright-core` installed somewhere outside the project (not a project dependency), the server on :5000, the client on :5173, and the seeded DB.

Seed accounts used: admin, coordinator, advisor (Mina Abdelmassih) and student (Ahmed Ali) from `docs/testing/SEED_DATA_SUMMARY.md`.

## Standard pages -> files

| Standard | Files |
|---|---|
| Login | auth/login |
| Reset password | auth/reset-password (also forgot-password, setup-password) |
| Sidebars | any role page, e.g. admin/dashboard, coordinator/dashboard, advisor/dashboard, student/dashboard |
| Account overlay | `<role>/overlay-account` |
| Logout confirmation | `<role>/overlay-logout-confirm` |
| Notification overlay / page | `<role>/overlay-notifications`, `<role>/notifications` |
| Profile pages | `<role>/profile` |
| Students page + filters | admin/students, coordinator/students, advisor/students, `<role>/students-filter-open` |
| Users page (admin) | admin/users |
| Advisors page (coordinator) | coordinator/advisors |
| Student details (admin) | admin/student-details |
| Group schedules | coordinator/schedule-templates (one template created in the local DB: CS, Semester 3, Group 1, 11 slots) |
| Assign students | coordinator/assign-students |
| Weekly schedule | student/weekly-schedule, admin/coordinator/advisor weekly-schedule |
| Registered courses | student/registered-courses, student/registered-course-slots |
| Schedule swap | student/swaps, student/swaps-request |
| Academic terms | admin/academic-terms, admin/academic-terms-new |
