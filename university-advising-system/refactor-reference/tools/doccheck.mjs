import fs from 'fs'; import path from 'path';
const REPO = 'C:/Users/rodai/Projects/Uni/DMET 706/Git-Outta-Here';
const CLIENT = `${REPO}/university-advising-system/client/src`;
const all = []; (function w(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { if (e.name==='node_modules') continue; const p=path.join(d,e.name); if (e.isDirectory()) w(p); else all.push(p.split(path.sep).join('/')); } })(CLIENT);
const baseSet = new Set(all.map((p) => path.basename(p)));
const files = process.argv.slice(2);
const STALE = /StudentFilterDrawer|StudentFilterTrigger|sf-toolbar|sf-field|sf-chip|sf-active|sf-table|sfd-|AdminSidebar|adminLayout\.css|advisorLayout\.css|coordinatorLayout\.css|studentLayout\.css|StudentsPageStyles|admin-(app|sidebar|topbar|logout)|admin-ui-pill|btn-primary|btn-secondary/;
for (const f of files) {
  const t = fs.readFileSync(`${REPO}/${f}`, 'utf8');
  const bad = new Set(); const stale = [];
  for (const m of t.matchAll(/`([\w./-]+\.(?:jsx|js|css))`/g)) { const base = path.basename(m[1]); if (!baseSet.has(base)) bad.add(m[1]); }
  t.split('\n').forEach((l, i) => { if (STALE.test(l)) stale.push(`${i + 1}: ${l.slice(0, 110)}`); });
  console.log(`## ${f}: missing files: ${[...bad].join(', ') || 'none'}; stale terms: ${stale.length}`);
  stale.slice(0, 6).forEach((s) => console.log('   ', s));
}
