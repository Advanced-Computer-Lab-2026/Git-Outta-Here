import fs from 'fs';
const [A, B] = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const STD = ['admin/students','admin/users','admin/terms','coordinator/students','coordinator/advisors','advisor/students','student/registered-courses','student/swaps','student/swaps-eligible','coordinator/schedule-templates','coordinator/assign-students'];
for (const [page, ra] of Object.entries(A)) {
  const rb = B[page]; if (!rb) { console.log('MISSING', page); continue; }
  const diffs = {};
  ra.tables.forEach((ta, i) => {
    const tb = rb.tables[i]; if (!tb) { diffs.__missing = 1; return; }
    for (const part of Object.keys(ta)) {
      if (typeof ta[part] !== 'object' || ta[part] === null) { if (JSON.stringify(ta[part]) !== JSON.stringify(tb[part]) && part !== 'className' && part !== 'wrapClass' && part !== 'index') diffs[part] = 'null-mismatch'; continue; }
      for (const prop of Object.keys(ta[part])) if (ta[part][prop] !== (tb[part] || {})[prop]) (diffs[part + '.' + prop] ||= []).push(`${ta[part][prop]} -> ${(tb[part] || {})[prop]}`);
    }
  });
  const n = Object.keys(diffs).length;
  console.log(`${STD.includes(page) ? 'STANDARD ' : 'adopting '} ${page}: ${n} differing properties`);
  if (STD.includes(page) && n) for (const [k, v] of Object.entries(diffs)) console.log('     ', k, Array.isArray(v) ? v[0] : v);
}
