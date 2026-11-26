# Styling Conventions

How the client's CSS is organized and the rules to follow when adding or changing UI. These rules came out of the frontend refactor; the design guidance itself is in `agents/UI_UX_DESIGN_GUIDELINES.md`.

## 1. Where styles live

| Location | Holds | Loaded |
| :--- | :--- | :--- |
| `client/src/styles/tokens.css` | Design tokens (colours, type, radius, shadow, spacing) | `styles/main.css` |
| `client/src/styles/components/*.css` | Shared component styles: `button`, `table`, `filter-bar`, `filter-drawer`, `account-menu`, `confirm-dialog`, `search-field`, `select-filter` | `main.css` (button, filter bar, filter drawer) or by the component that renders them |
| `client/src/styles/layout/app-shell.css` | Sidebar, navigation, top bar, content area | `components/layout/AppShell.jsx` |
| `client/src/styles/legacy-aliases.css` | The old `--admin-*` variables, defined from the tokens | `AppShell.jsx` |
| `client/src/styles/themes/` | Optional Material 3 theme exports | Not loaded |
| `<Component>.css` next to a component or page | Layout and content styles specific to that file | The component itself |
| `client/src/index.css` | Resets and the shared error-banner rule | `main.jsx` |

`main.jsx` imports `styles/main.css` before `App`, so shared styles are first in the cascade and page CSS adds layout on top.

## 2. Tokens

All values are defined once in `tokens.css`; use the variable, not the literal.

- **Colours, neutral family**: `--color-ink`, `--color-body`, `--color-muted`, `--color-faint`, `--color-label`, `--color-canvas`, `--color-surface`, `--color-surface-tint`, `--color-border`, `--color-border-input`, accents (`--color-accent`, `-hover`, `-strong`, `-bright`, `-soft`) and status colours (`--color-danger`, `--color-success`, `--color-warning`, each with `-border` and `-bg`).
- **Colours, warm family**: `--color-ink-warm`, `--color-body-warm`, `--color-muted-warm`, `--color-border-warm`, `--color-divider-warm`, `--color-hover-warm`, `--color-primary`, `--color-primary-container`, `--color-primary-hover` (darker olive, hover of every olive button), `--color-danger-strong`, `--color-danger-container`, `--color-status-active` (green text and dots for Active and Good Academic Standing) and `--color-toggle-on` (fill of a switched-on toggle). The account/profile pages, the tables and the filter bar and drawer use this family. The two families are intentionally separate because the standard pages use both; merging them would shift text and border colours slightly.
- **Type**: `--font-sans`, `--text-2xs` to `--text-2xl`, `--text-page-title`.
- **Radius**: `--radius-xs` (6px) to `--radius-2xl`, `--radius-pill`.
- **Shadow**: `--shadow-card`, `--shadow-hover`, `--shadow-overlay`.
- **Spacing**: `--space-1` (4px) to `--space-8` (32px).

`legacy-aliases.css` defines the 31 old `--admin-*` variables on `.app-shell` from these tokens. Older page stylesheets still read them. When a stylesheet is migrated to tokens, delete the alias lines nothing uses any more.

Role differences are scoped, not duplicated: `.app-shell[data-role='admin']` carries the few administrator-only rules.

## 3. Shared classes

Use these instead of writing new rules.

**Buttons** (`styles/components/button.css`)
- `btn` plus one variant: `btn--primary` (black, the one main action of a view), `btn--secondary` (white outline: cancel and secondary actions), `btn--outline` (white with a black border: a secondary action beside a primary one, for example Save draft beside Send for review), `btn--accent` (yellow emphasis, for example dashboard shortcuts), `btn--danger`, `btn--success` (soft tinted). Sizes: default 40px, `btn--sm` 34px, `btn--xs` 28px. `--btn-width` sets a fixed width. The olive buttons of the administrator pages (Apply Filters, Save, Create, Next, Offer Course, dialog confirm) share one hover colour, see "Olive button hover" below.
- `chip` (with `is-active`) for filter and view toggles; `icon-btn` (with `icon-btn--lg` in table rows, `icon-btn--outlined` for a stand-alone icon button that shows its border at rest, and `is-danger`) for icon-only actions.

**Tables** (`styles/components/table.css`): render through `components/common/Table/Table.jsx`, which outputs `data-table`, `data-table__table`, `data-table__row`. Add `data-table--card` only where the older roomy card look must be kept.

