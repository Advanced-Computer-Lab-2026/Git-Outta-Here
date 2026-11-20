import fs from 'fs';
const [a, b] = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
let n = 0; const seen = {};
const walk = (x, y, path) => {
  if (x && typeof x === 'object' && y && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], [...path, k]); return; }
  if (JSON.stringify(x) !== JSON.stringify(y)) { n++; const key = path.slice(1).join('.'); (seen[key] ||= []).push(`${path[0]}: ${JSON.stringify(x)} -> ${JSON.stringify(y)}`); }
};
walk(a, b, []);
for (const [k, v] of Object.entries(seen)) console.log(k, '\n   ', v.slice(0, 4).join('\n    '), v.length > 4 ? `\n    (+${v.length - 4} more)` : '');
console.log('total differences:', n);
