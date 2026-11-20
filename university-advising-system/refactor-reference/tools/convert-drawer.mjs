// Moves/renames the student filter drawer to the generic FilterDrawer and tokenises its stylesheet.
import fs from 'fs';
import path from 'path';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
const CR = String.fromCharCode(13);
const read = (f) => fs.readFileSync(f, 'utf8').split(CR).join('');
const tok = (c) => new RegExp(`(?<![\\w-])${c}(?![\\w-])`, 'g');

// class / keyframe / variable renames (order matters)
const CLASS_STEPS = [
  [tok('sfd-slide-in'), 'filter-drawer-slide-in'],
  [tok('sfd-backdrop'), 'filter-drawer__backdrop'],
  [tok('sfd-trigger__count'), 'filter-trigger__count'],
  [tok('sfd-trigger'), 'filter-trigger'],
  [/(?<![\w-])sfd-group(__[a-z-]+)?(?![\w-])/g, 'filter-group$1'],
  [tok('sfd-option'), 'filter-option'],
  [/(?<![\w-])sfd__([a-z-]+)(?![\w-])/g, 'filter-drawer__$1'],
  [tok('sfd'), 'filter-drawer'],
  [/--sfd-/g, '--drawer-'],
];
const renameClasses = (t) => CLASS_STEPS.reduce((acc, [re, to]) => acc.replace(re, to), t);

const OLD_DIR = path.join(SRC, 'components/common/StudentFilters');
const NEW_DIR = path.join(SRC, 'components/common/FilterDrawer');
fs.mkdirSync(NEW_DIR, { recursive: true });

// 1) stylesheet -> styles/components/filter-drawer.css with tokens
let css = renameClasses(read(path.join(OLD_DIR, 'StudentFilterDrawer.css')));
css = css
  .replace(/Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif/g, 'var(--font-sans)')
  .replace(/--drawer-canvas: #ffffff;/, '--drawer-canvas: var(--color-surface);')
  .replace(/--drawer-primary-ink: #ffffff;/, '--drawer-primary-ink: var(--color-on-ink);')
  .replace(/color: #ffffff;/g, 'color: var(--color-on-ink);')
  .replace(/background: #ffffff;/g, 'background: var(--color-surface);')
  .replace(/#cdc6b4/g, 'var(--color-border-warm)')
  .replace(/#1e1b13/g, 'var(--color-ink-warm)')
  .replace(/#4b4739/g, 'var(--color-body-warm)')
  .replace(/#7c7767/g, 'var(--color-muted-warm)')
  .replace(/#faf3e5/g, 'var(--color-hover-warm)')
  .replace(/#6d5e0f/g, 'var(--color-primary)')
  .replace(/border-radius: 6px;/g, 'border-radius: var(--radius-xs);')
  .replace(/border-radius: 9999px;/g, 'border-radius: var(--radius-pill);')
  .replace('Right-side filter panel for the students pages (admin, coordinator, advisor).', 'Filter drawer: a right-side panel of checkbox groups, plus the trigger button that opens it.');
fs.writeFileSync(path.join(SRC, 'styles/components/filter-drawer.css'), css);

// 2) component
let jsx = renameClasses(read(path.join(OLD_DIR, 'StudentFilterDrawer.jsx')));
jsx = jsx
  .replace("import './StudentFilterDrawer.css';\n", '')
  .replace('export function StudentFilterTrigger', 'export function FilterTrigger')
  .replace('export default function StudentFilterDrawer', 'export default function FilterDrawer')
  .replace('Filter button for the students toolbar.', 'Button that opens the filter drawer.');
fs.writeFileSync(path.join(NEW_DIR, 'FilterDrawer.jsx'), jsx);
fs.unlinkSync(path.join(OLD_DIR, 'StudentFilterDrawer.css'));
fs.unlinkSync(path.join(OLD_DIR, 'StudentFilterDrawer.jsx'));
if (fs.readdirSync(OLD_DIR).length === 0) fs.rmdirSync(OLD_DIR);

// 3) importers + other stylesheets
function walk(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, exts, out); } else if (exts.some((x) => p.endsWith(x))) out.push(p);
  }
  return out;
}
let touched = 0;
for (const f of walk(SRC, ['.jsx', '.css'])) {
  if (f.endsWith('filter-drawer.css') || f.endsWith(`${path.sep}tokens.css`) || f.endsWith('FilterDrawer.jsx')) continue;
  const raw = fs.readFileSync(f, 'utf8');
  let t = raw.replace(/^import '[^']*StudentFilterDrawer\.css';\r?\n/gm, '');
  t = t.replace(/StudentFilters\/StudentFilterDrawer/g, 'FilterDrawer/FilterDrawer')
    .replace(/(?<![\w-])StudentFilterDrawer(?![\w-])/g, 'FilterDrawer')
    .replace(/(?<![\w-])StudentFilterTrigger(?![\w-])/g, 'FilterTrigger');
  t = renameClasses(t);
  if (t !== raw) { fs.writeFileSync(f, t); touched++; console.log('updated', path.relative(SRC, f)); }
}
console.log('files updated:', touched);