**Date picker** (`components/common/DatePicker/DatePicker.jsx`, `styles/components/date-picker.css`): the app never uses the browser's `<input type="date">`, because its calendar is drawn by the browser and cannot follow the colour scheme. `DatePicker` (`value` as `YYYY-MM-DD`, `onChange(iso)`, `min`, `max`, `clearable`, `placeholder`, `ariaLabel`) has a 40px trigger with a calendar icon showing the date ("Nov 24, 2026") and a calendar in the scheme: white, 1px #cdc6b4 outline, 8px corners, hover #faf3e5, the selected day olive (#6d5e0f), today ringed in olive, days outside min / max faded. The week starts on Saturday (Friday is the last column). Arrow keys move by a day or a week, Page Up / Page Down by a month, Enter chooses, Escape closes; Today and Clear are under the days. It is used by the From and To filters of the activity history pages.

**Dropdowns** (`components/common/Dropdown/Dropdown.jsx`, `styles/components/dropdown.css`): the app never uses the browser's own `<select>` (its list is plain white and blue and ignores typing). Every dropdown is `Dropdown` (`options: [{ value, label, disabled? }]`, `value`, `onChange(value)`, `placeholder`, `noun`, `clearable`, `disabled`, `searchable`, `ariaLabel`): a 40px trigger with the filter-bar control look, and a menu with the look of the course picker of the offering form (white, 1px #cdc6b4 outline, 8px corners, hover #faf3e5, selected #fcf9ec). A list of more than 6 options adds a search box and the count ("77 courses in catalogue (31 matching)"); typing on the closed trigger opens the search (or jumps to the option that starts with the letter in a short list); arrows, Enter and Escape work. `Filter` (the labelled dropdown of filter bars) wraps it. Do not wrap a dropdown in a `<label>`: a click in the menu would count as a click on the label.

**Filters**: `filter-bar` with `filter-bar__field` (`--grow`, `--fixed`, `--wide`) and `filter-bar__actions`; `active-filters` with `active-filters__chip` and `active-filters__clear`; the drawer through `FilterDrawer` and `FilterTrigger`.

**Status text** (`components/common/StatusText/StatusText.jsx`, `styles/components/status-text.css`): a status is coloured text with an 8px dot and no pill: `active` green, `pending` olive, `danger` red, `muted` grey. The swap requests table uses it (Open olive, Completed green, Withdrawn and Expired red). `workflowStatusTone(status)` (same file) colours a student's workflow status: Schedule Assigned, Swap Completed and Processed green; Swap Request Open, Ready for Student Review, Change Request Pending, Pending Approval, Awaiting Payment Choice and Ready to Process olive; Swap Withdrawn, Swap Expired and Reopened red; Not Started, Draft and Deferred to Next Installment grey. A status written inside a details field (Academic standing, Workflow status, the profile's Schedule status, an offering's Publication status: green Published, grey Draft, red Conflict) is coloured text with no dot (`acct-status--active | danger | pending | muted`); a status that stands on its own, such as Active beside the name, keeps its dot. The administrator's student details page shows the workflow status on the Workflow details tab. **Download as PDF**: every download is the icon-only `components/common/DownloadIconButton/DownloadIconButton.jsx` (no words), and it downloads immediately instead of opening a preview; a user who wants a preview uses the browser's own print. The Academic Records page (advisor, coordinator and advising student) uses it for the transcript; it fetches the PDF from the server and saves it, and shows an error message if that fails. A schedule card with a finished schedule has the download icon at its top right (`components/schedule/DownloadScheduleButton.jsx`, used by the weekly schedule and the student profile calendar); it builds the PDF itself with jsPDF (`utils/schedulePdf.js`, loaded on demand: the card title as the page header with the university logo at the right and a black, red and gold stripe across the top, then the weekly grid, A4 landscape) and saves it at once with no print preview. The print rules below only apply when a user prints the page with the browser's own print. They in `adminSchedule.css` collapse `.app-shell` to zero height and position the card absolutely against the page (with `!important`, because `.weekly-schedule-print-target.acct-schedule__card` sets `position: relative` on screen), so the hidden page content cannot push the card onto a second page (this caused a blank first page on the student dashboard). The card title ("Group 3 · Winter 2026") prints as the page header: 24px, bold, with a bottom border. **Schedule grid** (`components/schedule/ScheduleGrid.jsx`, styles `components/schedule/adminSchedule.css`): every read-only weekly schedule uses one grid, taken from the schedule card on the administrator's student details page. Structure: a card whose title is "Group 3 · Winter 2026" once processed or "Winter 2026 · Draft" before (`scheduleCardTitle`), tools as icons at the top right of the card, then a table with a "Day  Slot" header row and the five time slots; a day without classes is one "Free" cell; a booked cell has the #fcf9ec tint and shows the bold course code, the course name, the type (Lecture, Tutorial, Lab) and the room, plus the group and instructor where a view asks for them. Rooms are stored upper case ("B3.101 LAB") and shown as "B3.101 Lab" (`formatRoom`). Interactive builder grids (`TemplateGrid`) share the days, slots and table styles. **Where the shared grid was applied** (each used its own copy of the table before): `pages/administrator/StudentDetailsPage.jsx` (reference, now uses the component), `components/schedule/WeeklySchedule.jsx` (student, advisor, coordinator and administrator schedule pages; every role now gets the card look with the title in the card, no "My Weekly Schedule" heading or eyebrow, and the course name in each cell), `components/common/ProfileView/ProfileSchedule.jsx` (profile calendar: title was "Weekly Calendar" plus a subtitle), `components/common/ScheduleActivityHistory/ScheduleActivityDetails.jsx` (history snapshot, with group and instructor), `components/student/SwapScheduleCarousel.jsx` (swap pages) and `pages/student/StudentRegisteredCourseSlots.jsx` (registered course slots).

