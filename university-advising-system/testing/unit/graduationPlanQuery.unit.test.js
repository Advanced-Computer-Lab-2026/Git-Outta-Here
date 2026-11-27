/**
 * Requirements 110, 111, 112 (view, filter and search submitted graduation plans): unit tests.
 * No database and no server: the parsing rules and the Mongo filters that enforce who may see what.
 *
 *   cd server && npx jest tests/graduationPlanQuery.unit.test.js
 */
const mockStudentFind = jest.fn();
const mockUserFind = jest.fn();
const mockAdvisorFind = jest.fn();
const mockAdvisorFindOne = jest.fn();

jest.mock('../../server/models/Student', () => ({ find: (...a) => mockStudentFind(...a), findOne: jest.fn() }));
jest.mock('../../server/models/User', () => ({ find: (...a) => mockUserFind(...a) }));
jest.mock('../../server/models/Advisor', () => ({
  find: (...a) => mockAdvisorFind(...a),
  findOne: (...a) => mockAdvisorFindOne(...a)
}));
jest.mock('../../server/models/GraduationPlan', () => ({ aggregate: jest.fn(), populate: jest.fn() }));

const mongoose = require('mongoose');
const svc = require('../../server/services/graduationPlanQueryService');

const oid = () => new mongoose.Types.ObjectId();
const chain = (result) => ({ select: () => ({ lean: async () => result }), lean: async () => result });

beforeEach(() => {
  jest.clearAllMocks();
  mockStudentFind.mockReturnValue(chain([]));
  mockUserFind.mockReturnValue(chain([]));
  mockAdvisorFind.mockReturnValue(chain([]));
  mockAdvisorFindOne.mockReturnValue(chain(null));
});

// ===========================================================================
// Parsing helpers
// ===========================================================================
describe('escapeRegex', () => {
  test('makes search text literal so it cannot act as a pattern', () => {
    expect(svc.escapeRegex('64-10001')).toBe('64-10001');
    expect(svc.escapeRegex('a.b*c(d)')).toBe('a\\.b\\*c\\(d\\)');
    const rx = new RegExp(svc.escapeRegex('.*'), 'i');
    expect(rx.test('anything at all')).toBe(false);
    expect(rx.test('contains .* literally')).toBe(true);
  });
});

describe('parseStatuses (Req. 111)', () => {
  test('accepts one status, a comma list, an array, in any letter case', () => {
    expect(svc.parseStatuses('submitted').statuses).toEqual(['SUBMITTED']);
    expect(svc.parseStatuses('SUBMITTED, accepted').statuses).toEqual(['SUBMITTED', 'ACCEPTED']);
    expect(svc.parseStatuses(['REJECTED', 'rejected', 'ACCEPTED']).statuses).toEqual(['REJECTED', 'ACCEPTED']);
  });

  test('no status means no status filter', () => {
    ['', undefined, null].forEach((v) => expect(svc.parseStatuses(v)).toEqual({ statuses: [], invalid: [] }));
  });

  test('reports unknown statuses', () => {
    expect(svc.parseStatuses('SUBMITTED,DONE').invalid).toEqual(['DONE']);
  });
});

