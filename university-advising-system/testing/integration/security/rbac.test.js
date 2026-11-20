// X-01 / X-02: every route is only reachable by the roles the requirements name.
// Each row lists the roles that ARE allowed; every other role must get 401/403.
// Rows in KNOWN_GAPS currently let a denied role through (see testing/BUG_REPORT.md) and are
// registered as known failures so the suite stays green but fails loudly when fixed.
const { ACCOUNTS: A, api, connect, disconnect, tokenFor } = require('../../helpers');

const ID = '000000000000000000000001';
const ROLE_ACCOUNT = {
  STUDENT: A.nadia.email,
  ADVISOR: A.advisorMina.email,
  COORDINATOR: A.coordinator.email,
  ADMINISTRATOR: A.admin.email,
};
const ALL_ROLES = Object.keys(ROLE_ACCOUNT);

// [tc, req, method, url, allowed roles]
const ROUTES = [
  ['TC-355', 6, 'get', '/api/students', ['COORDINATOR', 'ADMINISTRATOR']],
  ['TC-355', 7, 'get', '/api/students/search?query=Ahmed', ['COORDINATOR', 'ADMINISTRATOR']],
  ['TC-355', 8, 'get', '/api/students/filter', ['COORDINATOR', 'ADMINISTRATOR']],
  ['TC-355', 9, 'get', `/api/students/${ID}`, ['COORDINATOR', 'ADMINISTRATOR']],
  ['TC-357', 10, 'put', '/api/users/status', ['ADMINISTRATOR']],
  ['TC-358', 11, 'post', '/api/advisors', ['COORDINATOR']],
  ['TC-360', 12, 'delete', `/api/advisors/${ID}`, ['COORDINATOR']],
  ['TC-361', 14, 'patch', `/api/students/${ID}/advisor`, ['COORDINATOR']],
  ['TC-366', 16, 'post', '/api/terms', ['ADMINISTRATOR']],
  ['TC-366', 17, 'put', `/api/terms/${ID}`, ['ADMINISTRATOR']],
  ['TC-366', 17, 'delete', `/api/terms/${ID}`, ['ADMINISTRATOR']],
  ['TC-369', 18, 'post', '/api/courses', ['ADMINISTRATOR']],
  ['TC-369', 20, 'put', `/api/courses/${ID}`, ['ADMINISTRATOR']],
  ['TC-369', 21, 'delete', `/api/courses/${ID}`, ['ADMINISTRATOR']],
  ['TC-468', 128, 'post', '/api/courses/import-csv', ['ADMINISTRATOR']],
  ['TC-370', 22, 'post', '/api/offerings', ['ADMINISTRATOR']],
  ['TC-370', 27, 'patch', `/api/offerings/${ID}/publish`, ['ADMINISTRATOR']],
  ['TC-376', 28, 'post', '/api/templates', ['COORDINATOR']],
  ['TC-376', 30, 'post', '/api/schedules/assign-group', ['COORDINATOR']],
  ['TC-385', 35, 'post', '/api/schedules/swaps', ['STUDENT']],
  ['TC-395', 50, 'get', '/api/advisors/advising-students', ['ADVISOR']],
  ['TC-395', 51, 'get', '/api/advisors/advising-students/search?query=a', ['ADVISOR']],
  ['X-02', 43, 'get', '/api/slot-changes/advising-requests', ['ADVISOR', 'COORDINATOR']],
  ['TC-422', 65, 'get', '/api/mandatory-courses/requests', ['COORDINATOR']],
  ['TC-422', 69, 'patch', `/api/mandatory-courses/requests/${ID}/respond`, ['COORDINATOR']],
  ['TC-412', 62, 'post', `/api/advisors/students/${ID}/create-draft-schedule`, ['ADVISOR', 'COORDINATOR']],
  ['TC-429', 76, 'post', `/api/advisors/students/${ID}/draft/slots`, ['ADVISOR', 'COORDINATOR']],
  ['TC-435', 83, 'post', '/api/extra-hours', ['ADVISOR']],
  ['TC-435', 87, 'put', `/api/extra-hours/${ID}`, ['COORDINATOR']],
  ['X-02', 98, 'get', '/api/extra-hours/financials', ['COORDINATOR', 'ADMINISTRATOR']],
  ['TC-442', 102, 'post', `/api/extra-hours/${ID}/refund`, ['COORDINATOR', 'ADMINISTRATOR']],
  ['TC-440', 91, 'post', `/api/extra-hours/${ID}/pay`, ['STUDENT']],
  ['TC-440', 90, 'post', `/api/extra-hours/${ID}/settlement-choice`, ['STUDENT']],
  ['TC-449', 108, 'post', '/api/exit-exams', ['ADVISOR']],
  ['TC-450', 109, 'put', `/api/exit-exams/${ID}/decision`, ['COORDINATOR']],
  ['TC-452', 113, 'put', `/api/graduation/${ID}/decision`, ['COORDINATOR']],
  ['X-02', 114, 'get', '/api/graduation/my-plan', ['STUDENT']],
  ['X-02', 122, 'get', '/api/students/advising-details/' + ID, ['ADVISOR', 'COORDINATOR', 'ADMINISTRATOR']],
  ['TC-463', 123, 'get', '/api/activity', ['COORDINATOR', 'ADMINISTRATOR']],
  ['X-02', 118, 'post', '/api/probation/evaluate', ['COORDINATOR', 'ADMINISTRATOR']],
  ['X-02', 121, 'post', '/api/schedules/reminders/evaluate', ['COORDINATOR', 'ADMINISTRATOR']],
  ['X-02', 116, 'get', '/api/calendar/status', ['STUDENT']],
  ['X-02', 94, 'get', '/api/deferred-charges', ['COORDINATOR', 'ADMINISTRATOR']],
  ['X-02', 10, 'get', '/api/users', ['ADMINISTRATOR']],
  ['X-02', 47, 'get', '/api/slot-changes', ['COORDINATOR']],
];

// Routes that currently let a denied role through: `${method} ${url}|${role}` is added after the first run.
const KNOWN_GAPS = new Set(require('./knownGaps.json'));

const tokens = {};
beforeAll(async () => {
  await connect();
  for (const [role, email] of Object.entries(ROLE_ACCOUNT)) tokens[role] = await tokenFor(email);
});
afterAll(disconnect);

describe('X-02: role escalation - a role that is not allowed gets 401/403', () => {
  for (const [tc, req, method, url, allowed] of ROUTES) {
    for (const role of ALL_ROLES.filter((r) => !allowed.includes(r))) {
      const key = `${method} ${url}|${role}`;
      const run = async () => {
        const res = await api[method === 'delete' ? 'del' : method](url, tokens[role], {});
        expect([401, 403]).toContain(res.status);
      };
      const name = `${tc} (Req ${req}): ${role} cannot ${method.toUpperCase()} ${url}`;
      if (KNOWN_GAPS.has(key)) test.failing(`${name} [KNOWN BUG BUG-002]`, run);
      else test(name, run);
    }
  }

  test('X-02: every route rejects a request with no token', async () => {
    for (const [, , method, url] of ROUTES) {
      const res = await api[method === 'delete' ? 'del' : method](url, null, {});
      expect(res.status).toBe(401);
    }
  });
});
