import fs from 'fs';
import { launch, session, BASE } from './lib.mjs';
const OUT = process.argv[2];
const PROPS = ['display','position','top','right','left','bottom','z-index','flex','flex-direction','align-items','justify-content','gap','width','height','min-width','min-height','max-width','margin','padding','border','border-radius','background-color','background-image','color','font-family','font-size','font-weight','line-height','letter-spacing','text-transform','text-decoration-line','box-shadow','opacity','overflow','white-space','text-align','transform','cursor','outline','visibility'];
const SEL = {
  app: 'aside', brand: 'aside > a:first-child', brandImg: 'aside > a:first-child img', brandSpan: 'aside > a:first-child span',
  navigation: 'aside > nav', group: 'aside > nav > section', toggle: 'aside > nav > section > button', chevron: 'aside > nav > section > button > span:nth-child(2)',
  items: 'aside > nav > section > div', link: 'aside > nav a:not(.is-active)', linkActive: 'aside > nav a.is-active', marker: 'aside > nav a > span', markerActive: 'aside > nav a.is-active > span',
  identity: 'aside > a:last-child', avatar: 'aside > a:last-child > div:first-child', copy: 'aside > a:last-child > div:last-child', name: 'aside > a:last-child strong', role: 'aside > a:last-child span',
  workspace: 'aside + div', topbar: 'header', topbarPage: 'header > div:first-child', topbarActions: 'header > div:last-child', h1: 'header h1', back: 'header > div:first-child button', divider: 'header > div:first-child > span[aria-hidden]', main: 'main',
  trigger: 'header button[aria-label^="Open account"]',
};
const OPEN = { menuCard: 'header button[aria-label^="Open account"] + div', menuIdentity: 'header button[aria-label^="Open account"] + div > div:first-child', menuName: 'header button[aria-label^="Open account"] + div > div:first-child strong', menuRole: 'header button[aria-label^="Open account"] + div > div:first-child span', menuBtn: 'header button[aria-label^="Open account"] + div > button:first-of-type', menuLogout: 'header button[aria-label^="Open account"] + div > button:last-child' };
const LOGOUT = { backdrop: '[role=alertdialog]', card: '[role=alertdialog]', icon: '[role=alertdialog] > div[aria-hidden]', eyebrow: '[role=alertdialog] > p:first-of-type', h2: '[role=alertdialog] h2', text: '[role=alertdialog] > p:nth-of-type(2)', actions: '[role=alertdialog] > div:last-child', cancel: '[role=alertdialog] > div:last-child > button:first-child', submit: '[role=alertdialog] > div:last-child > button:last-child' };
const grab = (sel, props) => { const el = document.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const p of props) o[p] = cs.getPropertyValue(p); const r = el.getBoundingClientRect(); o.rect = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; return o; };
const grabAll = async (p, map) => { const out = {}; for (const [k, s] of Object.entries(map)) out[k] = await p.evaluate(([s, props]) => { const el = (s.startsWith('[role=alertdialog]') && !/^\[role=alertdialog\] /.test(s)) ? document.querySelector(s) : document.querySelector(s); if (!el) return null; const cs = getComputedStyle(el); const o = {}; for (const q of props) o[q] = cs.getPropertyValue(q); const r = el.getBoundingClientRect(); o.rect = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; return o; }, [s, PROPS]); return out; };
const b = await launch(); const result = {};
const PAGES = { admin: ['/admin/students', '/admin/dashboard'], coordinator: ['/coordinator/students', '/coordinator/dashboard'], advisor: ['/advisor/students', '/advisor/dashboard'], student: ['/student/profile', '/student/dashboard'] };
for (const role of Object.keys(PAGES)) {
  const { ctx } = await session(b, role); const p = await ctx.newPage(); result[role] = {};
  for (const [i, url] of PAGES[role].entries()) {
    await p.goto(BASE + url, { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
    const key = i === 0 ? 'page' : 'dashboard';
    result[role][key] = await grabAll(p, SEL);
    if (i === 0) {
      // hover states
      for (const [k, s] of [['linkHover', SEL.link], ['triggerHover', SEL.trigger], ['backHover', SEL.back], ['identityHover', SEL.identity]]) { await p.hover(s).catch(() => {}); await p.waitForTimeout(250); result[role][k] = await grabAll(p, { x: s, name: SEL.name }); }
      await p.mouse.move(700, 600);
      await p.click(SEL.trigger); await p.waitForTimeout(300); result[role].menu = await grabAll(p, OPEN);
      await p.hover(OPEN.menuBtn); await p.waitForTimeout(250); result[role].menuBtnHover = await grabAll(p, { b: OPEN.menuBtn });
      await p.hover(OPEN.menuLogout); await p.waitForTimeout(250); result[role].menuLogoutHover = await grabAll(p, { b: OPEN.menuLogout });
      await p.click(OPEN.menuLogout); await p.waitForTimeout(300); result[role].logout = await grabAll(p, LOGOUT);
      await p.hover(LOGOUT.cancel); await p.waitForTimeout(250); result[role].cancelHover = await grabAll(p, { b: LOGOUT.cancel });
      await p.hover(LOGOUT.submit); await p.waitForTimeout(250); result[role].submitHover = await grabAll(p, { b: LOGOUT.submit });
    }
  }
  await ctx.close();
}
await b.close();
fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
const n = JSON.stringify(result).match(/null/g)?.length || 0; console.log('written', OUT, 'null selectors:', n);
