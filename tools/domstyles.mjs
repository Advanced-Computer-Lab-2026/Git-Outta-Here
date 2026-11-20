// Per-element computed-style snapshot of many pages and UI states. Class names are ignored, so a
// refactor that only moves styles around (inline -> class) must produce identical snapshots.
// usage: node domstyles.mjs <out.json> [roleFilter]
import fs from 'fs';
import { launch, session, BASE } from './lib.mjs';

const OUT = process.argv[2];
const ONLY = process.argv[3];

const PROPS = ['display', 'position', 'top', 'left', 'right', 'bottom', 'z-index', 'float', 'flex-grow', 'flex-shrink', 'flex-basis', 'flex-direction', 'flex-wrap', 'align-items', 'align-self', 'justify-content', 'gap', 'grid-template-columns', 'grid-column', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top-width', 'border-top-style', 'border-top-color', 'border-right-width', 'border-right-color', 'border-bottom-width', 'border-bottom-color', 'border-left-width', 'border-left-color', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius', 'background-color', 'background-image', 'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'text-decoration-line', 'white-space', 'overflow-x', 'overflow-y', 'text-overflow', 'opacity', 'cursor', 'box-shadow', 'transform', 'vertical-align', 'visibility', 'box-sizing', 'list-style-type'];

const COMMON = {
  admin: ['/admin/dashboard', '/admin/students', '/admin/users', '/admin/terms', '/admin/terms/new', '/admin/courses', '/admin/courses/new', '/admin/offerings', '/admin/offerings/new', '/admin/activity', '/admin/extra-hours-financials', '/admin/profile', '/admin/notifications', '/admin/import'],
  coordinator: ['/coordinator/dashboard', '/coordinator/students', '/coordinator/advisors', '/coordinator/pending-work', '/coordinator/schedule-templates', '/coordinator/schedule-builder', '/coordinator/requests/slot-changes', '/coordinator/requests/mandatory-removal', '/coordinator/graduation-plans', '/coordinator/extra-hours-financials', '/coordinator/requests/exit-exams', '/coordinator/requests/extra-hours', '/coordinator/profile', '/coordinator/notifications', '/coordinator/activity'],
  advisor: ['/advisor/dashboard', '/advisor/students', '/advisor/schedule-builder', '/advisor/requests', '/advisor/requests/slot-changes', '/advisor/requests/extra-hours', '/advisor/requests/exit-exams', '/advisor/graduation-plans', '/advisor/profile', '/advisor/notifications'],
  student: ['/student/dashboard', '/student/profile', '/student/notifications', '/student/schedule', '/student/registered-courses', '/student/swaps', '/student/swaps/request', '/student/courses', '/student/requests', '/student/preferences', '/student/graduation', '/student/wallet', '/student/finances', '/student/extra-hours', '/student/calendar', '/student/academic-records', '/student/transcript'],
};

const snapshot = (props) => {
  const out = [];
  const skip = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'NOSCRIPT', 'TITLE']);
  for (const el of document.body.querySelectorAll('*')) {
    if (skip.has(el.tagName)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    out.push(`${el.tagName}|${Math.round(r.width * 10) / 10}x${Math.round(r.height * 10) / 10}|${props.map((p) => cs.getPropertyValue(p)).join('|')}`);
  }
  return out;
};

const results = {};
const conflicts = new Set();
const b = await launch();