**Messages** (`styles/components/message.css`, `components/common/Message/Message.jsx`): every success and error message has one design: full width of the page content (the same width as the table or card under it), 8px radius, 1px border, no shadow, 14px text; error = pale red fill #fff8f8, border #f1caca, text #a12c2c (the student weekly schedule's error is the reference); success = pale green fill #f4fbf5, border #cce3d2, text #326343; warning / information = the theme's warm container #f4eddf with border #cdc6b4 and olive text #6d5e0f (never yellow); an optional bold lead-in (the title) followed by the text on the same line, and a 32px dismiss button like the Filters panel's. Messages from actions use `useToast()`: `showSuccess(message, title?)` and `showError(message, title?)` show one message at a time. By default it appears in the slot at the top of the page (`MessageSlot` in `AppShell`, sticky so it is never scrolled away). A page with a toolbar and a table puts `<MessageSlot inline />` between them, so the message appears directly above the table it is about (the shell's slot then stays empty); this is done on Users, Academic Terms, Course Catalog, Course Offerings and Schedule Swap Requests; a success disappears after 7 seconds and an error after 12, or when dismissed, and a message older than 1.5 seconds is cleared when you change page. Pages without the shell (sign in) get the same banner at the top of the screen. **Spacing**: every message sits 24px (the section spacing) away from the table, filter bar or card under it: the shell's slot has a 24px bottom margin, inline slots sit in page columns with a 24px gap, and pages with a smaller column gap (`.slot-requests` 20px, `.activity-history` 16px) give a message above their content the difference as a bottom margin (rules at the end of `message.css`). Messages that belong to a page use `<Message>` or `Notice` (a wrapper around it); older page classes (`admin-*__notice.is-error`, `*__state.is-error`, `acct-error`, ...) are aliased to the same look at the end of `message.css`. Wording: the title says what happened ("Account deactivated"), the text says which record and what follows or what to do next, and it never repeats the title. Like a notification, a message plays a sound (`utils/sounds.js`: a soft rising chime for success, a lower falling tone for an error; the notification bell's chime lives in the same file). Browsers only allow sound after the first click or key press on the page, so a message that appears before any interaction is silent. Do not add a new toast style or position.

