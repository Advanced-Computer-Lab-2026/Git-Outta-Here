// Generates docs/frontend/page_map.md from AppRoutes.jsx and the import graph.
// usage: node gen-page-map.mjs [--write]
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire('C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/node_modules/');
const parser = require('@babel/parser');

const REPO = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here';
const SRC = `${REPO}/university-advising-system/client/src`;
const OUT = `${REPO}/docs/frontend/page_map.md`;
const WRITE = process.argv.includes('--write');

const routesCode = fs.readFileSync(`${SRC}/routes/AppRoutes.jsx`, 'utf8');
const ast = parser.parse(routesCode, { sourceType: 'module', plugins: ['jsx'] });

// import alias -> file path
const importMap = new Map();
for (const n of ast.program.body) {
  if (n.type !== 'ImportDeclaration') continue;
  for (const s of n.specifiers) {
    if (s.type === 'ImportDefaultSpecifier') {
      let p = path.resolve(`${SRC}/routes`, n.source.value);
      for (const ext of ['.jsx', '.js', '/index.jsx']) if (fs.existsSync(p + ext)) { p += ext; break; }
      importMap.set(s.local.name, p);
    }
  }
}

// ── routes ──
const routes = [];
const nameOf = (el) => (el.openingElement.name.type === 'JSXIdentifier' ? el.openingElement.name.name : '');
const attr = (el, name) => el.openingElement.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name);
const roleList = (el) => {
  const a = attr(el, 'allowedRoles');
  return a ? a.value.expression.elements.map((x) => x.value) : null;
};
// The page inside the loading wrapper: {gate(<Page />, 'acct-page')} is the <Page /> element.
const unwrapGate = (node) => {
  const inner = node.type === 'JSXExpressionContainer' ? node.expression : node;
  if (inner.type === 'CallExpression' && inner.callee.name === 'gate') return inner.arguments[0];
  return inner;
};
function pageOf(expr) {
  // expr is a JSXElement: <Layout><Page/></Layout> | <Page/> | <Navigate/>
  const name = nameOf(expr);
  if (name === 'Navigate') {
    const to = attr(expr, 'to')?.value?.value;
    return { redirect: to };
  }
  const kids = expr.children.map(unwrapGate).filter((c) => c.type === 'JSXElement');
  if (/Layout$/.test(name) && kids.length) return { layout: name, ...pageOf(kids[0]) };
  const props = expr.openingElement.attributes.filter((a) => a.type === 'JSXAttribute').map((a) => `${a.name.name}${a.value ? '=' + (a.value.type === 'StringLiteral' ? `"${a.value.value}"` : '{…}') : ''}`);
  return { component: name, props };
}
function walk(el, ctx) {
  const name = nameOf(el);
  if (name === 'Route') {
    const p = attr(el, 'path')?.value?.value;
    const elementAttr = attr(el, 'element');
    if (p && elementAttr) routes.push({ path: p, access: ctx.access, ...pageOf(elementAttr.value.expression) });
    for (const c of el.children) if (c.type === 'JSXElement') walk(c, ctx);
    return;
  }
  let next = ctx;
  if (elementIsProtected(el)) next = { ...ctx, access: 'Authenticated' };
  const roles = name === 'Route' ? null : null;
  void roles;
  for (const c of el.children) if (c.type === 'JSXElement') walk(c, next);
}
function elementIsProtected(el) { return false; }
// Route elements carry element={<RoleRoute allowedRoles={[...]}/>}; handle nesting explicitly
function walkRoutes(el, access) {
  for (const c of el.children.filter((x) => x.type === 'JSXElement')) {
    if (nameOf(c) !== 'Route') continue;
    const p = attr(c, 'path')?.value?.value;
    const elementAttr = attr(c, 'element');
    const exprEl = elementAttr ? unwrapGate(elementAttr.value.expression) : undefined;
    let childAccess = access;
    if (exprEl && nameOf(exprEl) === 'ProtectedRoute') childAccess = 'Any signed-in user';
    if (exprEl && nameOf(exprEl) === 'RoleRoute') {
      const r = roleList(exprEl);
      if (r) childAccess = r.map((x) => x[0].toUpperCase() + x.slice(1)).join(', ');
    }
    if (p && exprEl && !['ProtectedRoute', 'RoleRoute'].includes(nameOf(exprEl))) routes.push({ path: p, access, ...pageOf(exprEl) });
    walkRoutes(c, childAccess);
  }
}
// find <Routes>
let routesEl = null;
(function find(n) {
  if (!n || typeof n !== 'object') return;
  if (n.type === 'JSXElement' && nameOf(n) === 'Routes') { routesEl = n; return; }
  for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach(find); else if (v && typeof v === 'object' && v.type) find(v); }
})(ast.program);
walkRoutes(routesEl, 'Public');

