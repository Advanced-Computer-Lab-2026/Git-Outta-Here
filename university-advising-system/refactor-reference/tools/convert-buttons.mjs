// Replaces legacy per-page button classes with the shared .btn variants and strips their look rules from page CSS.
// usage: node convert-buttons.mjs [--write]
import fs from 'fs';
import path from 'path';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
const WRITE = process.argv.includes('--write');
const CR = String.fromCharCode(13);

const MAP = {
  primary: ['admin-terms__create', 'admin-terms__small-button', 'template-list__create', 'term-form__submit', 'term-form__suggest', 'notifications-page__mark-all', 'admin-courses__create', 'admin-courses__import', 'admin-courses__small-button', 'admin-courses__delete-confirm'],
  secondary: ['swap-request__cancel', 'admin-courses__secondary', 'admin-terms__secondary', 'admin-offerings__secondary', 'admin-offerings__secondary-action'],
  accent: ['admin-offerings__create', 'admin-offerings__small-button', 'admin-dashboard-column__action', 'admin-activity-history__export', 'admin-courses__submit'],
};
const VARIANT = {};
for (const [v, list] of Object.entries(MAP)) for (const c of list) VARIANT[c] = v;
const ALL = Object.keys(VARIANT);

function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, ext, out); } else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

// ── JSX ──────────────────────────────────────────────────────────────────────
let jsxChanged = 0;
for (const f of walk(SRC, '.jsx')) {
  let t = fs.readFileSync(f, 'utf8');
  const orig = t;
  // The dark submit variant is the primary button. Everything keeps its old class as a layout hook.
  t = t.replace(/(?<![\w-])admin-courses__submit is-dark(?![\w-])/g, 'btn btn--primary admin-courses__submit is-dark');
  for (const c of ALL) {
    const re = new RegExp(`(?<![\\w-])${c}(?![\\w-])(?! is-dark)`, 'g');
    t = t.replace(re, `btn btn--${VARIANT[c]} ${c}`);
  }
  if (t !== orig) { jsxChanged++; if (WRITE) fs.writeFileSync(f, t); console.log('jsx', path.relative(SRC, f)); }
}
console.log('jsx files changed:', jsxChanged);

// ── CSS ──────────────────────────────────────────────────────────────────────
const LOOK = /^(min-height|height|display|align-items|justify-content|padding|border(-[a-z-]+)?|background(-[a-z]+)?|color|font(-[a-z]+)?|text-decoration|cursor|transition|white-space|opacity|transform|outline(-[a-z]+)?|box-shadow|gap|box-sizing|flex-shrink|user-select|line-height|letter-spacing)$/;
const classAlt = ALL.map((c) => c.replace(/[-]/g, '\\-')).join('|');
const MATCH = new RegExp(`^\\.(${classAlt})(\\.is-dark)?((:hover|:focus-visible|:disabled|:active|:not\\(:disabled\\))*)$`);

function topLevel(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const ws = rest.match(/^\s+/);
    if (ws) { out.push({ kind: 'raw', text: ws[0] }); i += ws[0].length; continue; }
    if (rest.startsWith('/*')) { const e = text.indexOf('*/', i) + 2; out.push({ kind: 'raw', text: text.slice(i, e) }); i = e; continue; }
    const open = text.indexOf('{', i);
    let depth = 0; let j = open;
    for (; j < text.length; j++) { if (text[j] === '{') depth++; else if (text[j] === '}') { depth--; if (depth === 0) break; } }
    out.push({ kind: 'rule', head: text.slice(i, open).trim(), body: text.slice(open + 1, j) });
    i = j + 1;
  }
  return out;
}
const decls = (body) => body.split(';').map((d) => d.trim()).filter(Boolean);
const propOf = (d) => d.split(':')[0].trim();

function processRules(rules, stats, file) {
  const out = [];
  for (const r of rules) {
    if (r.kind !== 'rule') { out.push(r.text); continue; }
    if (r.head.startsWith('@media')) {
      const inner = processRules(topLevel(r.body), stats, file).join('').trim();
      if (inner) out.push(`${r.head} {\n${inner.split('\n').map((l) => '  ' + l).join('\n')}\n}\n\n`);
      continue;
    }
    const sels = r.head.split(',').map((s) => s.trim());
    const matched = sels.filter((s) => MATCH.test(s));
    if (matched.length === 0) { out.push(`${r.head} {${r.body}}\n\n`); continue; }
    const rest = sels.filter((s) => !MATCH.test(s));
    const keepDecls = decls(r.body).filter((d) => !LOOK.test(propOf(d)));
    stats.removed++;
    if (rest.length) out.push(`${rest.join(',\n')} {${r.body}}\n\n`);
    if (keepDecls.length) {
      stats.kept.push(`${path.relative(SRC, file)}: ${matched.join(', ')} { ${keepDecls.join('; ')} }`);
      out.push(`${matched.join(',\n')} {\n${keepDecls.map((d) => `  ${d};`).join('\n')}\n}\n\n`);
    }
  }
  return out;
}

let cssChanged = 0;
for (const f of walk(SRC, '.css')) {
  if (f.includes(`${path.sep}styles${path.sep}`) || f.includes('/styles/')) continue;
  const raw = fs.readFileSync(f, 'utf8');
  const t = raw.split(CR).join('');
  if (!new RegExp(`\\.(${classAlt})(?![\\w-])`).test(t)) continue;
  const stats = { removed: 0, kept: [] };
  const result = processRules(topLevel(t), stats, f).join('').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
  cssChanged++;
  console.log(`css ${path.relative(SRC, f)}: removed/trimmed ${stats.removed} rules`);
  stats.kept.forEach((k) => console.log('   kept layout ->', k.slice(0, 160)));
  if (WRITE) fs.writeFileSync(f, result);
}
console.log('css files changed:', cssChanged);
