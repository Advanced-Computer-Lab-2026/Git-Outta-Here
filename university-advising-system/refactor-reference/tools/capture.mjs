import fs from 'fs'; import path from 'path';
import { launch, session, BASE } from './lib.mjs';
const OUT = process.argv[2];            // output dir (…/refactor-reference/before)
const ONLY = process.argv[3];           // optional role filter
const log = [];
const settle = async (p) => { try { await p.waitForLoadState('networkidle', { timeout: 8000 }); } catch {} await p.waitForTimeout(600); };
async function shot(p, role, name) {
  const dir = path.join(OUT, role); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.png`);
  await p.screenshot({ path: file, fullPage: !/^(overlay|students-filter)/.test(name) });
  log.push(`${role}/${name}.png\t${p.url().replace(BASE, '')}`);
  console.log('ok', role, name, p.url().replace(BASE, ''));
}
async function go(p, url) { await p.goto(BASE + url, { waitUntil: 'domcontentloaded' }); await settle(p); }
async function tryDo(label, fn) { try { await fn(); } catch (e) { console.log('FAIL', label, e.message.split('\n')[0]); } }
// Click first table body row / link and return resulting pathname
async function firstDetailUrl(p, listUrl, rowSel = 'tbody tr') {
  await go(p, listUrl);
  const href = await p.$$eval('a[href]', (as, base) => as.map(a => a.getAttribute('href')).find(h => h && h.startsWith(base) && h.length > base.length + 1), listUrl);
  if (href) return href;
  await p.locator(rowSel).first().click(); await settle(p);
  return new URL(p.url()).pathname;
}
async function overlays(p, role, startUrl) {
  await go(p, startUrl);
  await tryDo(role + ' account overlay', async () => {
    await p.locator('[aria-label*="account" i], [aria-label*="profile" i]').first().click(); await p.waitForTimeout(500);
    await shot(p, role, 'overlay-account');
    await p.getByRole('button', { name: /log ?out|sign ?out/i }).first().click(); await p.waitForTimeout(500);
    await shot(p, role, 'overlay-logout-confirm');
    await p.keyboard.press('Escape');
  });
  await go(p, startUrl);
  await tryDo(role + ' notification overlay', async () => {
    await p.locator('[aria-label*="notification" i]').first().click(); await p.waitForTimeout(700);
    await shot(p, role, 'overlay-notifications');
  });
}
async function filters(p, role, url) {
  await go(p, url);
  await tryDo(role + ' filter drawer', async () => {
    await p.getByRole('button', { name: /filter/i }).first().click(); await p.waitForTimeout(600);
    await shot(p, role, 'students-filter-open');
  });
}
const cfg = {
  admin: async (p) => {
    const sid = await firstDetailUrl(p, '/admin/students');
    const pages = { dashboard: '/admin/dashboard', students: '/admin/students', 'student-details': sid, users: '/admin/users', 'academic-terms': '/admin/terms', 'academic-terms-new': '/admin/terms/new', profile: '/admin/profile', notifications: '/admin/notifications', 'activity-log': '/admin/activity' };
    for (const [n, u] of Object.entries(pages)) { await go(p, u); await shot(p, 'admin', n); }
    const id = sid.split('/').pop(); await tryDo('admin weekly', async () => { await go(p, `/admin/schedule/${id}`); await shot(p, 'admin', 'weekly-schedule'); });
    await filters(p, 'admin', '/admin/students'); await overlays(p, 'admin', '/admin/dashboard');
  },
  coordinator: async (p) => {
    const sid = await firstDetailUrl(p, '/coordinator/students');
    const pages = { dashboard: '/coordinator/dashboard', students: '/coordinator/students', 'student-details': sid, advisors: '/coordinator/advisors', 'pending-work': '/coordinator/pending-work', profile: '/coordinator/profile', notifications: '/coordinator/notifications', 'schedule-templates': '/coordinator/schedule-templates', 'schedule-builder': '/coordinator/schedule-builder' };
    for (const [n, u] of Object.entries(pages)) { await go(p, u); await shot(p, 'coordinator', n); }
    const id = sid.split('/').pop(); await tryDo('coord weekly', async () => { await go(p, `/coordinator/schedule/${id}`); await shot(p, 'coordinator', 'weekly-schedule'); });
    await tryDo('assign students', async () => {
      await go(p, '/coordinator/schedule-templates');
      const href = await p.$$eval('a[href]', as => as.map(a => a.getAttribute('href')).find(h => /schedule-templates\/[^/]+/.test(h || '')));
      if (href) await go(p, href.includes('/students') ? href : href + '/students');
      else { await p.getByRole('button', { name: /assign students/i }).first().click(); await settle(p); }
      await shot(p, 'coordinator', 'assign-students');
    });
    await filters(p, 'coordinator', '/coordinator/students'); await overlays(p, 'coordinator', '/coordinator/pending-work');
  },
  advisor: async (p) => {
    const sid = await firstDetailUrl(p, '/advisor/students');
    const pages = { dashboard: '/advisor/dashboard', students: '/advisor/students', 'student-details': sid, profile: '/advisor/profile', notifications: '/advisor/notifications', 'schedule-builder': '/advisor/schedule-builder' };
    for (const [n, u] of Object.entries(pages)) { await go(p, u); await shot(p, 'advisor', n); }
    const id = sid.split('/').pop(); await tryDo('adv weekly', async () => { await go(p, `/advisor/schedule/${id}`); await shot(p, 'advisor', 'weekly-schedule'); });
    await filters(p, 'advisor', '/advisor/students'); await overlays(p, 'advisor', '/advisor/dashboard');
  },
  student: async (p) => {
    const pages = { dashboard: '/student/dashboard', profile: '/student/profile', notifications: '/student/notifications', 'weekly-schedule': '/student/schedule', 'registered-courses': '/student/registered-courses', swaps: '/student/swaps', 'swaps-request': '/student/swaps/request', courses: '/student/courses' };
    for (const [n, u] of Object.entries(pages)) { await go(p, u); await shot(p, 'student', n); }
    await tryDo('registered course slots', async () => {
      await go(p, '/student/registered-courses');
      const href = await p.$$eval('a[href]', as => as.map(a => a.getAttribute('href')).find(h => /registered-courses\/[^/]+/.test(h || '')));
      if (href) await go(p, href); else { await p.locator('tbody tr, [class*=card]').first().click(); await settle(p); }
      await shot(p, 'student', 'registered-course-slots');
    });
    await overlays(p, 'student', '/student/dashboard');
  },
};
const b = await launch();
// Unauthenticated pages
if (!ONLY || ONLY === 'auth') {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  for (const [n, u] of Object.entries({ login: '/login', 'forgot-password': '/forgot-password', 'reset-password': '/reset-password?token=reference', 'setup-password': '/setup-password?token=reference' })) { await go(p, u); await shot(p, 'auth', n); }
  await ctx.close();
}
for (const role of Object.keys(cfg)) {
  if (ONLY && ONLY !== role) continue;
  const { ctx } = await session(b, role); const p = await ctx.newPage();
  await tryDo(role, () => cfg[role](p)); await ctx.close();
}
await b.close();
fs.appendFileSync(path.join(OUT, '_capture-log.tsv'), log.join('\n') + '\n');
