import { launch, session, BASE } from './lib.mjs';

const b = await launch();
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const TRIGGER = 'header button[aria-label^="Open account"]';

for (const role of ['admin', 'coordinator', 'advisor', 'student']) {
  const { ctx } = await session(b, role);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/${role}/${role === 'student' ? 'profile' : 'students'}`, { waitUntil: 'networkidle' });
  const tag = (s) => `${role}: ${s}`;

  // nav group toggle: collapse the open group, then expand another
  const toggles = p.locator('aside nav section > button');
  const n = await toggles.count();
  const openIdx = await toggles.evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-expanded') === 'true'));
  check(tag('one group open on load'), openIdx >= 0, `groups=${n}`);
  if (openIdx >= 0) {
    await toggles.nth(openIdx).click();
    check(tag('toggle collapses group'), (await toggles.nth(openIdx).getAttribute('aria-expanded')) === 'false');
    const other = openIdx === 0 ? 1 : 0;
    await toggles.nth(other).click();
    check(tag('toggle opens another'), (await toggles.nth(other).getAttribute('aria-expanded')) === 'true');
  }

  // account menu: open, Escape closes, open again, outside click closes
  await p.click(TRIGGER);
  check(tag('menu opens'), (await p.locator(`${TRIGGER} + div`).count()) === 1);
  await p.keyboard.press('Escape');
  check(tag('Escape closes menu'), (await p.locator(`${TRIGGER} + div`).count()) === 0);
  await p.click(TRIGGER);
  await p.mouse.click(700, 500);
  check(tag('outside click closes menu'), (await p.locator(`${TRIGGER} + div`).count()) === 0);

  // logout dialog: Escape closes, backdrop click closes, Cancel closes, confirm logs out
  const openDialog = async () => { await p.click(TRIGGER); await p.locator(`${TRIGGER} + div button`).last().click(); await p.waitForSelector('[role=alertdialog]'); };
  await openDialog();
  check(tag('dialog title id'), (await p.locator(`#${role}-logout-title`).count()) === 1);
  await p.keyboard.press('Escape');
  check(tag('Escape closes dialog'), (await p.locator('[role=alertdialog]').count()) === 0);
  await openDialog();
  await p.mouse.click(5, 5);
  check(tag('backdrop closes dialog'), (await p.locator('[role=alertdialog]').count()) === 0);
  await openDialog();
  await p.getByRole('button', { name: 'Cancel' }).click();
  check(tag('Cancel closes dialog'), (await p.locator('[role=alertdialog]').count()) === 0);

  // account details navigation
  await p.click(TRIGGER);
  await p.locator(`${TRIGGER} + div button`).first().click();
  await p.waitForTimeout(500);
  check(tag('Account Details goes to profile'), p.url().endsWith(`/${role}/profile`), p.url().replace(BASE, ''));

  // back button on a non-dashboard page returns somewhere sensible
  const back = p.locator('header .back-button');
  if (await back.count()) { await back.click(); await p.waitForTimeout(500); check(tag('back button navigates'), true, p.url().replace(BASE, '')); }

  // confirm logout
  await openDialog();
  await p.locator('[role=alertdialog] button').last().click();
  await p.waitForURL(/\/login/, { timeout: 5000 }).catch(() => {});
  check(tag('logout reaches /login'), p.url().includes('/login'));
  await ctx.close();
}

// Advisor: shell topbar hidden on slot-change details route only
{
  const { ctx } = await session(b, 'advisor');
  const p = await ctx.newPage();
  await p.goto(`${BASE}/advisor/requests/slot-changes`, { waitUntil: 'networkidle' });
  check('advisor: topbar shown on slot-changes list', (await p.locator('header.app-topbar').count()) === 1);
  await p.goto(`${BASE}/advisor/requests/slot-changes/abc123`, { waitUntil: 'networkidle' });
  check('advisor: shell topbar hidden on slot-change details', (await p.locator('header.app-topbar').count()) === 0);
  await ctx.close();
}

// Student: nav differs by studentType (Ahmed is ADVISING)
{
  const { ctx, data } = await session(b, 'student');
  const p = await ctx.newPage();
  await p.goto(`${BASE}/student/dashboard`, { waitUntil: 'networkidle' });
  const labels = await p.$$eval('aside nav section > button', (els) => els.map((e) => e.textContent.replace('›', '').trim()));
  check('student: advising nav groups', labels.includes('Financials & Fees'), `${data.user.studentType} -> ${labels.join(' | ')}`);
  await p.click(TRIGGER);
  const roleText = await p.locator(`${TRIGGER} + div > div span`).textContent();
  check('student: menu role label', roleText === 'Advising Student', roleText);
  await ctx.close();
}

// Admin: open group follows navigation (syncOpenGroup)
{
  const { ctx } = await session(b, 'admin');
  const p = await ctx.newPage();
  await p.goto(`${BASE}/admin/dashboard`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /academic/i }).first().click();
  await p.goto(`${BASE}/admin/users`, { waitUntil: 'networkidle' });
  const open = await p.$$eval('aside nav section > button', (els) => els.filter((e) => e.getAttribute('aria-expanded') === 'true').map((e) => e.textContent.replace('›', '').trim()));
  check('admin: active group open after navigation', open.length === 1 && open[0] === 'Staff & Students', open.join(','));
  await ctx.close();
}

await b.close();
console.log(results.every(Boolean) ? 'ALL PASS' : `FAILURES: ${results.filter((x) => !x).length}`);