// ── import graph ──
const fileCache = new Map();
const importsOf = (file) => {
  if (fileCache.has(file)) return fileCache.get(file);
  const out = [];
  if (fs.existsSync(file)) {
    const code = fs.readFileSync(file, 'utf8');
    for (const m of code.matchAll(/^import\s+(?:[^'"]*?from\s+)?['"]([^'"]+)['"]/gm)) {
      const spec = m[1];
      if (!spec.startsWith('.')) continue;
      let p = path.resolve(path.dirname(file), spec);
      const cands = [p, p + '.jsx', p + '.js', p + '/index.jsx', p + '/index.js'];
      const hit = cands.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
      if (hit) out.push(hit.split(path.sep).join('/'));
    }
  }
  fileCache.set(file, out);
  return out;
};
const rel = (f) => path.relative(SRC, f).split(path.sep).join('/');
function closure(start) {
  const seen = new Set([start]); const queue = [start];
  while (queue.length) {
    const f = queue.shift();
    for (const g of importsOf(f)) {
      if (seen.has(g) || /\/services\//.test(g) || /\/utils\//.test(g) || !/\.jsx$/.test(g)) { if (!seen.has(g)) seen.add(g); continue; }
      seen.add(g); queue.push(g);
    }
  }
  return [...seen];
}
const humanize = (s) => s.replace(/(Page|View)$/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();

// ── service endpoints ──
const serviceFiles = fs.readdirSync(`${SRC}/services`).filter((f) => f.endsWith('.js'));
const endpoints = {};
for (const f of serviceFiles) {
  const code = fs.readFileSync(`${SRC}/services/${f}`, 'utf8');
  const list = new Set();
  for (const m of code.matchAll(/\b(?:api|axios)\.(get|post|put|patch|delete)\(\s*([`'"])([^`'"]*?)\2/g)) list.add(`${m[1].toUpperCase()} ${m[3].replace(/\$\{[^}]*\}/g, ':id')}`);
  for (const m of code.matchAll(/\bapi\.(get|post|put|patch|delete)\(\s*`([^`]*)`/g)) list.add(`${m[1].toUpperCase()} ${m[2].replace(/\$\{[^}]*\}/g, ':id')}`);
  endpoints[f.replace('.js', '')] = [...list].sort();
}

// ── per-route rows ──
const rows = routes.map((r) => {
  if (r.redirect) return { ...r, page: `Redirects to \`${r.redirect}\``, components: [], services: [] };
  const file = importMap.get(r.component);
  const cl = file ? closure(file.split(path.sep).join('/')) : [];
  const comps = cl
    .filter((g) => /\.jsx$/.test(g) && !/\/index\.jsx$/.test(g) && /\/components\//.test(g) && g !== file && !/\/components\/layout\//.test(g) && !/Layout\.jsx$/.test(g))
    .map((g) => path.basename(g, '.jsx'));
  const services = [...new Set(cl.filter((g) => /\/services\//.test(g)).map((g) => path.basename(g, '.js')))];
  // services imported by closure files (the loop above stops at service files, so also scan closure files)
  for (const f of cl.filter((g) => /\.jsx$/.test(g))) for (const g of importsOf(f)) if (/\/services\//.test(g)) services.push(path.basename(g, '.js'));
  const usesFilterBar = cl.some((g) => /\.jsx$/.test(g) && /["'`\s]filter-bar["'`\s]/.test(fs.readFileSync(g, 'utf8')));
  const usesTable = cl.some((g) => /\.jsx$/.test(g) && /\/common\/Table\/Table\.jsx$/.test(g));
  return { ...r, file: file ? rel(file) : '?', page: humanize(r.component), components: [...new Set(comps)].sort(), services: [...new Set(services)].sort(), usesFilterBar, usesTable };
});
const groupOf = (r) => (/^\/(login|forgot-password|reset-password|setup-password)/.test(r.path) ? 'Authentication' : r.path.startsWith('/student') ? 'Student' : r.path.startsWith('/advisor') ? 'Advisor' : r.path.startsWith('/coordinator') ? 'Coordinator' : r.path.startsWith('/admin') || r.path.startsWith('/offerings') ? 'Administrator' : 'Other');

// ── hand-written sections kept from the old file ──
const oldDoc = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').split('\r').join('') : '';
const notif = (() => { const a = oldDoc.indexOf('### Notification delivery'); if (a < 0) return ''; const b = oldDoc.indexOf('\n## ', a); return oldDoc.slice(a, b < 0 ? undefined : b).trim(); })();

const md = [];
md.push('# Application Page Map', '');
md.push('Every route of the client, generated from `client/src/routes/AppRoutes.jsx`. For each page the table shows the layout wrapper, the page component, the shared components it renders (found by following imports) and the services it calls (Page → Component → Service → API). The endpoints behind each service are listed at the end.', '');
md.push('Access: **Public** needs no sign-in; the portals use `ProtectedRoute` (valid session) plus `RoleRoute` (role check). Student, advisor, coordinator and administrator layouts are all `AppShell` with a role configuration (see [styling.md](styling.md) and `components/layout/`).', '');
for (const group of ['Authentication', 'Student', 'Advisor', 'Coordinator', 'Administrator']) {
  const list = rows.filter((r) => groupOf(r) === group);
  md.push(`## ${group}`, '', '| Route | Access | Page component | Layout | Shared components | Services |', '| :--- | :--- | :--- | :--- | :--- | :--- |');
  for (const r of list) {
    const comp = r.redirect ? r.page : `\`${r.component}\`${r.props?.length ? ` (${r.props.map((p) => '`' + p + '`').join(', ')})` : ''}`;
    md.push(`| \`${r.path}\` | ${r.access} | ${comp} | ${r.layout ? '`' + r.layout + '`' : '–'} | ${r.components.length ? r.components.map((c) => '`' + c + '`').join(', ') : '–'} | ${r.services.length ? r.services.map((s) => '`' + s + '`').join(', ') : '–'} |`);
  }
  md.push('');
  if (group === 'Student' && notif) md.push(notif, '');
}
md.push('## Shared layout (all portals)', '',
  'Every portal page is wrapped by one layout, `components/layout/AppShell.jsx`. `AdminLayout`, `AdvisorLayout`, `CoordinatorLayout` and `StudentLayout` only pass the role configuration from `components/layout/roles/<role>.js`.', '',
  '- **Sidebar** (`AppSidebar`): brand link to the dashboard, collapsible navigation groups, and an identity link to the profile page. The groups, the active-link rule and the exact-match links come from the role config.',
  '- **Top bar**: back button (behaviour per role), page title, the mini-game button (opens `/<role>/mini-game`; pressed again it goes back), the notification bell and the account menu. The back button is hidden on the dashboard.',
  '- **Loading screen**: pages wrapped in `gate(...)` in `AppRoutes.jsx` (`RouteLoadingGate`) show the interactive loading screen while their first requests are running. The shared components and services listed for a route are those of the page itself, not of this wrapper.',
  '- **Account menu** (`AccountMenu`): avatar button; Account Details goes to the profile page, Log out opens `LogoutDialog` (closes on Escape, backdrop click or Cancel).',
  '- **Role differences kept on purpose**: the administrator sidebar re-opens the group of the current page on every navigation; the advisor shell hides its top bar on `/advisor/requests/slot-changes/:requestId` (that page draws its own); the student sidebar offers more groups to students whose `studentType` is `ADVISING`, and the account menu names the student type.', '');
{
  const withBar = rows.filter((r) => r.usesFilterBar && !r.redirect);
  md.push('## Shared list experience (search, filters, tables)', '',
    'List pages share one implementation, so search, filters and tables read the same everywhere.', '',
    '- **Filter bar**: a `section` or `div` with class `filter-bar` containing `filter-bar__field` children (`--grow` takes the free width, `--fixed` is a 130px dropdown, `--wide` a 200px dropdown) and a `filter-bar__actions` group. Labels sit above the controls. Styles: `styles/components/filter-bar.css`.',
    '- **Filter drawer**: `FilterTrigger` (the Filters button, with the count of applied filters) opens `FilterDrawer`, a right-side panel that receives `groups` as `[{ key, label, options: [{ label, value }] }]`. Changes are drafts until **Apply Filters** is pressed; closing discards them. Styles: `styles/components/filter-drawer.css`.',
    '- **Active filters**: an `active-filters` row renders one `active-filters__chip` per applied filter with a remove button, followed by `active-filters__clear` ("Clear All"), which resets the search and every filter.',
    '- **Table**: `components/common/Table/Table.jsx` renders `styles/components/table.css`. Columns are `{ key, title, render?, nowrap?, minWidth? }`; every cell is left-aligned. Add `data-table--card` to a table that must keep the roomier card look (used only on the student Weekly Schedule).',
    '- **Search input**: `SearchBar` (class `search-field`); labelled dropdowns: `Filter` (class `select-filter`).', '',
    'Routes whose pages (or the components they render) use the filter bar:', '',
    '| Portal | Routes |', '| :--- | :--- |');
  for (const g of ['Student', 'Advisor', 'Coordinator', 'Administrator']) {
    const rs = withBar.filter((r) => groupOf(r) === g).map((r) => '`' + r.path + '`');
    if (rs.length) md.push(`| ${g} | ${rs.join(', ')} |`);
  }
  md.push('');
}
md.push('## Service endpoints', '', 'HTTP calls made by each service file (path parameters shown as `:id`). Request and response bodies are in `docs/api/`.', '');
for (const [svc, list] of Object.entries(endpoints)) {
  if (!list.length) continue;
  md.push(`### \`${svc}\``, '', ...list.map((l) => `- \`${l}\``), '');
}
const text = md.join('\n');
console.log(`routes: ${rows.length}`);
const unresolved = rows.filter((r) => !r.redirect && r.file === '?');
console.log('unresolved components:', unresolved.map((r) => r.component).join(', ') || 'none');
if (WRITE) { fs.writeFileSync(OUT, text); console.log('written', OUT); }
