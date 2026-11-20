import { launch, session, BASE } from './lib.mjs';
const b = await launch(); const { ctx } = await session(b, 'advisor'); const p = await ctx.newPage();
await p.goto(BASE + '/advisor/requests/extra-hours', { waitUntil: 'networkidle' }); await p.waitForTimeout(600); await p.getByRole('button', { name: 'Request Extra Hours' }).first().click(); await p.waitForTimeout(900);
await p.screenshot({ path: process.argv[2], clip: { x: 0, y: 0, width: 1440, height: 560 } });
console.log(await p.locator('.filter-bar').count(), 'filter-bar(s)');
await b.close();