// ── optional explain mode: EXPLAIN=<baseline.json> prints, for each differing element, the CSS rules
// that set the differing properties on it ──
const BEFORE = process.env.EXPLAIN ? JSON.parse(fs.readFileSync(process.env.EXPLAIN, 'utf8')) : null;
const px = (s) => (/^-?[0-9.]+px$/.test(s) ? parseFloat(s) : null);
function nearly(x, y) {
  const a = x.split('|'); const c = y.split('|');
  if (a.length !== c.length || a[0] !== c[0]) return false;
  const [wa, ha] = a[1].split('x').map(Number); const [wb, hb] = c[1].split('x').map(Number);
  if (Math.abs(wa - wb) > 0.5 || Math.abs(ha - hb) > 0.5) return false;
  for (let k = 2; k < a.length; k++) {
    if (a[k] === c[k]) continue;
    const na = px(a[k]); const nb = px(c[k]);
    if (na === null || nb === null || Math.abs(na - nb) > 0.5) return false;
  }
  return true;
}
const explainElement = ([idx, props, before, after]) => {
  const skip = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'NOSCRIPT', 'TITLE']);
  const els = [...document.body.querySelectorAll('*')].filter((e) => !skip.has(e.tagName));
  const el = els[idx];
  const bp = before.split('|').slice(2);
  const ap = after.split('|').slice(2);
  const diffProps = props.filter((p, j) => bp[j] !== ap[j]);
  const rules = [];
  const visit = (list) => {
    for (const r of list) {
      if (r.cssRules && !r.selectorText) { visit(r.cssRules); continue; }
      if (!r.style || !r.selectorText) continue;
      let hit = false;
      try { hit = el.matches(r.selectorText); } catch (e) { hit = false; }
      if (!hit) continue;
      for (const p of diffProps) {
        const short = p.replace(/-(top|right|bottom|left)(-width|-style|-color)?$/, '');
        const v = r.style.getPropertyValue(p) || r.style.getPropertyValue(short);
        if (v) rules.push(`${r.selectorText} { ${p}: ${v} }`);
      }
    }
  };
  for (const sh of document.styleSheets) { try { visit(sh.cssRules); } catch (e) { /* cross-origin */ } }
  return {
    tag: el.tagName.toLowerCase(),
    cls: typeof el.className === 'string' ? el.className : '',
    diffs: diffProps.map((p) => `${p}: ${bp[props.indexOf(p)]} -> ${ap[props.indexOf(p)]}`),
    rules: [...new Set(rules)].slice(0, 8),
  };
};

async function snap(p, key) {
  try {
    await p.waitForTimeout(500);
    results[key] = await p.evaluate(snapshot, PROPS);
    console.log('ok', key, results[key].length);
    if (BEFORE && BEFORE[key] && BEFORE[key].length === results[key].length) {
      const bad = [];
      results[key].forEach((x, i) => { if (!nearly(BEFORE[key][i], x)) bad.push(i); });
      for (const i of bad.slice(0, +(process.env.MAXEXPLAIN || 4))) {
        const info = await p.evaluate(explainElement, [i, PROPS, BEFORE[key][i], results[key][i]]);
        console.log(`   EXPLAIN ${key} #${i} <${info.tag} class="${info.cls}">`);
        info.diffs.slice(0, 4).forEach((d) => console.log(`      ${d}`));
        info.rules.forEach((r) => console.log(`      rule: ${r}`));
        // conflicts: a converted class and another rule both set a differing property
        const classes = info.cls.split(/\s+/);
        for (const d of info.diffs) {
          const prop = d.split(":")[0];
          const ofProp = info.rules.filter((r) => r.includes("{ " + prop + ":"));
          const gen = ofProp.map((r) => r.split(" {")[0]).filter((s) => /^\.[\w-]+$/.test(s) && classes.includes(s.slice(1)) && /(__[a-z0-9]+-[0-9]+|__[a-z-]+)$/.test(s));
          if (gen.length && ofProp.length > gen.length) conflicts.add(gen[0].slice(1) + "  <=  " + ofProp.filter((r) => !gen.includes(r.split(" {")[0])).map((r) => r.split(" {")[0]).join(" | "));
        }
      }
    }
  } catch (e) { console.log('FAIL', key, e.message.split('\n')[0]); }
}
async function visit(p, role, url, key, after) {
  try {
    await p.goto(BASE + url, { waitUntil: 'networkidle' });
    await p.waitForTimeout(500);
    if (after) await after(p);
    await snap(p, key || `${role}${url}`);
  } catch (e) { console.log('FAIL', role + url, e.message.split('\n')[0]); }
}
const clickIf = async (p, name) => { const l = p.getByRole('button', { name }).first(); if (await l.count()) { await l.click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(500); } };
const firstHref = (p, re) => p.$$eval('a[href]', (as, src) => as.map((a) => a.getAttribute('href')).find((h) => new RegExp(src).test(h || '')), re.source);

