// Builds the client file-structure tree from the filesystem, reusing descriptions from the old doc.
// usage: node gen-client-tree.mjs [--write] [--missing]
import fs from 'fs';
import path from 'path';

const REPO = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here';
const CLIENT = `${REPO}/university-advising-system/client`;
const DOC = `${REPO}/docs/file_structure/client_structure.md`;
const WRITE = process.argv.includes('--write');
const SHOW_MISSING = process.argv.includes('--missing');

// ── 1) descriptions from the old doc, keyed by path relative to client/ ──
const old = fs.readFileSync(DOC, 'utf8').split('\r').join('').split('\n');
const oldDesc = new Map();
{
  const stack = [];
  for (const line of old) {
    const m = line.match(/^([│ ]*)(?:├── |└── )(.+?)\s*(?:# (.*))?$/);
    if (!m) continue;
    const depth = Math.floor(m[1].length / 4);
    stack.length = depth;
    const name = m[2].trim().replace(/\s+$/, '');
    stack[depth] = name;
    if (m[3] !== undefined) oldDesc.set(stack.slice(0, depth + 1).join('/').replace(/\/+/g, '/').replace(/^university-advising-system\/client\//, ''), m[3].trim());
  }
}
// old doc nested 'Button/Button.jsx' on a single line: keep keys as written; also index by basename-of-last-two
const byTail = new Map();
for (const [k, v] of oldDesc) { const parts = k.split('/'); byTail.set(parts.slice(-2).join('/'), v); }

// ── 2) descriptions for directories and for files introduced by the refactor ──
const DIR = {
  'src/components/advising/scheduleBuilder': 'Screens, cards and the state hook of the advising schedule builder',
  'src/components/common/LoadingScreen': 'Interactive loading screen (mini-game) and the route wrapper that shows it',
  'src/components/common/Message': 'The one success / error / warning message',
  'src/components/common/MiniGame': 'Mini-game page opened from the top bar',
  'src/components/common/StatusText': 'Status shown as coloured text with a dot',
  'src/pages/student/wallet': 'Student awaiting payments, transactions and receipts pages',
  'public': 'Static assets available to the browser',
  'src': 'Frontend source code',
  'src/assets': 'Static media files',
  'src/assets/icons': 'UI icons and vector graphics',
  'src/assets/images': 'Application images and logos',
  'src/components': 'Reusable UI components, grouped by domain',
  'src/components/administrator': 'Administrator-specific UI',
  'src/components/advising': 'Advising schedule builder (shared by advisor and coordinator)',
  'src/components/advisor': 'Advisor-specific UI',
  'src/components/auth': 'Authentication forms',
  'src/components/common': 'Shared components used by several roles',
  'src/components/coordinator': 'Coordinator-specific UI',
  'src/components/extraHours': 'Extra hours, payment and wallet UI',
  'src/components/graduation': 'Graduation tracking UI',
  'src/components/layout': 'App shell shared by all four roles (sidebar, top bar, account menu, logout dialog)',
  'src/components/layout/roles': 'Per-role configuration for the app shell (navigation, titles, back behaviour)',
  'src/components/schedule': 'Scheduling and modification UI',
  'src/components/student': 'Student-specific UI',
  'src/context': 'State management (React Context)',
  'src/hooks': 'Custom React hooks',
  'src/pages': 'Route-level page components, each with its own stylesheet',
  'src/pages/administrator': 'Administrator pages',
  'src/pages/advisor': 'Advisor pages',
  'src/pages/auth': 'Login and password pages',
  'src/pages/coordinator': 'Coordinator pages',
  'src/pages/student': 'Student pages',
  'src/routes': 'Navigation and access control',
  'src/services': 'API communication layer',
  'src/styles': 'Centralized styles: design tokens, shared component styles, layout and optional themes',
  'src/styles/components': 'Shared component styles (buttons, tables, filter bar, filter drawer, dialogs)',
  'src/styles/layout': 'Shared layout styles (app shell)',
  'src/styles/themes': 'Optional Material 3 theme exports, not imported by default',
  'src/utils': 'Utility helper functions',
  'src/components/administrator/ui': 'Shared administrator UI primitives (card, heading, notice, state block, pill button)',
  'src/components/common/ExtraHours': 'Extra hours request and financial record views',
  'src/components/common/MandatoryRemoval': 'Mandatory course removal request views',
  'src/components/common/SlotChangeRequests': 'Slot-change request list, details and status',
  'src/components/common/StudentDetails': 'Student details view',
  'src/components/common/Toast': 'Toast notification display',
};
const FILE = {
  'src/components/CatCursor.jsx': 'Cat animation shown at the pointer when the page address changes (mounted in App.jsx)',
  'src/components/administrator/SummerPublishDialog.jsx': 'Confirmation asking for the minimum enrolment when a Summer offering is published (Req. 132)',
  'src/components/administrator/SummerSettingsCard.jsx': 'Voting and registration card of the Summer term form (Req. 129)',
  'src/components/administrator/summerSettings.js': 'Defaults, validation and payload of the Summer term settings',
  'src/components/advising/scheduleBuilder/SummerSchedules.jsx': 'Paid Summer schedules to review and finalize, in Advising Schedules (Req. 137)',
  'src/pages/coordinator/SummerFinalizePage.jsx': 'Summer votes, enrolment and finalization of the offerings (Req. 131, 133)',
  'src/pages/student/StudentSummerRegistration.jsx': 'Summer registration, waiting lists and add summer course requests (Req. 135, 138)',
  'src/pages/student/StudentSummerVoting.jsx': 'Summer course voting (Req. 134)',
  'src/services/summerService.js': 'Summer term API calls (Req. 129-138)',
  'src/utils/summerFormat.js': 'Wording of Summer dates, money, voting state and slot times',
  'src/assets/icons/gameicon.png': 'Icon of the mini-game button in the top bar',
  'src/components/common/LoadingScreen/InteractiveLoadingScreen.jsx': 'Loading screen with a progress strip and one of three mini-games',
  'src/components/common/LoadingScreen/interactiveLoadingScreen.css': 'Styles for InteractiveLoadingScreen.jsx',
  'src/components/common/LoadingScreen/RouteLoadingGate.jsx': 'Shows the loading screen while the first requests of a page are running',
  'src/components/common/Message/Message.jsx': 'Success, error and warning message with an optional bold lead-in and dismiss button',
  'src/components/common/MiniGame/MiniGamePage.jsx': 'The mini-game as a page, with an Exit button',
  'src/components/common/StatusText/StatusText.jsx': 'Coloured status text with a dot; also the workflow status colours',
  'src/context/LoadingContext.jsx': 'Counts running requests for the loading screen',
  'src/pages/administrator/DashboardHero.jsx': 'Welcome band, list rows, next class card and helpers shared by the dashboards',
  'src/pages/administrator/adminOverview.css': 'Styles shared by all role dashboards',
  'src/pages/student/AdvisingStudentDashboard.jsx': 'Dashboard of an advising student',
  'src/pages/student/AdvisingStudentsList.css': 'Styles for the advising students list',
  'src/pages/student/NormalStudentDashboard.jsx': 'Dashboard of a normal (group schedule) student',
  'src/pages/student/StudentDashboard.jsx': 'Picks the advising or normal student dashboard from the profile',
  'src/pages/student/StudentScheduleHistoryPage.jsx': 'Slot-change requests of the signed-in student (Req 41)',
  'src/pages/student/StudentSlotChangeDetailsPage.jsx': 'One of the own slot-change requests, with withdraw while pending (Reqs 41, 42)',
  'src/pages/student/StudentSwapRequestSchedule.jsx': 'Schedule offered by an eligible swap request, with the swap action (Reqs 36, 37)',
  'src/utils/courseOrder.js': 'Sorts course codes in catalogue order',
  'src/utils/sounds.js': 'Web Audio sounds for notifications and messages',
  'src/components/administrator/ui/AdminCard.jsx': 'White card surface used on administrator pages',
  'src/components/administrator/ui/index.jsx': 'Exports the shared administrator primitives (loads adminUI.css)',
  'src/components/administrator/ui/Notice.jsx': 'Alert banner (error, success, warning)',
  'src/components/administrator/ui/PageHeading.jsx': 'Eyebrow, title and subtitle header block',
  'src/components/administrator/ui/PillButton.jsx': 'Call-to-action button (primary, neutral, danger) built on the shared .btn classes',
  'src/components/administrator/ui/StateBlock.jsx': 'Centered placeholder for loading and empty states',
  'src/components/administrator/ui/adminUI.css': 'Card, heading, notice and state-block styles for the administrator primitives',
  'src/components/administrator/CourseSlotSchedule.jsx': 'Weekly grid of a course offering\'s slots (maps start times to the five timetable slots)',
  'src/components/administrator/TermForm.jsx': 'Create / edit form for an academic term, with suggested dates',
  'src/components/administrator/termUtils.js': 'Helpers for academic terms: season and year parsing, default dates',
  'src/components/advising/AdvisingScheduleBuilder.jsx': 'Advising schedule builder used by advisors and coordinators (Reqs 70-82, 123)',
  'src/components/advisor/AdvisorStudentsCard.jsx': '"My students" card on the advisor profile (up to five advisees)',
  'src/components/common/ExtraHours/ExtraHoursFinancialsView.jsx': 'Financial records of extra hours: search, filter, export, refund (coordinator and administrator)',
  'src/components/common/ExtraHours/ExtraHoursRequestsPage.jsx': 'Extra hours request list with search and filters (coordinator)',
  'src/components/common/MandatoryRemoval/MandatoryRemovalRequestDetails.jsx': 'Details of one mandatory course removal request',
  'src/components/common/MandatoryRemoval/MandatoryRemovalStatus.jsx': 'Status badge for mandatory removal requests',
  'src/components/common/ProfileView/AccountProfileView.jsx': 'Account profile card shared by all roles; exports the active-term hook',
  'src/components/common/ProfileView/ProfileSchedule.jsx': 'Read-only weekly calendar of a student\'s finalized schedule',
  'src/components/common/ProfileView/RecentActivityCard.jsx': '"Recent Activity" card on coordinator and administrator profiles',
  'src/components/common/ScheduleActivityHistory/ScheduleActivityDetails.jsx': 'Details of one schedule activity entry',
  'src/components/common/ScheduleActivityHistory/ScheduleActivityHistory.jsx': 'Activity history list for schedule processing and reopening',
  'src/components/common/ScheduleHistory/ScheduleHistory.jsx': 'Processing and reopening history for one student (Req 123)',
  'src/components/common/SlotChangeRequests/SlotChangeRequestDetails.jsx': 'One slot-change request with timetable comparison and approve / reject',
  'src/components/common/SlotChangeRequests/SlotChangeRequestsPage.jsx': 'Slot-change request list shared by advisor and coordinator',
  'src/components/common/SlotChangeRequests/SlotChangeStatus.jsx': 'Status badge for slot-change requests',
  'src/components/common/SlotChangeRequests/SlotRequestDetailsModal.jsx': 'Modal with the details of a student\'s slot-change request',
  'src/components/common/StudentDetails/StudentDetailsView.jsx': 'Student details view shared by administrator and coordinator',
  'src/components/common/Toast/ToastContainer.jsx': 'Renders the current toast notification',
  'src/components/extraHours/ExtraHoursDecisionHistory.jsx': 'Status and decision history of an extra hours request (Req 95)',
  'src/components/graduation/PlanDetailsDrawer.jsx': 'Read-only drawer with one graduation plan and the coordinator\'s decision',
  'src/components/graduation/SubmittedPlansView.jsx': 'Submitted graduation plans list (Reqs 110-112)',
  'src/components/schedule/TemplateGrid.jsx': 'Weekly grid used to build and show schedule templates',
  'src/components/schedule/TemplateStudents.jsx': 'Assign Students page for a schedule template',
  'src/components/student/SwapScheduleCarousel.jsx': 'One-at-a-time schedule carousel used on the swap pages',
  'src/context/ToastContext.jsx': 'Global toast notification state',
  'src/pages/administrator/activityLog.jsx': 'Administrator activity history page',
  'src/pages/administrator/ExtraHoursFinancialsPage.jsx': 'Administrator extra hours financial records',
  'src/pages/administrator/StudentScheduleHistoryPage.jsx': 'Scheduling history of one student (Req 123)',
  'src/pages/advisor/ExitExamRequestsPage.jsx': 'Advisor exit exam requests list and creation workspace',
  'src/pages/advisor/ExtraHoursRequestsPage.jsx': 'Advisor extra hours requests list and creation workspace',
  'src/pages/advisor/SlotChangeRequestDetailsPage.jsx': 'Details of one slot-change request (advisor)',
  'src/pages/advisor/SlotChangeRequestsPage.jsx': 'Slot-change requests of the advisor\'s own advisees',
  'src/pages/advisor/StudentAcademicRecordsPage.jsx': 'Academic records of one student (also used by coordinator and student)',
  'src/pages/coordinator/CoordinatorExtraHoursPage.jsx': 'Coordinator view of extra hours requests (Reqs 84-87)',
  'src/pages/coordinator/ExitExamRequestsPage.jsx': 'Coordinator exit exam request review (Req 109)',
  'src/pages/coordinator/ExtraHoursFinancialsPage.jsx': 'Coordinator extra hours financial records',
  'src/pages/coordinator/MandatoryRemovalRequestDetailsPage.jsx': 'Details of one mandatory course removal request',
  'src/pages/coordinator/MandatoryRemovalRequestsPage.jsx': 'Mandatory course removal requests list',
  'src/pages/coordinator/PendingWorkDashboard.jsx': 'Pending requests across all types, groupable by student type, request type or advisor',
  'src/pages/coordinator/SlotChangeRequestDetailsPage.jsx': 'Details of one slot-change request (coordinator)',
  'src/pages/coordinator/SlotChangeRequestsPage.jsx': 'Slot-change requests across all advisors',
  'src/pages/student/StudentExtraHoursPage.jsx': 'Student extra hours request list (legacy page)',
  'src/pages/student/StudentFinancialHub.jsx': 'Wallet and extra hours hub (wallet or extra-hours mode)',
  'src/pages/student/StudentRegisteredCourses.jsx': 'Registered courses list',
  'src/pages/student/StudentRegisteredCourseSlots.jsx': 'Slots of one registered course',
  'src/pages/student/StudentRequestSwap.jsx': 'Create a schedule swap request',
  'src/pages/student/StudentSwaps.jsx': 'Schedule swap requests (my requests and eligible requests)',
  'src/services/activitylogService.js': 'API calls for the activity log',
  'src/utils/extraHoursFinancialCsv.js': 'Builds the CSV export of extra hours financial records',
  'src/utils/extraHoursFormat.js': 'Shared formatting helpers for the extra hours flow',
  'src/utils/graduationFormat.js': 'Labels and formatting helpers for graduation plans',

  'index.html': 'HTML entry point',
  'package.json': 'Client dependencies and scripts',
  'package-lock.json': 'Client dependency lock file',
  'vite.config.js': 'Vite build and dev-server configuration (proxies /api to the server)',
  'src/App.jsx': 'Root component providing context and routes',
  'src/main.jsx': 'Application mounting point; loads the global style entry first',
  'src/index.css': 'Base resets, body styles and the shared error-banner rule',
  'src/styles/main.css': 'Global style entry: imports tokens and the shared component styles',
  'src/styles/tokens.css': 'Design tokens: colours, type scale, radius, shadow and spacing',
  'src/styles/legacy-aliases.css': 'Maps the old --admin-* variables onto the tokens (delete once no stylesheet uses them)',
  'src/styles/layout/app-shell.css': 'App shell: sidebar, navigation, top bar and page content area',
  'src/styles/components/account-menu.css': 'Top-right avatar button and account dropdown',
  'src/styles/components/button.css': 'Buttons (.btn variants and sizes), chips and icon buttons',
  'src/styles/components/confirm-dialog.css': 'Confirmation dialog (used for logout)',
  'src/styles/components/filter-bar.css': 'Filter bar, its fields and the active-filter chips',
  'src/styles/components/filter-drawer.css': 'Filter drawer panel and its trigger button',
  'src/styles/components/search-field.css': 'Search input used by SearchBar',
  'src/styles/components/select-filter.css': 'Labelled dropdown used by Filter',
  'src/styles/components/table.css': 'Data table look and the card variant',
  'src/styles/themes/README.md': 'Explains the optional themes',
  'src/components/layout/AppShell.jsx': 'Layout shared by every role; takes a role config',
  'src/components/layout/AppSidebar.jsx': 'Sidebar with collapsible navigation groups and the identity link',
  'src/components/layout/AccountMenu.jsx': 'Avatar button with Account Details and Log out',
  'src/components/layout/LogoutDialog.jsx': 'Logout confirmation dialog',
  'src/components/layout/layoutUtils.js': 'Helper that builds the initials shown in avatars',
  'src/components/layout/roles/admin.js': 'Administrator navigation, titles and back behaviour',
  'src/components/layout/roles/advisor.js': 'Advisor navigation, titles and back behaviour',
  'src/components/layout/roles/coordinator.js': 'Coordinator navigation, titles and back behaviour',
  'src/components/layout/roles/student.js': 'Student navigation (advising or regular), titles and back behaviour',
  'src/components/administrator/AdminLayout.jsx': 'Administrator layout (wraps AppShell with the admin config)',
  'src/components/advisor/AdvisorLayout.jsx': 'Advisor layout (wraps AppShell with the advisor config)',
  'src/components/coordinator/CoordinatorLayout.jsx': 'Coordinator layout (wraps AppShell with the coordinator config)',
  'src/components/student/StudentLayout.jsx': 'Student layout (wraps AppShell with the student config)',
  'src/components/common/FilterDrawer/FilterDrawer.jsx': 'Right-side filter drawer of checkbox groups, plus FilterTrigger',
  'src/components/extraHours/extraHoursShared.css': 'Styles shared by the payment and receipt cards',
};

// ── 3) walk the filesystem ──
const SKIP = new Set(['node_modules', 'dist', '.vite']);
function entries(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => !SKIP.has(e.name) && !e.name.startsWith('.'))
    .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) : a.isDirectory() ? -1 : 1));
}
const missing = [];
function describe(rel, isDir) {
  if (isDir) {
    if (DIR[rel] !== undefined) return DIR[rel];
    const main = `${rel}/${path.basename(rel)}.jsx`;
    return describe(main, false);
  }
  if (FILE[rel] !== undefined) return FILE[rel];
  const tail = rel.split('/').slice(-2).join('/');
  if (oldDesc.has(rel)) return oldDesc.get(rel);
  if (byTail.has(tail)) return byTail.get(tail);
  const base = path.basename(rel);
  const ext = path.extname(base);
  const stem = base.slice(0, -ext.length);
  if (ext === '.css') {
    const sibling = ['.jsx', '.js'].map((x) => `${path.dirname(rel)}/${stem.replace('.module', '')}${x}`).find((p) => fs.existsSync(`${CLIENT}/${p}`));
    if (stem.endsWith('.module')) return `Scoped styles for ${stem.replace('.module', '')}`;
    return sibling ? `Styles for ${path.basename(sibling)}` : `Styles: ${stem}`;
  }
  if (ext === '.png') return 'Image asset';
  return null;
}
const lines = [];
function render(dir, prefix, relDir) {
  const list = entries(dir);
  list.forEach((e, i) => {
    const last = i === list.length - 1;
    const rel = relDir ? `${relDir}/${e.name}` : e.name;
    const d = describe(rel, e.isDirectory());
    if (d === null) missing.push(rel);
    const label = e.isDirectory() ? `${e.name}/` : e.name;
    lines.push({ prefix: `${prefix}${last ? '└── ' : '├── '}`, label, desc: d });
    if (e.isDirectory()) render(path.join(dir, e.name), `${prefix}${last ? '    ' : '│   '}`, rel);
  });
}
render(CLIENT, '', '');
const width = Math.min(52, Math.max(...lines.map((l) => (l.prefix + l.label).length)) + 2);
const pad = (s) => (s.length >= width ? `${s}  ` : s.padEnd(width));
const tree = ['university-advising-system/client/', ...lines.map((l) => (l.desc ? pad(`${l.prefix}${l.label}`) + `# ${l.desc}` : `${l.prefix}${l.label}`))].join('\n');
console.log(`entries: ${lines.length}, missing descriptions: ${missing.length}`);
if (SHOW_MISSING) missing.forEach((m) => console.log('  missing', m));
// components/pages with no importer anywhere in src
const srcFiles = [];
(function collect(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) collect(p); else if (/\.(jsx|js)$/.test(e.name)) srcFiles.push(p);
  }
})(`${CLIENT}/src`);
const sources = new Map(srcFiles.map((f) => [f, fs.readFileSync(f, 'utf8')]));
const unused = [];
for (const f of srcFiles.filter((x) => x.endsWith('.jsx') && /\/src\/(components|pages)\//.test(x.split(path.sep).join('/')))) {
  const base = path.basename(f, '.jsx');
  if (base === 'index') continue;
  const re = new RegExp(`(from|import)\\s+['"][^'"]*/${base}['"]`);
  if (![...sources].some(([g, c]) => g !== f && re.test(c))) unused.push(path.relative(CLIENT, f).split(path.sep).join('/'));
}
if (WRITE) {
  const doc = [
    '# Client File Structure & Overview',
    '',
    'Frontend architecture of the University Advising System (React 18 + Vite). Every directory and file under `university-advising-system/client/` is listed below with its purpose. The tree is generated from the filesystem. See [Styling conventions](../frontend/styling.md) for how the stylesheets are organized.',
    '',
    '```text',
    tree,
    '```',
    '',
    '## How the source is organized',
    '',
    '- **`src/styles/`** holds everything shared: design tokens (`tokens.css`), shared component styles (`components/`), the app-shell layout (`layout/`) and optional themes. `main.css` is imported first in `main.jsx`, so shared styles come first in the cascade and page CSS only adds layout.',
    '- **`src/components/layout/`** is the single layout for all roles. `AdminLayout`, `AdvisorLayout`, `CoordinatorLayout` and `StudentLayout` are seven-line wrappers that pass a role configuration from `layout/roles/` to `AppShell`. Routes import the wrappers.',
    '- **`src/pages/<role>/`** contains the route-level pages. A page that had inline styles now has a `<Page>.css` next to it; the shared look comes from `src/styles/`.',
    '- Several file names exist in more than one role folder (for example `StudentsPage.jsx`, `ProfilePage.jsx`, `RequestsPage.jsx`). Their generated CSS classes carry the folder name (`student-requests-page__…`, `advisor-requests-page__…`) so they never collide.',
    '',
    '## Components with no importer',
    '',
    `These ${unused.length} files are not imported by any other file in \`src/\`. They are leftovers from earlier scaffolding and have not been deleted; confirm before removing any of them.`,
    '',
    ...unused.map((u) => `- \`${u}\``),
    '',
  ].join('\n');
  fs.writeFileSync(DOC, doc);
  console.log('written', DOC, 'unused:', unused.length);
}