describe('parseDateRange (Req. 111)', () => {
  test('a plain date covers the whole UTC day, so the "to" date is inclusive', () => {
    const range = svc.parseDateRange('2026-10-01', '2026-10-05');
    expect(range.$gte.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(range.$lte.toISOString()).toBe('2026-10-05T23:59:59.999Z');
  });

  test('either end can be left open', () => {
    expect(svc.parseDateRange('2026-10-01', undefined)).toEqual({ $gte: new Date('2026-10-01T00:00:00.000Z') });
    expect(svc.parseDateRange('', '2026-10-05')).toEqual({ $lte: new Date('2026-10-05T23:59:59.999Z') });
    expect(svc.parseDateRange(undefined, undefined)).toBeNull();
  });

  test('a full timestamp is used exactly', () => {
    expect(svc.parseDateRange('2026-10-01T10:30:00Z', undefined).$gte.toISOString()).toBe('2026-10-01T10:30:00.000Z');
  });

  test('rejects invalid dates and a start after the end', () => {
    expect(() => svc.parseDateRange('not-a-date', undefined)).toThrow(svc.QueryError);
    expect(() => svc.parseDateRange(undefined, '2026-13-45')).toThrow(/Invalid "to" date/);
    expect(() => svc.parseDateRange('2026-11-05', '2026-11-01')).toThrow(/must not be after/);
    try { svc.parseDateRange('x'); } catch (e) { expect(e.statusCode).toBe(400); }
  });

  test('a plan with no submission date is matched on its last update instead', () => {
    const range = { $gte: new Date('2026-10-01') };
    expect(svc.dateClause(range)).toEqual({ $or: [{ submittedAt: range }, { submittedAt: null, updatedAt: range }] });
  });
});

// ===========================================================================
// Search (Req. 112)
// ===========================================================================
describe('searchClause (Req. 112)', () => {
  test('blank search adds no condition', async () => {
    expect(await svc.searchClause('')).toBeNull();
    expect(await svc.searchClause('   ')).toBeNull();
    expect(await svc.searchClause(undefined)).toBeNull();
    expect(mockStudentFind).not.toHaveBeenCalled();
  });

  test('matches a student by student ID and an Advisor by name or GUC email, case-insensitively', async () => {
    const studentId = oid();
    const advisorUser = oid();
    const advisorId = oid();
    mockStudentFind.mockReturnValue(chain([{ _id: studentId }]));
    mockUserFind.mockReturnValue(chain([{ _id: advisorUser }]));
    mockAdvisorFind.mockReturnValue(chain([{ _id: advisorId }]));

    const clause = await svc.searchClause('  Mina   Abdel  ');

    // the text is trimmed and its inner spaces collapsed, then used literally
    const studentQuery = mockStudentFind.mock.calls[0][0];
    expect(studentQuery.studentId).toBeInstanceOf(RegExp);
    expect(studentQuery.studentId.flags).toContain('i');
    expect(studentQuery.studentId.source).toBe('Mina Abdel');

    const userQuery = mockUserFind.mock.calls[0][0];
    expect(userQuery.role).toBe('ADVISOR'); // only Advisor accounts, never a student or coordinator with a similar name
    expect(userQuery.$or.map((c) => Object.keys(c)[0])).toEqual(['fullName', 'email']);

    expect(clause).toEqual({ $or: [{ student: { $in: [studentId] } }, { advisor: { $in: [advisorId] } }] });
  });

  test('search text containing regex characters is escaped', async () => {
    await svc.searchClause('a.b(c');
    expect(mockStudentFind.mock.calls[0][0].studentId.source).toBe('a\\.b\\(c');
  });

  test('no match at all gives conditions that match nothing', async () => {
    const clause = await svc.searchClause('zzzz');
    expect(clause).toEqual({ $or: [{ student: { $in: [] } }, { advisor: { $in: [] } }] });
    expect(mockAdvisorFind).not.toHaveBeenCalled(); // no advisor user matched, so no second lookup
  });
});

// ===========================================================================
// Visibility and filters (Req. 110 / 111)
// ===========================================================================
describe('buildListFilter: who sees what (Req. 110)', () => {
  const statusesOf = (filter) => filter.$and.find((c) => c.status).status.$in;

  test('a Coordinator never gets drafts, even when no status is given', async () => {
    const { filter, baseFilter, empty } = await svc.buildListFilter({ role: 'COORDINATOR', id: oid() }, {}, 'submitted');
    expect(empty).toBe(false);
    expect(statusesOf(filter)).toEqual(['SUBMITTED', 'ACCEPTED', 'REJECTED']);
    expect(statusesOf(filter)).not.toContain('DRAFT');
    expect(baseFilter.$and[0]).toEqual({ status: { $in: ['SUBMITTED', 'ACCEPTED', 'REJECTED'] } });
  });

  test('a Coordinator asking for drafts gets an empty result, not the drafts', async () => {
    const { filter, empty } = await svc.buildListFilter({ role: 'COORDINATOR', id: oid() }, { status: 'DRAFT' }, 'mine');
    expect(empty).toBe(true);
    expect(statusesOf(filter)).toEqual([]);
  });

  test('a Coordinator asking for drafts plus another status still never gets drafts', async () => {
    const { filter, empty } = await svc.buildListFilter({ role: 'COORDINATOR', id: oid() }, { status: 'DRAFT,ACCEPTED' }, 'mine');
    expect(empty).toBe(false);
    expect(statusesOf(filter)).toEqual(['ACCEPTED']);
  });

  test('an Advisor is limited to the plans of their assigned students, and to their own drafts', async () => {
    const advisorId = oid();
    const userId = oid();
    const assigned = oid();
    mockAdvisorFindOne.mockReturnValue(chain({ _id: advisorId }));
    mockStudentFind.mockReturnValue(chain([{ _id: assigned }]));
    const { filter } = await svc.buildListFilter({ role: 'ADVISOR', id: String(userId) }, {}, 'mine');
    expect(mockStudentFind).toHaveBeenCalledWith({ advisor: advisorId });
    const students = filter.$and.find((c) => c.student);
    expect(students.student.$in.map(String)).toEqual([String(assigned)]);
    const drafts = filter.$and.find((c) => c.$or);
    expect(drafts.$or[0]).toEqual({ status: { $ne: 'DRAFT' } });
    expect(drafts.$or[1].advisor.$in.map(String)).toEqual([String(advisorId), String(userId)]);
  });

  test('an Advisor account with no advisor profile is refused', async () => {
    mockAdvisorFindOne.mockReturnValue(chain(null));
    await expect(svc.buildListFilter({ role: 'ADVISOR', id: String(oid()) }, {}, 'submitted')).rejects.toMatchObject({ statusCode: 403 });
  });

  test('an Advisor sees their own private drafts in the "mine" scope but not in the "submitted" scope', async () => {
    mockAdvisorFindOne.mockReturnValue(chain({ _id: oid() }));
    const mine = await svc.buildListFilter({ role: 'ADVISOR', id: String(oid()) }, {}, 'mine');
    expect(statusesOf(mine.filter)).toContain('DRAFT');

    const submitted = await svc.buildListFilter({ role: 'ADVISOR', id: String(oid()) }, {}, 'submitted');
    expect(statusesOf(submitted.filter)).not.toContain('DRAFT');
  });

  test('an Advisor cannot widen the list by passing another advisor\'s id: the assigned-students condition always applies', async () => {
    const mine = oid();
    const assigned = oid();
    mockAdvisorFindOne.mockReturnValue(chain({ _id: mine }));
    mockStudentFind.mockReturnValue(chain([{ _id: assigned }]));
    const other = oid();
    const { filter } = await svc.buildListFilter({ role: 'ADVISOR', id: String(oid()) }, { advisorId: String(other) }, 'submitted');
    // assigned students AND the requested advisor: only plans of this advisor's students can match
    expect(filter.$and.find((c) => c.student).student.$in.map(String)).toEqual([String(assigned)]);
    expect(String(filter.$and.find((c) => c.advisor).advisor)).toBe(String(other));
  });

  test.each([['STUDENT'], ['ADMINISTRATOR'], [undefined]])('role %s is refused', async (role) => {
    await expect(svc.buildListFilter({ role, id: oid() }, {}, 'submitted')).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('buildListFilter: filters (Req. 111)', () => {
  const coordinator = () => ({ role: 'COORDINATOR', id: oid() });
  const statusesOf = (filter) => filter.$and.find((c) => c.status).status.$in;

  test('filters by one or several statuses', async () => {
    expect(statusesOf((await svc.buildListFilter(coordinator(), { status: 'accepted' })).filter)).toEqual(['ACCEPTED']);
    expect(statusesOf((await svc.buildListFilter(coordinator(), { status: 'SUBMITTED,REJECTED' })).filter)).toEqual(['SUBMITTED', 'REJECTED']);
  });

  test('the status counts ignore the status filter, so every tab keeps its number', async () => {
    const { filter, baseFilter } = await svc.buildListFilter(coordinator(), { status: 'ACCEPTED' });
    expect(statusesOf(filter)).toEqual(['ACCEPTED']);
    expect(statusesOf(baseFilter)).toEqual(['SUBMITTED', 'ACCEPTED', 'REJECTED']);
  });

  test('filters by Advisor id', async () => {
    const id = oid();
    const { filter } = await svc.buildListFilter(coordinator(), { advisorId: String(id) });
    expect(filter.$and.some((c) => c.advisor && String(c.advisor) === String(id))).toBe(true);
  });

  test('filters by submission date range', async () => {
    const { filter } = await svc.buildListFilter(coordinator(), { from: '2026-10-01', to: '2026-10-31' });
    const clause = filter.$and.find((c) => c.$or && c.$or[0].submittedAt);
    expect(clause.$or[0].submittedAt.$gte.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(clause.$or[0].submittedAt.$lte.toISOString()).toBe('2026-10-31T23:59:59.999Z');
  });

  test('filters and search are all combined with AND', async () => {
    mockStudentFind.mockReturnValue(chain([{ _id: oid() }]));
    const { filter } = await svc.buildListFilter(coordinator(), {
      status: 'SUBMITTED', advisorId: String(oid()), from: '2026-10-01', q: '64-10'
    });
    expect(filter.$and).toHaveLength(4); // status, advisor, date, search
  });

  test('rejects bad input with a 400', async () => {
    await expect(svc.buildListFilter(coordinator(), { status: 'DONE' })).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/Unknown status "DONE"/) });
    await expect(svc.buildListFilter(coordinator(), { advisorId: 'abc' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(svc.buildListFilter(coordinator(), { from: 'yesterday' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(svc.buildListFilter(coordinator(), { from: '2026-12-01', to: '2026-01-01' })).rejects.toMatchObject({ statusCode: 400 });
  });
});

// ===========================================================================
// Opening one plan
// ===========================================================================
describe('denyPlanAccess', () => {
  const advisorId = oid();
  const plan = (over = {}) => ({ _id: oid(), student: oid(), advisor: advisorId, status: 'SUBMITTED', ...over });

  test('a Coordinator can open a submitted plan but a private draft looks like it does not exist', async () => {
    expect(await svc.denyPlanAccess({ role: 'COORDINATOR' }, plan())).toBeNull();
    expect(await svc.denyPlanAccess({ role: 'COORDINATOR' }, plan({ status: 'ACCEPTED' }))).toBeNull();
    expect(await svc.denyPlanAccess({ role: 'COORDINATOR' }, plan({ status: 'DRAFT' }))).toMatchObject({ statusCode: 404 });
  });

  test('an Advisor can open the plans of their assigned students, their own drafts included', async () => {
    const student = oid();
    mockAdvisorFindOne.mockReturnValue(chain({ _id: advisorId }));
    mockStudentFind.mockReturnValue(chain([{ _id: student }]));
    const advisor = { role: 'ADVISOR', id: String(oid()) };
    expect(await svc.denyPlanAccess(advisor, plan({ student, status: 'DRAFT' }))).toBeNull();
    expect(await svc.denyPlanAccess(advisor, plan({ student, status: 'REJECTED' }))).toBeNull();
  });

  test('after a reassignment the new Advisor opens the student\'s submitted plan, but not the old advisor\'s draft', async () => {
    const student = oid();
    mockAdvisorFindOne.mockReturnValue(chain({ _id: oid() })); // a different advisor, now assigned to the student
    mockStudentFind.mockReturnValue(chain([{ _id: student }]));
    const advisor = { role: 'ADVISOR', id: String(oid()) };
    expect(await svc.denyPlanAccess(advisor, plan({ student }))).toBeNull();
    expect(await svc.denyPlanAccess(advisor, plan({ student, status: 'DRAFT' }))).toMatchObject({ statusCode: 404 });
  });

  test('an Advisor cannot open a plan of a student not assigned to them (403), even one they wrote; another advisor\'s draft looks missing (404)', async () => {
    mockAdvisorFindOne.mockReturnValue(chain({ _id: advisorId }));
    mockStudentFind.mockReturnValue(chain([]));
    const advisor = { role: 'ADVISOR', id: String(oid()) };
    expect(await svc.denyPlanAccess(advisor, plan())).toMatchObject({ statusCode: 403 });
    expect(await svc.denyPlanAccess(advisor, plan({ status: 'DRAFT' }))).toMatchObject({ statusCode: 403 });
    expect(await svc.denyPlanAccess(advisor, plan({ status: 'DRAFT', advisor: oid() }))).toMatchObject({ statusCode: 404 });
  });

  test('other roles are refused', async () => {
    expect(await svc.denyPlanAccess({ role: 'ADMINISTRATOR' }, plan())).toMatchObject({ statusCode: 403 });
  });
});
