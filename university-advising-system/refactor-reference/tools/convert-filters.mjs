// Renames the sf-* filter bar classes to generic names, moves the stylesheet into styles/components,
// and removes the per-page imports of the old file.
import fs from 'fs';
import path from 'path';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
const CR = String.fromCharCode(13);
const RENAMES = [
  ['sf-field--grow', 'filter-bar__field--grow'],
  ['sf-field--fixed', 'filter-bar__field--fixed'],
  ['sf-field', 'filter-bar__field'],
  ['sf-toolbar', 'filter-bar'],
  ['sf-actions', 'filter-bar__actions'],
  ['sf-active', 'active-filters'],
  ['sf-chip', 'active-filters__chip'],
  ['sf-clear-all', 'active-filters__clear'],
];
const rename = (t) => RENAMES.reduce((acc, [from, to]) => acc.replace(new RegExp(`(?<![\\w-])${from}(?![\\w-])`, 'g'), to), t).replace(/--sf-/g, '--filter-');

function walk(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, exts, out); } else if (exts.some((x) => p.endsWith(x))) out.push(p);
  }
  return out;
}

const OLD = path.join(SRC, 'components/common/StudentFilters/StudentsPageStyles.css');
const NEW = path.join(SRC, 'styles/components/filter-bar.css');

// 1) new stylesheet
let css = fs.readFileSync(OLD, 'utf8').split(CR).join('');
css = rename(css);
fs.writeFileSync(NEW, css);
fs.unlinkSync(OLD);

// 2) JSX/CSS references + import removal
let touched = 0;
for (const f of walk(SRC, ['.jsx', '.css'])) {
  if (f === NEW) continue;
  const raw = fs.readFileSync(f, 'utf8');
  let t = raw.replace(/^import '[^']*StudentsPageStyles\.css';\r?\n/gm, '');
  t = rename(t);
  if (t !== raw) { fs.writeFileSync(f, t); touched++; console.log('updated', path.relative(SRC, f)); }
}
console.log('files updated:', touched);