for (const role of Object.keys(COMMON)) {
  if (ONLY && ONLY !== role) continue;
  const { ctx } = await session(b, role);
  const p = await ctx.newPage();
  for (const u of COMMON[role]) await visit(p, role, u);

  if (role === 'admin') {
    await p.goto(BASE + '/admin/students', { waitUntil: 'networkidle' });
    const sd = await firstHref(p, /^\/admin\/students\/[^/]+$/);
    if (sd) { await visit(p, role, sd, `${role}/student-details`); await visit(p, role, `${sd}/history`, `${role}/student-history`); }
    await visit(p, role, '/admin/offerings', `${role}/offerings-create-click`, (pg) => clickIf(pg, /create offering/i));
    await visit(p, role, '/admin/courses', `${role}/courses-kebab`, async (pg) => { const k = pg.locator('.kebab-trigger-btn').first(); if (await k.count()) await k.click(); });
  }
  if (role === 'coordinator') {
    await p.goto(BASE + '/coordinator/students', { waitUntil: 'networkidle' });
    const sd = await firstHref(p, /^\/coordinator\/students\/[^/]+$/);
    if (sd) { await visit(p, role, sd, `${role}/student-details`); await visit(p, role, `${sd}/academic-records`, `${role}/academic-records`); await visit(p, role, `/coordinator/schedule-builder?studentId=${sd.split('/').pop()}`, `${role}/builder-student`); }
    await visit(p, role, '/coordinator/schedule-templates', `${role}/template-students`, (pg) => clickIf(pg, /assign students/i));
    await visit(p, role, '/coordinator/requests/exit-exams', `${role}/exit-exams-click`, async (pg) => { const r = pg.locator('tbody tr').first(); if (await r.count()) await r.click().catch(() => {}); });
    await visit(p, role, '/coordinator/requests/mandatory-removal', `${role}/mandatory-click`, async (pg) => { const r = pg.locator('tbody tr').first(); if (await r.count()) await r.click().catch(() => {}); });
  }
  if (role === 'advisor') {
    await visit(p, role, '/advisor/students/64-10001', `${role}/student-details`);
    await visit(p, role, '/advisor/students/64-10001/academic-records', `${role}/academic-records`);
    await visit(p, role, '/advisor/schedule-builder?studentId=64-10001', `${role}/builder-student`);
    await visit(p, role, '/advisor/requests/extra-hours', `${role}/eh-create`, (pg) => clickIf(pg, 'Request Extra Hours'));
    await visit(p, role, '/advisor/requests/exit-exams', `${role}/exit-create`, (pg) => clickIf(pg, /request exit exam/i));
    await visit(p, role, '/advisor/graduation-plans', `${role}/grad-click`, async (pg) => { const r = pg.locator('tbody tr button, tbody tr').first(); if (await r.count()) await r.click().catch(() => {}); });
    await visit(p, role, '/advisor/schedule/64-10001', `${role}/weekly`);
  }
  if (role === 'student') {
    await visit(p, role, '/student/registered-courses/EDPT%20201', `${role}/course-slots`);
    await visit(p, role, '/student/preferences', `${role}/prefs-rank`, (pg) => clickIf(pg, /rank preferences/i));
    await visit(p, role, '/student/extra-hours', `${role}/eh-row`, async (pg) => { const r = pg.locator('button[class*=row], tbody tr').first(); if (await r.count()) await r.click().catch(() => {}); });
    await visit(p, role, '/student/wallet', `${role}/wallet-click`, (pg) => clickIf(pg, /add|top|deposit/i));
    await visit(p, role, '/student/dashboard', `${role}/bell`, async (pg) => { const bell = pg.locator('[aria-label*="notification" i]').first(); if (await bell.count()) await bell.click(); });
  }
  // shared overlays
  await visit(p, role, `/${role}/${role === 'student' ? 'profile' : 'dashboard'}`, `${role}/account-menu`, async (pg) => { await pg.locator('[aria-label*="account" i]').first().click().catch(() => {}); });
  await ctx.close();
}
await b.close();
fs.writeFileSync(OUT, JSON.stringify(results));
if (BEFORE) { console.log('CONFLICTS ' + conflicts.size); [...conflicts].forEach((c) => console.log('  BUMP ' + c)); }
const n = Object.values(results).reduce((s, a) => s + a.length, 0);
console.log('states', Object.keys(results).length, 'elements', n);
