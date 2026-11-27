// Finds (and optionally removes) CSS rules whose selectors can never match: a class in the selector is
// not present anywhere in the JS/JSX source (literally, or as a dynamic prefix/suffix of a built string).
// usage: node dead-css.mjs [--write] [--file <substring>] [--verbose]
import fs from 'fs';
import path from 'path';

const ROOT = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client';
const SRC = `${ROOT}/src`;
const WRITE = process.argv.includes('--write');
const VERBOSE = process.argv.includes('--verbose');
const FILTER = process.argv.includes('--file') ? process.argv[process.argv.indexOf('--file') + 1] : null;
const CR = String.fromCharCode(13);

function walk(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, exts, out); } else if (exts.some((x) => p.endsWith(x))) out.push(p);
  }
  return out;
}

// ── corpus of everything that can put a class on an element ───────────────────
const jsFiles = walk(SRC, ['.jsx', '.js']);
let corpus = jsFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
corpus += '\n' + fs.readFileSync(`${ROOT}/index.html`, 'utf8');
const tokenSet = new Set(corpus.match(/[A-Za-z_][\w-]*/g) || []);
// dynamic prefixes/suffixes:  `foo-${x}`  'foo-' + x   `${x}-foo`
const prefixes = new Set();
const suffixes = new Set();
for (const m of corpus.matchAll(/([A-Za-z_][\w-]*[-_])\$\{/g)) prefixes.add(m[1]);
for (const m of corpus.matchAll(/['"`]([A-Za-z_][\w-]*[-_])['"`]\s*\+/g)) prefixes.add(m[1]);
for (const m of corpus.matchAll(/\}([-_][\w-]+)/g)) suffixes.add(m[1]);
for (const m of corpus.matchAll(/\+\s*['"`]([-_][\w-]+)['"`]/g)) suffixes.add(m[1]);
const prefixList = [...prefixes].filter((p) => p.length >= 3);
const suffixList = [...suffixes].filter((s) => s.length >= 3);
const referenced = (cls) => tokenSet.has(cls) || prefixList.some((p) => cls.startsWith(p)) || suffixList.some((s) => cls.endsWith(s));

// module css: classes are referenced as styles.name / styles['name']; files using dynamic styles[...] are skipped
const dynamicModuleFiles = new Set();
for (const f of jsFiles) {
  const t = fs.readFileSync(f, 'utf8');
  if (/styles\[[^'"\]]/.test(t)) for (const m of t.matchAll(/import\s+styles\s+from\s+['"]([^'"]+\.module\.css)['"]/g)) dynamicModuleFiles.add(path.resolve(path.dirname(f), m[1]));
}

// ── css parsing ───────────────────────────────────────────────────────────────
function topLevel(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const ws = rest.match(/^\s+/);
    if (ws) { out.push({ kind: 'raw', text: ws[0] }); i += ws[0].length; continue; }
    if (rest.startsWith('/*')) { const e = text.indexOf('*/', i) + 2; out.push({ kind: 'comment', text: text.slice(i, e) }); i = e; continue; }
    if (rest.startsWith('@import') || rest.startsWith('@charset')) { const e = text.indexOf(';', i) + 1; out.push({ kind: 'raw', text: text.slice(i, e) }); i = e; continue; }
    const open = text.indexOf('{', i);
    if (open < 0) { out.push({ kind: 'raw', text: text.slice(i) }); break; }
    let depth = 0; let j = open;
    for (; j < text.length; j++) { if (text[j] === '{') depth++; else if (text[j] === '}') { depth--; if (depth === 0) break; } }
    out.push({ kind: 'rule', head: text.slice(i, open).trim(), body: text.slice(open + 1, j) });
    i = j + 1;
  }
  return out;
}
const splitSelectors = (head) => {
  const out = []; let depth = 0; let cur = '';
  for (const ch of head) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};
const stripPseudoGroups = (sel) => {
  // remove :not(...) :is(...) :where(...) :has(...) argument lists (with nesting)
  let out = ''; let i = 0;
  while (i < sel.length) {
    const m = sel.slice(i).match(/^:(not|is|where|has|matches)\(/);
    if (m) { let depth = 1; let j = i + m[0].length; while (j < sel.length && depth > 0) { if (sel[j] === '(') depth++; else if (sel[j] === ')') depth--; j++; } i = j; continue; }
    out += sel[i]; i++;
  }
  return out;
};
const classesOf = (sel) => [...stripPseudoGroups(sel).matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);

const cssFiles = walk(SRC, ['.css']).filter((f) => !f.split(path.sep).join('/').includes('/styles/')); // shared design-system files are never pruned
const stats = { files: 0, rules: 0, selectors: 0, bytes: 0 };
const perFile = [];

function processList(rules, isModule, fileStats, keyframeNames) {
  const out = [];
  for (const r of rules) {
    if (r.kind !== 'rule') { out.push(r.text); continue; }
    if (r.head.startsWith('@keyframes') || r.head.startsWith('@-webkit-keyframes')) { out.push({ keyframes: r.head.split(/\s+/)[1], text: `${r.head} {${r.body}}\n\n` }); continue; }
    if (r.head.startsWith('@font-face') || r.head.startsWith('@page')) { out.push(`${r.head} {${r.body}}\n\n`); continue; }
    if (r.head.startsWith('@media') || r.head.startsWith('@supports') || r.head.startsWith('@container')) {
      const inner = processList(topLevel(r.body), isModule, fileStats, keyframeNames).map((x) => (typeof x === 'string' ? x : x.text)).join('').trim();
      if (inner) out.push(`${r.head} {\n${inner.split('\n').map((l) => (l ? '  ' + l : l)).join('\n')}\n}\n\n`);
      else fileStats.rules++;
      continue;
    }
    const sels = splitSelectors(r.head);
    const keep = [];
    for (const s of sels) {
      const cls = classesOf(s);
      const dead = cls.some((c) => !(isModule ? tokenSet.has(c) : referenced(c)));
      if (dead) { fileStats.selectors++; if (VERBOSE) fileStats.log.push(s); } else keep.push(s);
    }
    if (keep.length === 0) { fileStats.rules++; fileStats.bytes += r.head.length + r.body.length; continue; }
    if (keep.length !== sels.length) out.push(`${keep.join(',\n')} {${r.body}}\n\n`);
    else out.push(`${r.head} {${r.body}}\n\n`);
  }
  return out;
}

for (const f of cssFiles) {
  if (FILTER && !f.includes(FILTER)) continue;
  const raw = fs.readFileSync(f, 'utf8');
  const t = raw.split(CR).join('');
  const isModule = f.includes('.module.');
  if (dynamicModuleFiles.has(path.resolve(f))) continue;
  const fileStats = { rules: 0, selectors: 0, bytes: 0, log: [] };
  const keyframeNames = new Set();
  const items = processList(topLevel(t), isModule, fileStats, keyframeNames);
  // drop @keyframes whose name is no longer used by any animation declaration in this file or anywhere in JS
  const bodyText = items.map((x) => (typeof x === 'string' ? x : x.text)).join('');
  const final = items.map((x) => {
    if (typeof x === 'string') return x;
    if (!x.keyframes) return x.text;
    const used = new RegExp(`(animation(-name)?\\s*:[^;]*\\b${x.keyframes}\\b)`).test(bodyText) || tokenSet.has(x.keyframes) || new RegExp(`\\b${x.keyframes}\\b`).test(corpus);
    if (!used) { fileStats.rules++; return ''; }
    return x.text;
  }).join('');
  if (fileStats.rules === 0 && fileStats.selectors === 0) continue;
  const result = final.replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
  stats.files++; stats.rules += fileStats.rules; stats.selectors += fileStats.selectors; stats.bytes += raw.length - result.length;
  perFile.push({ rel: path.relative(SRC, f), before: raw.split('\n').length, after: result.split('\n').length, rules: fileStats.rules, selectors: fileStats.selectors, log: fileStats.log });
  if (WRITE) fs.writeFileSync(f, result);
}
perFile.sort((a, b) => (b.before - b.after) - (a.before - a.after));
console.log(`dynamic prefixes: ${prefixList.length}, suffixes: ${suffixList.length}`);
perFile.slice(0, 40).forEach((p) => console.log(`${String(p.before - p.after).padStart(5)} lines  ${p.rel}  (${p.before} -> ${p.after}; ${p.rules} rules, ${p.selectors} selectors trimmed)`));
if (VERBOSE) perFile.forEach((p) => p.log.slice(0, 6).forEach((l) => console.log('   -', p.rel, '::', l.slice(0, 100))));
console.log(`\nfiles changed: ${stats.files}, rules removed: ${stats.rules}, selectors trimmed from lists: ${stats.selectors}, bytes removed: ${stats.bytes}`);
const totalBefore = cssFiles.reduce((s, f) => s + fs.readFileSync(f, 'utf8').split('\n').length, 0);
console.log('total css lines before:', totalBefore);