**Dialogs and menus**: `confirm-dialog`, `account-menu` (used by the app shell). `components/common/ConfirmDialog/ConfirmDialog.jsx` is the one confirmation dialog, and every confirmation in the app uses it (logout, delete, deactivate, remove, withdraw, submit, reopen, process, swap, disconnect). Layout: an icon tile with "!" (the profile avatar's colours: #f4eddf fill, #cdc6b4 border, #1e1b13 text, 8px radius) beside a small uppercase eyebrow (the account or topic, for example "Administrator Account") and the title; the description under them; optional extra content (`children`, such as a list, a reason field or a stepper); a Cancel with a black stroke and one confirm. Props: `eyebrow`, `title`, `description`, `children`, `error`, `cancelLabel` (null for a single OK or Done button), `confirmLabel`, `secondaryLabel`, `tone` (`danger` red outline, `primary` olive, `dark` black), `busy`, `confirmDisabled`, `onDismiss` (what Escape and a backdrop click do; defaults to `onCancel`, for dialogs whose Cancel button is a real choice such as Leave). Pages that keep their dialog in one state object (`{ isOpen, title, message, type, onConfirm }`) render it with `StateConfirmDialog`, exported from the same file. It renders in a portal on `document.body`, so it is always centred on the screen whatever page it is opened from. Do not write a new modal frame for a confirmation; use this component. **Olive button hover**: every olive button (Apply Filters, Save / Create / Next, Offer Course, dialog primary confirm, Upload) darkens to `--color-primary-hover` (#5a4d0c) on hover through one shared rule at the end of `styles/components/button.css`. Add a new olive button's selector to that rule instead of writing a hover of its own. **Transfer icons** (`components/common/TransferIcons/TransferIcons.jsx`, one drawing each): download is an arrow pointing down onto a base line, upload an arrow pointing up from a base line, export an arrow pointing up out of an open box (tray), import an arrow pointing down into the tray. Icon-only controls are the components `DownloadIconButton`, `UploadIconButton`, `ExportIconButton` and `ImportIconButton` (all `icon-btn`; add `filter-bar__icon-btn` at the end of a filter bar): export is used on Activity History and Extra Hours financials, import on the Course Catalog, download on the schedule cards and Academic Records. Text buttons (Download as PDF, Download .ics, Upload, receipt and transcript downloads) put the glyph before the label with `transfer-icon--inline`. Do not draw a new arrow icon for these actions. **Switch**: `switch` + `switch__knob` (`styles/components/switch.css`) for two-state values such as published or active; on = light green track with the status green outline and a white knob.

A page stylesheet may add layout (margin, width, grid, alignment) and state modifiers to a shared class. It must not redefine the shared look (colour, border, radius, font) of buttons, tables, chips or filter controls.

## 4. Naming

- Shared styles use generic BEM-style names (`block__element--modifier`), never a role or feature prefix. Role differences use `data-role`.
- Page and component classes use the file name in kebab-case as the block: `student-management__button-2`. When the same file name exists in several role folders (`StudentsPage`, `ProfilePage`, `RequestsPage`, `CoursesPage`, `ExitExamRequestsPage`, `StudentDetailsPage`, ...) the folder is part of the block: `student-requests-page__div-1`, `advisor-requests-page__div-1`. Without this, two pages would define the same class differently.
- The `tag-N` names (for example `payment__div-17`) were generated when inline styles were moved. Prefer a descriptive name for any new class (`payment__option`, `calendar-sync-page__pill`).
- A class must exist in the markup. Stylesheets must not hold rules for classes that no component uses.

## 5. No inline styles

Static values never go in a `style` prop; put them in the component's CSS file. A value that comes from data is passed as a CSS custom property and read by a class:

```jsx
<span className="status-badge__span-1" style={{ '--background': current.bg, '--color': current.text }}>
```

```css
.status-badge__span-1 { background: var(--background); color: var(--color); }
```

Two-state values use a modifier class instead (`is-selected`, `is-modal`, `is-active`).

## 6. Specificity

Inline styles always beat normal rules, so a few classes that replaced inline styles were written with the class doubled (`.name.name { … }`, 18 rules) to keep beating page rules such as `.extra-hours-header p` or `.app-shell__content > *`. Do the same only when a rule must win over a more specific page rule; otherwise lower the other rule's specificity.

`!important` remains in 290 declarations, mostly in older page stylesheets written to override inline styles that no longer exist. Remove them when touching that stylesheet and check the page.

## 7. Verifying a styling change

The reusable tools are in `tools/` (see [`tools/README.md`](../../tools/README.md)). `domstyles.mjs` needs `playwright-core` installed outside the project, a local Chrome, the server on port 5000, the client on port 5173 and the seeded database.

| Script | Use |
| :--- | :--- |
| `domstyles.mjs` + `domcmp.mjs` | Per-element computed-style snapshot of many page states. Take a snapshot before the change and one after, then compare them with `domcmp.mjs`. It is class-name agnostic, so it proves that moving a style did not change the result. |
| `dead-css.mjs` | Lists (or removes with `--write`) rules whose classes appear in no source file. |
| `gen-client-tree.mjs`, `gen-page-map.mjs`, `verifydocs.mjs` | Regenerate and check `docs/file_structure/client_structure.md` and `docs/frontend/page_map.md`. |

## 8. Known leftovers

- The payment receipt (`PaymentReceipt.jsx`), reachable only after a completed payment, was converted by hand and not covered by the snapshot tests.
- `legacy-aliases.css` and the `!important` declarations are still to be retired page by page.
