# Stage 3 - CSS / code inventory

Measured on `client/src` before any restructuring.

## Scale
- 167 `.jsx` files, 46 CSS files (~19,250 lines), 929 inline `style={{}}` uses in 90 files, 465 `!important`.
- ~211 distinct hex colors; the same ~25 are used in nearly every file.
- Font sizes in use: 11, 12, 12.5, 13, 13.5, 14, 15, 16, 18, 20, 22px (13px alone has 183 uses). Radii: 6, 8, 10, 12, 14, 16, 20, 999/9999px, 50%.

## Palette duplication
The same palette is copy-pasted under different prefixes: `--admin-*` (adminUI.css, adminLayout.css, advisorLayout.css, AdvisingScheduleBuilder.css, ...), `--asb-*`, `--gp-*`, `--sf-*`, `--sfd-*`, `--acct-*`, plus a blue `--primary` set in `index.css` that nothing standard uses.
Two real colour families exist:
1. **Neutral-warm** (`#171717` ink, `#737373` muted, `#e8e6e0` border, `#f7f7f4` canvas, `#f4e7a1` accent) - layouts, tables, buttons, most pages.
2. **Material-warm** (`#1e1b13` ink, `#4b4739` body, `#7c7767` muted, `#cdc6b4` border, `#6d5e0f` primary) - account/profile pages, students filter drawer/bar.
Both are now in `src/styles/tokens.css` exactly as rendered, so neither standard page changes.

**Decision for you (does not block next step):** snapping family 2 onto family 1 (e.g. `#1e1b13` -> `#171717`) would remove ~9 tokens but shifts text/border colours by a few RGB steps on the profile pages and filter drawer. Default: keep both, pixel-identical.

## Structural duplication
- Four role layouts (`AdminLayout`, `AdvisorLayout`, `CoordinatorLayout`, `StudentLayout`) and four near-identical layout CSS files (325-356 lines each, ~1,375 total): each has its own sidebar, top bar, account menu and logout dialog. Target: one `AppLayout` + one `Sidebar`/`AccountMenu`/`ConfirmDialog` driven by a per-role nav config, with a single `layout.css`.
- Same-named files in different folders (13): `ProfilePage`, `StudentsPage`, `StudentDetailsPage`, `RequestsPage`, `CoursesPage`, `GraduationPlansPage`, `ExitExamRequestsPage`, `ExtraHoursRequestsPage`, `ExtraHoursFinancialsPage`, `SlotChangeRequestsPage`, `SlotChangeRequestDetailsPage`, `GraduationPlan`, `StudentManagement`. Most are per-role thin pages over shared views; the shared view moves to `components/features/`, role pages stay as thin wrappers.
- Big CSS files that are really several features: `adminOfferings.css` (2,997 lines), `adminCourses.css` (1,806), `AdvisingScheduleBuilder.css` (1,454), `extraHours.css` (1,087), `adminUI.css` (828).
- Role-prefixed class families: `admin-*` ~1,125 classes, `asb-*` 164, `coordinator-*` 159, `student-*` 155, `gp-*` 117, `advisor-*` 69. `admin-*` is used by non-admin pages too, so the name already misleads.

## Inline-style hotspots (Stage 5 order)
`StudentManagement.jsx` 131, `AdvisingScheduleBuilder.jsx` 120, `student/RequestsPage.jsx` 55, `StudentFinancialHub.jsx` 50, `TranscriptPage.jsx` 43, `WeeklySchedule.jsx` 40, `Payment.jsx` 36, `ExtraHoursDecisionHistory.jsx` 32, `advisor/GraduationPlansPage.jsx` 27, `WalletPage.jsx` 26, `advisor/ExitExamRequestsPage.jsx` 26.
Note `WeeklySchedule.jsx` is a standard page: its inline styles must move to CSS with no visual change.

## What Stage 3 added (no existing file's behaviour changed)
- `src/styles/tokens.css` - colour, type, radius, shadow, spacing tokens (values copied, not invented).
- `src/styles/themes/` - the six Material 3 files as inert optional themes + README.
- `src/index.css` - one added line importing the tokens. `vite build` passes.

## Proposed next order (Stage 4)
1. Shared primitives into `src/styles/` (`base.css`, `components/buttons|tables|forms|cards|badges|modals|alerts|tabs|filters.css`) with generic BEM-style names, adopted first by standard components, re-capturing `after/` screenshots each time.
2. Collapse the four layouts into one.
3. Move per-page CSS beside its page; delete dead rules.
