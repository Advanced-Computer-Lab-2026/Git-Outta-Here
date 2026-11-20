// usage: node strip-table-css.mjs <css file relative to client/src> <class prefix e.g. admin-students> [--write]
import fs from 'fs';
import path from 'path';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
const [file, prefix, flag] = process.argv.slice(2);
const full = path.join(SRC, file);
const CR = String.fromCharCode(13);
const raw = fs.readFileSync(full, 'utf8');
const css = raw.split(CR).join('');

const esc = prefix.replace(/[-]/g, '\\-');
const LOOK = new RegExp(
  `^\\.${esc}__table(\\.data-table)?( (\\.data-table__table|th|td|td:first-child|\\.data-table__row(:last-child td|:hover td|\\.is-clickable(:hover td|:focus-visible td|:focus)?| td)?))?$`
);

function topLevel(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const ws = rest.match(/^\s+/);
    if (ws) { out.push({ kind: 'ws', text: ws[0] }); i += ws[0].length; continue; }
    if (rest.startsWith('/*')) { const e = text.indexOf('*/', i) + 2; out.push({ kind: 'comment', text: text.slice(i, e) }); i = e; continue; }
    const open = text.indexOf('{', i);
    let depth = 0; let j = open;
    for (; j < text.length; j++) { if (text[j] === '{') depth++; else if (text[j] === '}') { depth--; if (depth === 0) break; } }
    out.push({ kind: 'rule', head: text.slice(i, open).trim(), body: text.slice(open + 1, j), text: text.slice(i, j + 1) });
    i = j + 1;
  }
  return out;
}
const sels = (head) => head.split(',').map((s) => s.trim());
const isLook = (head) => sels(head).every((s) => LOOK.test(s));

const removed = [];
const keptMentions = [];
const outParts = [];
for (const b of topLevel(css)) {
  if (b.kind !== 'rule') { outParts.push(b.text); continue; }
  if (b.head.startsWith('@media')) {
    const inner = topLevel(b.body).filter((x) => x.kind === 'rule');
    const keep = inner.filter((r) => !isLook(r.head));
    inner.filter((r) => isLook(r.head)).forEach((r) => removed.push(`  (media) ${r.head.replace(/\s+/g, ' ')}`));
    if (keep.length === 0) continue;
    if (keep.length !== inner.length) { outParts.push(`${b.head} {\n${keep.map((r) => '  ' + r.text.trim()).join('\n\n')}\n}`); continue; }
    outParts.push(b.text);
    continue;
  }
  if (isLook(b.head)) { removed.push(b.head.replace(/\s+/g, ' ')); continue; }
  if (new RegExp(`${esc}__table`).test(b.head)) keptMentions.push(b.head.replace(/\s+/g, ' '));
  outParts.push(b.text);
}
const result = outParts.join('').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
console.log(`${file}: removing ${removed.length} rules`);
removed.forEach((r) => console.log('  - ' + r));
console.log(`still mentions ${prefix}__table in ${keptMentions.length} kept rules:`);
keptMentions.forEach((r) => console.log('  * ' + r));
if (flag === '--write') { fs.writeFileSync(full, result); console.log('WRITTEN'); }
