import fs from 'fs';
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const kinds = process.argv[3].split(',');
const rgb = (s) => s.replace(/rgba?\(([^)]*)\)/g, (m, a) => '#' + a.split(',').slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('') + (a.split(',').length > 3 && +a.split(',')[3] !== 1 ? '/a' : ''));
const sig = (s) => [rgb(s['background-color']), rgb(s.color), s['border-top-width'] === '0px' ? 'noborder' : s['border-top-width'] + ' ' + rgb(s['border-top-color']), s['border-radius'], s.height, s.padding, s['font-size'], s['font-weight']].join(' | ');
const groups = {};
let total = 0;
const PAGEFILTER = process.argv[5] ? new RegExp(process.argv[5]) : null;
for (const [page, items] of Object.entries(d)) for (const it of items) {
  if (PAGEFILTER && !PAGEFILTER.test(page)) continue;
  if (!kinds.includes(it.kind)) continue;
  total++;
  const g = (groups[sig(it.style)] ||= { n: 0, pages: new Set(), cls: {}, texts: new Set(), inline: 0 });
  g.n++; g.pages.add(page.split('/').slice(0, 2).join('/')); g.inline += it.inline ? 1 : 0;
  for (const c of it.cls.split(' ').filter((x) => x && !x.startsWith('is-'))) g.cls[c] = (g.cls[c] || 0) + 1;
  if (g.texts.size < 4) g.texts.add(it.text);
}
const sorted = Object.entries(groups).sort((a, b) => b[1].n - a[1].n);
console.log(`${total} elements, ${sorted.length} distinct looks`);
sorted.slice(0, +(process.argv[4] || 25)).forEach(([s, g], i) => console.log(`\n#${i + 1} x${g.n} inline:${g.inline} pages:${g.pages.size}\n  ${s}\n  cls: ${Object.entries(g.cls).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => `${c}(${n})`).join(' ')}\n  e.g.: ${[...g.texts].join(' / ')}`));
