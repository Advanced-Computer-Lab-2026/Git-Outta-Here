// Makes generated class prefixes unique when two components share a file name.
import fs from 'fs';
import path from 'path';

const SRC = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here/university-advising-system/client/src';
const WRITE = process.argv.includes('--write');
const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[_\s]+/g, '-').toLowerCase();
function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, ext, out); } else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}
const jsx = walk(SRC, '.jsx');
// which files use their own generated prefix?
const groups = new Map();
for (const f of jsx) {
  const block = kebab(path.basename(f, '.jsx'));
  const t = fs.readFileSync(f, 'utf8');
  if (new RegExp(`['"\\s\`]${block}__[a-z0-9-]+`).test(t)) { if (!groups.has(block)) groups.set(block, []); groups.get(block).push(f); }
}
let renamed = 0;
for (const [block, list] of groups) {
  if (list.length < 2) continue;
  const used = new Set();
  for (const f of list) {
    // the component that lives in its own folder (Foo/Foo.jsx) keeps the plain name
    if (kebab(path.basename(path.dirname(f))) === block) { used.add(block); continue; }
    let nb = `${kebab(path.basename(path.dirname(f)))}-${block}`;
    // still colliding (same parent name)? add the grandparent
    if (used.has(nb)) nb = `${kebab(path.basename(path.dirname(path.dirname(f))))}-${nb}`;
    used.add(nb);
    const re = new RegExp(`(?<![\\w-])${block}__`, 'g');
    // JSX
    const code = fs.readFileSync(f, 'utf8');
    const out = code.replace(re, `${nb}__`);
    // private css files (same folder, imported only here) + generated sibling css
    const cssTargets = [...code.matchAll(/^import\s+['"](\.[^'"]+\.css)['"];?\s*$/gm)].map((m) => path.resolve(path.dirname(f), m[1])).filter((p) => p.startsWith(path.dirname(f)) && !p.includes('.module.') && fs.existsSync(p));
    console.log(`${block} -> ${nb}  (${path.relative(SRC, f)})  css: ${cssTargets.map((c) => path.basename(c)).join(', ')}`);
    if (WRITE) {
      fs.writeFileSync(f, out);
      for (const c of cssTargets) {
        const css = fs.readFileSync(c, 'utf8');
        const o = css.replace(re, `${nb}__`);
        if (o !== css) { fs.writeFileSync(c, o); renamed++; }
      }
    }
  }
}
console.log('css files renamed:', renamed);
