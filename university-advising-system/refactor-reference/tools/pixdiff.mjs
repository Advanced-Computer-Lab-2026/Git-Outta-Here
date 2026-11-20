import fs from 'fs'; import path from 'path';
import { PNG } from 'pngjs'; import pixelmatch from 'pixelmatch';
const [BEFORE, AFTER, DIFF] = process.argv.slice(2);
let bad = 0, total = 0;
for (const role of fs.readdirSync(BEFORE).filter((d) => fs.statSync(path.join(BEFORE, d)).isDirectory())) {
  for (const f of fs.readdirSync(path.join(BEFORE, role)).filter((x) => x.endsWith('.png'))) {
    const pa = path.join(AFTER, role, f); if (!fs.existsSync(pa)) { console.log('MISSING', role, f); bad++; continue; }
    const a = PNG.sync.read(fs.readFileSync(path.join(BEFORE, role, f))), b = PNG.sync.read(fs.readFileSync(pa)); total++;
    if (a.width !== b.width || a.height !== b.height) { console.log('SIZE', role, f, `${a.width}x${a.height} -> ${b.width}x${b.height}`); bad++; continue; }
    const d = new PNG({ width: a.width, height: a.height });
    const n = pixelmatch(a.data, b.data, d.data, a.width, a.height, { threshold: 0.1 });
    if (n > 0) { bad++; console.log('DIFF', role, f, n, 'px'); fs.mkdirSync(path.join(DIFF, role), { recursive: true }); fs.writeFileSync(path.join(DIFF, role, f), PNG.sync.write(d)); }
  }
}
console.log(`compared ${total}, differing ${bad}`);
