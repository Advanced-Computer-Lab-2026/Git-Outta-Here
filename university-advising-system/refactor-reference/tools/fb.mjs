import { launch, session, BASE } from './lib.mjs';
const b = await launch();
const out = process.argv[2];
{ const { ctx } = await session(b, 'admin'); const p = await ctx.newPage();
  for (const [n, u] of [['courses', '/admin/courses'], ['offerings', '/admin/offerings']]) {
    await p.goto(BASE + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}/${n}-top.png`, clip: { x: 0, y: 0, width: 1440, height: 420 } });
  }
  await ctx.close(); }
{ const { ctx } = await session(b, 'advisor'); const p = await ctx.newPage();
  await p.goto(BASE + '/advisor/requests/extra-hours', { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
  const btn = p.getByRole('button', { name: /new request|create|\+ request|submit a request/i }).first();
  if (await btn.count()) { await btn.click(); await p.waitForTimeout(800); }
  await p.screenshot({ path: `${out}/eh-request-top.png`, clip: { x: 0, y: 0, width: 1440, height: 520 } });
  await ctx.close(); }
await b.close(); console.log('done');
