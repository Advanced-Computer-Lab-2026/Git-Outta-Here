// Records the computed look of every visible button and form control on each page.
// usage: node controls.mjs <out.json>
import fs from 'fs';
import { launch, session, BASE } from './lib.mjs';

const OUT = process.argv[2];
const PROPS = ['display', 'height', 'min-height', 'padding', 'margin', 'border-top-width', 'border-top-style', 'border-top-color', 'border-radius', 'background-color', 'background-image', 'color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'text-decoration-line', 'box-shadow', 'cursor', 'opacity', 'width', 'gap', 'justify-content'];

const ROUTES = {
  admin: ['/admin/dashboard', '/admin/students', '/admin/users', '/admin/terms', '/admin/terms/new', '/admin/courses', '/admin/offerings', '/admin/activity', '/admin/extra-hours-financials', '/admin/profile', '/admin/notifications', '/admin/import', '/admin/courses/new', '/admin/offerings/new'],
  coordinator: ['/coordinator/dashboard', '/coordinator/students', '/coordinator/advisors', '/coordinator/pending-work', '/coordinator/schedule-templates', '/coordinator/schedule-builder', '/coordinator/requests/slot-changes', '/coordinator/requests/mandatory-removal', '/coordinator/graduation-plans', '/coordinator/extra-hours-financials', '/coordinator/requests/exit-exams', '/coordinator/requests/extra-hours', '/coordinator/profile', '/coordinator/notifications', '/coordinator/activity'],
  advisor: ['/advisor/dashboard', '/advisor/students', '/advisor/schedule-builder', '/advisor/requests/slot-changes', '/advisor/requests/extra-hours', '/advisor/requests/exit-exams', '/advisor/graduation-plans', '/advisor/profile', '/advisor/notifications'],
  student: ['/student/dashboard', '/student/profile', '/student/notifications', '/student/schedule', '/student/registered-courses', '/student/swaps', '/student/swaps/request', '/student/courses', '/student/requests', '/student/preferences', '/student/graduation', '/student/wallet', '/student/extra-hours', '/student/calendar', '/student/academic-records'],
};

const b = await launch();
const out = {};
for (const [role, urls] of Object.entries(ROUTES)) {
  const { ctx } = await session(b, role);
  const p = await ctx.newPage();
  for (const url of urls) {
    try {
      await p.goto(BASE + url, { waitUntil: 'networkidle' });
      await p.waitForTimeout(500);
      const items = await p.evaluate((props) => {
        const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
        const kind = (el) => (el.tagName === 'BUTTON' ? 'button' : el.tagName === 'A' ? 'link' : el.tagName === 'SELECT' ? 'select' : el.tagName === 'TEXTAREA' ? 'textarea' : `input:${el.type}`);
        const els = [...document.querySelectorAll('main button, main a[class], main select, main input, main textarea, [role=dialog] button')].filter((e) => vis(e) && e.type !== 'hidden' && e.type !== 'checkbox' && e.type !== 'radio');
        return els.map((el) => {
          const cs = getComputedStyle(el);
          const o = {};
          for (const prop of props) o[prop] = cs.getPropertyValue(prop);
          return { kind: kind(el), cls: el.className && typeof el.className === 'string' ? el.className : '', text: (el.innerText || el.placeholder || el.getAttribute('aria-label') || '').trim().slice(0, 28), inline: !!el.getAttribute('style'), style: o };
        });
      }, PROPS);
      out[`${role}${url}`] = items;
      console.log('ok', role + url, items.length);
    } catch (e) {
      console.log('FAIL', role + url, e.message.split('\n')[0]);
    }
  }
  await ctx.close();
}
await b.close();
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('pages', Object.keys(out).length);
