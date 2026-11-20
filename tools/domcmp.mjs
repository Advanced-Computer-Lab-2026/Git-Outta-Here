import fs from 'fs';
const [A, B] = process.argv.slice(2, 4).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const PROPS = ['display','position','top','left','right','bottom','z-index','float','flex-grow','flex-shrink','flex-basis','flex-direction','flex-wrap','align-items','align-self','justify-content','gap','grid-template-columns','grid-column','width','height','min-width','min-height','max-width','max-height','margin-top','margin-right','margin-bottom','margin-left','padding-top','padding-right','padding-bottom','padding-left','border-top-width','border-top-style','border-top-color','border-right-width','border-right-color','border-bottom-width','border-bottom-color','border-left-width','border-left-color','border-top-left-radius','border-top-right-radius','border-bottom-left-radius','border-bottom-right-radius','background-color','background-image','color','font-family','font-size','font-style','font-weight','line-height','letter-spacing','text-align','text-transform','text-decoration-line','white-space','overflow-x','overflow-y','text-overflow','opacity','cursor','box-shadow','transform','vertical-align','visibility','box-sizing','list-style-type'];
const num = (s) => /^-?[0-9.]+px$/.test(s) ? parseFloat(s) : null;
function nearlyEqual(x, y) {
  const px = x.split("|"), py = y.split("|");
  if (px.length !== py.length || px[0] !== py[0]) return false;
  const [wa, ha] = px[1].split("x").map(Number), [wb, hb] = py[1].split("x").map(Number);
  if (Math.abs(wa - wb) > 0.5 || Math.abs(ha - hb) > 0.5) return false;
  for (let k = 2; k < px.length; k++) { if (px[k] === py[k]) continue; const na = num(px[k]), nb = num(py[k]); if (na === null || nb === null || Math.abs(na - nb) > 0.5) return false; }
  return true;
}
let badStates = 0, badEls = 0, total = 0;
const propCount = {};
for (const [key, a] of Object.entries(A)) {
  const b = B[key];
  if (!b) { console.log('MISSING', key); badStates++; continue; }
  if (a.length !== b.length) { console.log('COUNT', key, a.length, '->', b.length); badStates++; continue; }
  const diffs = [];
  a.forEach((x, i) => {
    total++;
    if (x === b[i]) return;
    if (nearlyEqual(x, b[i])) return;
    const [ta, ra, ...pa] = x.split('|'); const [tb, rb, ...pb] = b[i].split('|');
    const d = [];
    if (ra !== rb) d.push(`rect ${ra} -> ${rb}`);
    PROPS.forEach((p, j) => { if (pa[j] !== pb[j]) { d.push(`${p}: ${pa[j]} -> ${pb[j]}`); propCount[p] = (propCount[p] || 0) + 1; } });
    diffs.push(`#${i} <${ta.toLowerCase()}> ${d.join('; ').slice(0, 220)}`);
  });
  if (diffs.length) { badStates++; badEls += diffs.length; console.log(`DIFF ${key}: ${diffs.length} elements`); diffs.slice(0, +(process.argv[4] || 3)).forEach((d) => console.log('   ', d)); }
}
console.log(`states differing: ${badStates}/${Object.keys(A).length}, elements differing: ${badEls}/${total}`);
console.log('by property:', Object.entries(propCount).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k}:${v}`).join(' '));
