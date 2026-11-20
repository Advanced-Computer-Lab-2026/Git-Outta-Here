import fs from 'fs'; import path from 'path';
const REPO = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here';
const CLIENT = `${REPO}/university-advising-system/client`;
const exists = (p) => fs.existsSync(p);
let problems = 0;
const say = (m) => { problems++; console.log('  PROBLEM', m); };

// 1) every path in the generated tree exists, and every client file appears in the tree
const tree = fs.readFileSync(`${REPO}/docs/file_structure/client_structure.md`, 'utf8').split('\n');
const treeNames = new Set();
const stack = [];
for (const line of tree) {
  const m = line.match(/^([│ ]*)(?:├── |└── )(\S.*?)\s{2,}#|^([│ ]*)(?:├── |└── )(\S.*?)\s*$/);
  if (!m) continue;
  const prefix = (m[1] ?? m[3]) || '';
  const name = (m[2] ?? m[4]).replace(/\/$/, '');
  const depth = Math.floor(prefix.length / 4);
  stack.length = depth; stack[depth] = name;
  const rel = stack.slice(0, depth + 1).join('/');
  treeNames.add(rel);
  if (!exists(`${CLIENT}/${rel}`)) say(`tree lists missing path: ${rel}`);
}
let fsCount = 0;
(function walk(d, rel) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', 'dist'].includes(e.name) || e.name.startsWith('.')) continue; const r = rel ? `${rel}/${e.name}` : e.name; fsCount++; if (!treeNames.has(r)) say(`file missing from tree: ${r}`); if (e.isDirectory()) walk(`${d}/${e.name}`, r); } })(CLIENT, '');
console.log(`client tree: ${treeNames.size} entries in doc, ${fsCount} on disk`);

// 2) every route in AppRoutes is in the page map
const routes = [...fs.readFileSync(`${CLIENT}/src/routes/AppRoutes.jsx`, 'utf8').matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*');
const pm = fs.readFileSync(`${REPO}/docs/frontend/page_map.md`, 'utf8');
for (const r of routes) if (!pm.includes('`' + r + '`')) say(`route missing from page_map: ${r}`);
console.log(`routes: ${routes.length}, all present in page_map: ${routes.every((r) => pm.includes('`' + r + '`'))}`);

// 3) every service file has a section in the page map
for (const f of fs.readdirSync(`${CLIENT}/src/services`).filter((x) => x.endsWith('.js'))) { const n = f.replace('.js', ''); const code = fs.readFileSync(`${CLIENT}/src/services/${f}`, 'utf8'); if (/\bapi\.(get|post|put|patch|delete)\(/.test(code) && !pm.includes('### `' + n + '`')) say(`service without section: ${n}`); }

// 4) backticked source files named in the client docs exist
const baseSet = new Set(); (function w(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { if (e.name==='node_modules') continue; const p=`${d}/${e.name}`; if (e.isDirectory()) w(p); else baseSet.add(e.name); } })(`${CLIENT}/src`);
for (const f of ['docs/frontend/styling.md', 'docs/frontend/page_map.md', 'docs/file_details/client/global_infrastructure.md', 'docs/file_details/client/scheduling_planning.md', 'docs/file_details/client/calendar_sync.md', 'README.md', 'docs/file_structure/structure.md']) {
  const t = fs.readFileSync(`${REPO}/${f}`, 'utf8');
  for (const m of t.matchAll(/`([\w./-]+\.(?:jsx|js|css))`/g)) { const b = path.basename(m[1]); if (!baseSet.has(b) && !/^(server|tests|seed|diag-slot|vite)/.test(m[1]) && !['package.json'].includes(b)) say(`${f}: references missing file ${m[1]}`); }
}
console.log(problems ? `${problems} problem(s)` : 'all checks passed');
