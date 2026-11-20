import { chromium } from 'playwright-core';
export const BASE = 'http://localhost:5173';
export const USERS = {
  admin: ['albus.dumbledore@guc.edu.eg', 'admin123'],
  coordinator: ['minerva.mcgonagall@guc.edu.eg', 'cordin123'],
  advisor: ['mina.abdelmassih@guc.edu.eg', 'Advisor@123'],
  student: ['ahmed.ali@student.guc.edu.eg', 'Password123!'],
};
export async function launch() {
  return chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
}
export async function session(browser, role) {
  const [email, password] = USERS[role];
  const r = await fetch('http://localhost:5000/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const { data } = await r.json();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(([t, u]) => { if (!sessionStorage.getItem('token')) { sessionStorage.setItem('token', t); sessionStorage.setItem('authUser', JSON.stringify(u)); } }, [data.token, data.user]);
  return { ctx, data };
}
