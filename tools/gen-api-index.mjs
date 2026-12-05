// Builds docs/api/endpoint_index.md: every Express route with its method, full path, allowed roles and handler.
// The routes are read from server/server.js (mounts) and server/routes/*.js, so the index cannot drift from the code.
// usage: node gen-api-index.mjs [--write]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = `${REPO}/university-advising-system/server`;
const OUT = `${REPO}/docs/api/endpoint_index.md`;
const WRITE = process.argv.includes('--write');

const DETAIL = {
  '/api/auth': 'authentication.md',
  '/api/profile': 'authentication.md',
  '/api/users': 'authentication.md',
  '/api/students': 'students.md',
  '/api/advisors': 'advisors.md',
  '/api/terms': 'terms.md',
  '/api/courses': 'courses.md',
  '/api/offerings': 'offerings.md',
  '/api/schedules': 'scheduling.md',
  '/api/slot-changes': 'requests.md',
  '/api/mandatory-courses': 'requests.md',
  '/api/extra-hours': 'payments.md',
  '/api/wallet': 'payments.md',
  '/api/payments': 'payments.md',
  '/api/deferred-charges': 'payments.md',
  '/api/graduation': 'graduation.md',
  '/api/exit-exams': 'graduation.md',
  '/api/notifications': 'activities.md',
  '/api/calendar': 'calendar.md',
  '/api/activity': 'activities.md',
  '/api/preferences': 'scheduling.md',
  '/api/probation': 'probation.md',
  '/api/templates': 'templates.md',
  '/api/summer': 'summer.md',
};

const server = fs.readFileSync(`${SERVER}/server.js`, 'utf8');
const files = Object.fromEntries([...server.matchAll(/const (\w+) = require\('\.\/routes\/(\w+)'\)/g)].map((m) => [m[1], m[2]]));
const mounts = [...server.matchAll(/app\.use\('(\/api\/[^']+)', (\w+)\)/g)].map((m) => ({ base: m[1], file: files[m[2]] }));

let total = 0;
let out = `# API Endpoint Index

Every HTTP route of the backend, generated from \`server/server.js\` and \`server/routes/*.js\` by \`tools/gen-api-index.mjs\`. Do not edit by hand: run \`node tools/gen-api-index.mjs --write\`.

- **Roles**: the roles allowed by \`roleMiddleware\`. "any logged-in user" means \`authMiddleware\` only; "public" means no authentication.
- Every response uses \`{ success, message, data }\`; errors use \`{ success: false, message, errors }\`.
- Details (inputs, logic, returns, status codes) are in the linked document of each group.

`;
for (const { base, file } of mounts) {
  const src = fs.readFileSync(`${SERVER}/routes/${file}.js`, 'utf8');
  const rows = [];
  // Route files name the two middlewares differently, may apply authentication to the whole router and may keep a
  // role check (alone or in a middleware list) in a constant, so all of that is read from the file itself.
  const nameOf = (middleware) => src.match(new RegExp(`const (\\w+) = require\\('\\.\\./middleware/${middleware}'\\)`))?.[1];
  const authName = nameOf('authMiddleware') || 'auth';
  const roleName = nameOf('roleMiddleware') || 'role';
  const constants = [...src.matchAll(new RegExp(`const (\\w+) = (\\[[^\\n]*?)?\\b${roleName}\\(\\[([^\\]]*)\\]\\)`, 'g'))]
    .map((m) => ({ name: m[1], roles: m[3], hasAuth: Boolean(m[2]?.includes(authName)) }));
  const routerAuth = new RegExp(`router\\.use\\(\\s*${authName}\\b`).test(src);
  for (const m of src.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']*)'([\s\S]*?)\);(?=[^\n]*(?:\n|$))/g)) {
    const args = m[3];
    const inline = args.match(new RegExp(`\\b${roleName}\\(\\[([^\\]]*)\\]`))?.[1];
    const named = constants.find((c) => new RegExp(`,\\s*(?:\\.\\.\\.)?${c.name}\\b`).test(args));
    const roles = inline ?? named?.roles;
    const hasAuth = routerAuth || named?.hasAuth || new RegExp(`\\b${authName}\\b`).test(args);
    const who = roles ? roles.replace(/['\s]/g, '').split(',').join(', ') : hasAuth ? 'any logged-in user' : 'public';
    const handlers = [...args.matchAll(/(?:controller|\w+Controller)\.(\w+)/g)].map((h) => h[1]);
    const handler = handlers.length ? handlers[handlers.length - 1] : 'inline handler';
    rows.push(`| ${m[1].toUpperCase()} | \`${base}${m[2] === '/' ? '' : m[2]}\` | ${who} | \`${handler}\` |`);
  }
  total += rows.length;
  out += `## \`${base}\` (${file}.js)\n\nDetails: [${DETAIL[base] || '-'}](${DETAIL[base] || '#'})\n\n| Method | Path | Roles | Handler |\n| :--- | :--- | :--- | :--- |\n${rows.join('\n')}\n\n`;
}
out = out.replace('Every HTTP route of the backend', `Every one of the ${total} HTTP routes of the backend`);
if (WRITE) { fs.writeFileSync(OUT, out); console.log('written', OUT, total, 'routes'); } else console.log(out.slice(0, 1500));
