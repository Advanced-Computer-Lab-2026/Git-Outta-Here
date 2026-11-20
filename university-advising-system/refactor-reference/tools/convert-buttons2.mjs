// Second button pass: legacy btn-*, chips, icon buttons, ASB buttons, pill variants.
// usage: node convert-buttons2.mjs [--write]
import fs from 'fs';
import path from 'path';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
const WRITE = process.argv.includes('--write');
const CR = String.fromCharCode(13);

function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, ext, out); } else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}
const tok = (c) => new RegExp(`(?<![\\w-])${c.replace(/[-]/g, '\\-')}(?![\\w-])`, 'g');

// ── JSX ──────────────────────────────────────────────────────────────────────
// [pattern, replacement], applied in order. Old asb-* names stay as layout hooks.
const JSX_STEPS = [
  // icon buttons (the --remove modifier is a no-op on icons, so it goes too)
  ["coordinator-advisor__action coordinator-advisor__action--icon${active ? ' coordinator-advisor__action--remove' : ''}", 'icon-btn'],
  ['coordinator-advisor__action coordinator-advisor__action--icon coordinator-advisor__action--remove', 'icon-btn'],
  ['coordinator-advisor__action coordinator-advisor__action--icon', 'icon-btn'],
  [tok('admin-courses__icon-button'), 'icon-btn'],
  [tok('admin-terms__icon-button'), 'icon-btn'],
  [tok('weekly-schedule__icon-btn'), 'icon-btn'],
  // chips
  ['btn-secondary view-section-btn ${historyTab === tab ? \'active\' : \'\'}', "chip${historyTab === tab ? ' is-active' : ''}"],
  ['btn-secondary view-section-btn${groupBy === opt.value ? " active" : ""}', 'chip${groupBy === opt.value ? " is-active" : ""}'],
  ['btn-secondary view-section-btn ${extraHoursFilter === filterOption.key ? \'active\' : \'\'}', "chip${extraHoursFilter === filterOption.key ? ' is-active' : ''}"],
  // legacy global button classes
  [tok('btn-primary-sm'), 'btn btn--primary btn--xs'],
  [tok('btn-primary'), 'btn btn--primary'],
  [tok('btn-secondary'), 'btn btn--secondary'],
  [tok('btn-success'), 'btn btn--success'],
  [tok('btn-danger'), 'btn btn--danger'],
  [tok('btn-sm-action'), 'btn--xs'],
  [tok('term-add-btn'), 'btn--xs'],
  // schedule builder buttons keep their class as a hook
  [tok('asb-btn-primary'), 'btn btn--primary asb-btn-primary'],
  [tok('asb-btn-dark'), 'btn btn--primary asb-btn-dark'],
  [tok('asb-btn-outline'), 'btn btn--secondary asb-btn-outline'],
  [tok('asb-btn-neutral'), 'btn btn--secondary asb-btn-neutral'],
];
let jsxChanged = 0;
for (const f of walk(SRC, '.jsx')) {
  const raw = fs.readFileSync(f, 'utf8');
  let t = raw;
  for (const [pat, rep] of JSX_STEPS) t = typeof pat === 'string' ? t.split(pat).join(rep) : t.replace(pat, rep);
  if (t !== raw) { jsxChanged++; if (WRITE) fs.writeFileSync(f, t); console.log('jsx', path.relative(SRC, f)); }
}
console.log('jsx files changed:', jsxChanged);

// ── CSS ──────────────────────────────────────────────────────────────────────
const LOOK = /^(min-height|height|width|min-width|display|align-items|justify-content|padding|border(-[a-z-]+)?|background(-[a-z]+)?|color|font(-[a-z]+)?|text-decoration|cursor|transition|white-space|opacity|transform|outline(-[a-z]+)?|box-shadow|gap|box-sizing|flex-shrink|user-select|line-height|letter-spacing)$/;
const PSEUDO = '((:hover|:focus-visible|:disabled|:active|:not\\(:disabled\\))*)';
const MATCHERS = [
  new RegExp(`^\\.(btn-primary|btn-secondary|btn-success|btn-danger|btn-primary-sm|btn-sm-action|term-add-btn|asb-btn-primary|asb-btn-dark|asb-btn-outline|asb-btn-neutral|admin-ui-pill|admin-ui-pill--primary|admin-ui-pill--neutral|admin-ui-pill--danger|admin-terms__icon-button|weekly-schedule__icon-btn)${PSEUDO}$`),
  new RegExp(`^\\.(admin-courses__icon-button)(\\.is-danger)?${PSEUDO}$`),
  new RegExp(`^\\.view-section-btn(\\.active)?${PSEUDO}$`),
  new RegExp(`^\\.coordinator-advisor__action\\.coordinator-advisor__action--icon(\\.coordinator-advisor__action--remove)?${PSEUDO}$`),
  new RegExp(`^\\.asb-clean-table \\.admin-ui-pill--(primary|danger)${PSEUDO}$`),
  new RegExp(`^\\.pending-work__filter-tabs \\.view-section-btn$`),
];
const isMatch = (s) => MATCHERS.some((m) => m.test(s));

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
    const matched = sels.filter(isMatch);
    if (matched.length === 0) { out.push(`${r.head} {${r.body}}\n\n`); continue; }
    const rest = sels.filter((s) => !isMatch(s));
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
  const t = fs.readFileSync(f, 'utf8').split(CR).join('');
  const stats = { removed: 0, kept: [] };
  const result = processRules(topLevel(t), stats, f).join('').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
  if (stats.removed === 0) continue;
  cssChanged++;
  console.log(`css ${path.relative(SRC, f)}: removed/trimmed ${stats.removed} rules`);
  stats.kept.forEach((k) => console.log('   kept layout ->', k.slice(0, 170)));
  if (WRITE) fs.writeFileSync(f, result);
}
console.log('css files changed:', cssChanged);
