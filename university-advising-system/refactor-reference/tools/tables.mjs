// Baseline for every page that renders tables: screenshot + computed styles of each table's parts.
// usage: node tables.mjs <outDir>
import fs from 'fs';
import path from 'path';
import { launch, session, BASE } from './lib.mjs';

const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });

const PROPS = ['display', 'width', 'min-width', 'max-width', 'height', 'margin', 'padding', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'border-collapse', 'border-spacing', 'background-color', 'color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'text-align', 'vertical-align', 'white-space', 'overflow-x', 'overflow-wrap', 'box-shadow', 'cursor', 'position'];
const PARTS = {
  wrap: (t) => t.closest('.data-table') || t.parentElement,
  table: (t) => t,
  headRow: (t) => t.querySelector('thead tr'),
  th: (t) => t.querySelector('thead th'),
  thLast: (t) => [...t.querySelectorAll('thead th')].pop(),
  row: (t) => t.querySelector('tbody tr'),
  td: (t) => t.querySelector('tbody tr td'),
  tdSecond: (t) => t.querySelector('tbody tr td:nth-child(2)'),
  tdLast: (t) => [...t.querySelectorAll('tbody tr:last-child td')].pop(),
};

const results = {};
const b = await launch();

async function firstHref(p, listUrl, re) {
  await p.goto(BASE + listUrl, { waitUntil: 'networkidle' });
  return p.$$eval('a[href]', (as, src) => as.map((a) => a.getAttribute('href')).find((h) => new RegExp(src).test(h || '')), re.source);
}

async function visit(p, role, name, url, after) {
  try {
    await p.goto(BASE + url, { waitUntil: 'networkidle' });
    await p.waitForTimeout(600);
    if (after) await after(p);
    const dir = path.join(OUT, role);
    fs.mkdirSync(dir, { recursive: true });
    await p.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
    const tables = await p.evaluate(([props, parts]) => {
      const fns = Object.fromEntries(Object.entries(parts).map(([k, src]) => [k, eval(src)]));
      return [...document.querySelectorAll('table')].map((t, i) => {
        const out = { index: i, className: t.className, wrapClass: (t.closest('.data-table') || t.parentElement)?.className || '' };
        for (const [k, fn] of Object.entries(fns)) {
          const el = fn(t);
          if (!el) { out[k] = null; continue; }
          const cs = getComputedStyle(el);
          const o = {};
          for (const prop of props) o[prop] = cs.getPropertyValue(prop);
          out[k] = o;
        }
        return out;
      });
    }, [PROPS, Object.fromEntries(Object.entries(PARTS).map(([k, f]) => [k, f.toString()]))]);
    results[`${role}/${name}`] = { url: p.url().replace(BASE, ''), tables };
    console.log('ok', role, name, `tables=${tables.length}`);
  } catch (e) {
    console.log('FAIL', role, name, e.message.split('\n')[0]);
  }
}

// admin
{
  const { ctx } = await session(b, 'admin');
  const p = await ctx.newPage();
  const hist = (await firstHref(p, '/admin/students', /^\/admin\/students\/[^/]+$/)) || '/admin/students';
  for (const [n, u] of Object.entries({
    students: '/admin/students', users: '/admin/users', terms: '/admin/terms', courses: '/admin/courses', offerings: '/admin/offerings',
    activity: '/admin/activity', 'extra-hours-financials': '/admin/extra-hours-financials', 'student-history': `${hist}/history`,
  })) await visit(p, 'admin', n, u);
  await ctx.close();
}
// coordinator
{
  const { ctx } = await session(b, 'coordinator');
  const p = await ctx.newPage();
  const sid = ((await firstHref(p, '/coordinator/students', /^\/coordinator\/students\/[^/]+$/)) || '').split('/').pop();
  const tpl = await firstHref(p, '/coordinator/schedule-templates', /schedule-templates\/[^/]+/);
  for (const [n, u] of Object.entries({
    students: '/coordinator/students', advisors: '/coordinator/advisors', 'mandatory-removal': '/coordinator/requests/mandatory-removal',
    'schedule-templates': '/coordinator/schedule-templates', 'extra-hours-financials': '/coordinator/extra-hours-financials',
    activity: '/coordinator/activity', ...(sid ? { 'weekly-schedule': `/coordinator/schedule/${sid}` } : {}),
  })) await visit(p, 'coordinator', n, u);
  await visit(p, 'coordinator', 'assign-students', '/coordinator/schedule-templates', async (pg) => { await pg.getByRole('button', { name: /assign students/i }).first().click(); await pg.waitForTimeout(800); });
  await ctx.close();
}
// advisor
{
  const { ctx } = await session(b, 'advisor');
  const p = await ctx.newPage();
  for (const [n, u] of Object.entries({ students: '/advisor/students', 'extra-hours-requests': '/advisor/requests/extra-hours' })) await visit(p, 'advisor', n, u);
  await ctx.close();
}
// student
{
  const { ctx } = await session(b, 'student');
  const p = await ctx.newPage();
  for (const [n, u] of Object.entries({
    requests: '/student/requests', 'registered-courses': '/student/registered-courses', swaps: '/student/swaps', 'weekly-schedule': '/student/schedule',
  })) await visit(p, 'student', n, u);
  await visit(p, 'student', 'swaps-eligible', '/student/swaps', async (pg) => { await pg.getByText('Eligible Requests').first().click(); await pg.waitForTimeout(600); });
  await ctx.close();
}
await b.close();
fs.writeFileSync(path.join(OUT, '_tables-computed.json'), JSON.stringify(results, null, 1));
console.log('pages', Object.keys(results).length, 'tables', Object.values(results).reduce((n, r) => n + r.tables.length, 0));
