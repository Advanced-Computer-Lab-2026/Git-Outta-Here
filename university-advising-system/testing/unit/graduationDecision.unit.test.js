/**
 * Requirements 113, 114, 115: unit tests for the decision, my-plan and my-exit-exams handlers.
 * No database: the models and the notification service are mocked.
 *
 *   cd server && npx jest tests/graduationDecision.unit.test.js
 */
const mongoose = require('mongoose');

jest.mock('../../server/models/GraduationPlan');
jest.mock('../../server/models/Student');
jest.mock('../../server/models/Advisor');
jest.mock('../../server/models/Course');
jest.mock('../../server/models/ExitExamRequest');
jest.mock('../../server/models/AcademicRecord');
jest.mock('../../server/services/notificationService', () => ({ notifyStudent: jest.fn().mockResolvedValue(null), notifyCoordinators: jest.fn() }));

const GraduationPlan = require('../../server/models/GraduationPlan');
const Student = require('../../server/models/Student');
const ExitExamRequest = require('../../server/models/ExitExamRequest');
const notificationService = require('../../server/services/notificationService');
const graduationController = require('../../server/controllers/graduationController');
const exitExamController = require('../../server/controllers/exitExamController');
const GraduationPlanSchema = jest.requireActual('../../server/models/GraduationPlan').schema;

const VALID_ID = String(new mongoose.Types.ObjectId());

const makeRes = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};
const next = jest.fn();

function makePlan(status = 'SUBMITTED') {
  return {
    _id: VALID_ID,
    student: new mongoose.Types.ObjectId(),
    status,
    submittedAt: new Date('2026-10-05T10:00:00Z'),
    decisionHistory: { push: jest.fn() },
    save: jest.fn().mockResolvedValue(true)
  };
}

// findById(...).populate(...).populate(...) resolves to the saved plan
// A rejection also reads the plan once more (populate(...).lean()) to freeze a snapshot of it, so the chain has lean().
function mockFindByIdChain(plan) {
  const chain = { populate: jest.fn(), lean: jest.fn().mockResolvedValue({ plannedTerms: [] }) };
  chain.populate.mockReturnValue(chain);
  chain.then = (resolve) => resolve(plan);
  return chain;
}

function stubLoad(plan, { reloaded = plan } = {}) {
  GraduationPlan.findById.mockReset();
  GraduationPlan.findById.mockResolvedValueOnce(plan).mockReturnValue(mockFindByIdChain(reloaded));
}

const decide = (body, id = VALID_ID) => {
  const res = makeRes();
  return graduationController.decidePlan({ params: { id }, body, user: { id: 'c1', role: 'COORDINATOR' } }, res, next).then(() => res);
};
const sent = (res) => res.json.mock.calls[0][0];

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Req 113 - decidePlan input validation', () => {
  test.each([
    [{ note: 'x' }, /decision/i],
    [{ decision: 'MAYBE', note: 'x' }, /decision/i],
    [{ decision: 'PENDING', note: 'x' }, /decision/i],
    [{ decision: 'ACCEPTED' }, /note/i],
    [{ decision: 'ACCEPTED', note: '' }, /note/i],
    [{ decision: 'REJECTED', note: '   ' }, /note/i],
    [{ decision: 'REJECTED', note: 'x'.repeat(1001) }, /1000/]
  ])('%j is a 400', async (body, message) => {
    const res = await decide(body);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(sent(res).message).toMatch(message);
    expect(GraduationPlan.findById).not.toHaveBeenCalled();
  });

  test('a malformed id is a 404 without touching the database', async () => {
    const res = await decide({ decision: 'ACCEPTED', note: 'x' }, 'nope');
    expect(res.status).toHaveBeenCalledWith(404);
    expect(GraduationPlan.findById).not.toHaveBeenCalled();
  });
});

describe('Req 113 - decidePlan state rules', () => {
  test('an unknown plan is a 404', async () => {
    GraduationPlan.findById.mockResolvedValueOnce(null);
    expect((await decide({ decision: 'ACCEPTED', note: 'x' })).status).toHaveBeenCalledWith(404);
  });

  test('a private draft is reported as missing and left alone', async () => {
    const plan = makePlan('DRAFT');
    GraduationPlan.findById.mockResolvedValueOnce(plan);
    const res = await decide({ decision: 'ACCEPTED', note: 'x' });
    expect(res.status).toHaveBeenCalledWith(404);
    expect(plan.save).not.toHaveBeenCalled();
  });

  test.each(['ACCEPTED', 'REJECTED'])('an already %s plan is a 409', async (status) => {
    const plan = makePlan(status);
    GraduationPlan.findById.mockResolvedValueOnce(plan);
    const res = await decide({ decision: 'ACCEPTED', note: 'x' });
    expect(res.status).toHaveBeenCalledWith(409);
    expect(plan.save).not.toHaveBeenCalled();
  });

  test('accepting sets ACCEPTED, stores the trimmed note, the time and the history', async () => {
    const plan = makePlan();
    stubLoad(plan);
    const res = await decide({ decision: 'accepted', note: '  Well planned.  ' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(plan.status).toBe('ACCEPTED');
    expect(plan.coordinatorResponse).toBe('Well planned.');
    expect(plan.decidedAt).toBeInstanceOf(Date);
    expect(plan.submittedAt).toBeInstanceOf(Date);
    expect(plan.decisionHistory.push).toHaveBeenCalledWith(expect.objectContaining({ decision: 'ACCEPTED', note: 'Well planned.' }));
    expect(plan.save).toHaveBeenCalledTimes(1);
    expect(sent(res).message).toMatch(/accepted/i);
  });

  test('rejecting returns the plan to DRAFT, clears the submission time and keeps the note', async () => {
    const plan = makePlan();
    stubLoad(plan);
    const res = await decide({ decision: 'REJECTED', note: 'Re-order the terms.' });
    expect(plan.status).toBe('DRAFT');
    expect(plan.submittedAt).toBeUndefined();
    expect(plan.coordinatorResponse).toBe('Re-order the terms.');
    expect(plan.decisionHistory.push).toHaveBeenCalledWith(expect.objectContaining({ decision: 'REJECTED' }));
    expect(sent(res).message).toMatch(/returned to the advisor/i);
  });

  test('the status / coordinatorResponse aliases work', async () => {
    const plan = makePlan();
    stubLoad(plan);
    await decide({ status: 'ACCEPTED', coordinatorResponse: 'Fine.' });
    expect(plan.status).toBe('ACCEPTED');
    expect(plan.coordinatorResponse).toBe('Fine.');
  });

  test('the student is notified, and a failing notification does not undo the decision', async () => {
    const plan = makePlan();
    stubLoad(plan);
    notificationService.notifyStudent.mockRejectedValueOnce(new Error('socket down'));
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await decide({ decision: 'ACCEPTED', note: 'Fine.' });
    spy.mockRestore();
    expect(notificationService.notifyStudent).toHaveBeenCalledWith(plan.student, expect.objectContaining({ type: 'GRADUATION_PLAN' }));
    expect(plan.status).toBe('ACCEPTED');
    expect(res.status).not.toHaveBeenCalledWith(500);
  });
});

describe('Req 113 - model', () => {
  test('a plan keeps its decision history and only accepts ACCEPTED / REJECTED entries', () => {
    expect(GraduationPlanSchema.path('decisionHistory')).toBeDefined();
    expect(GraduationPlanSchema.path('decidedAt')).toBeDefined();
    const entry = GraduationPlanSchema.path('decisionHistory').schema.path('decision');
    expect(entry.enumValues).toEqual(['ACCEPTED', 'REJECTED']);
  });
});

describe('Req 114 - getMyPlan', () => {
  const run = (user) => {
    const res = makeRes();
    return graduationController.getMyPlan({ user }, res, next).then(() => res);
  };
  const chainResolving = (value) => {
    const chain = { sort: jest.fn(), select: jest.fn(), populate: jest.fn() };
    Object.keys(chain).forEach((k) => chain[k].mockReturnValue(chain));
    chain.then = (resolve) => resolve(value);
    return chain;
  };

  test('a user without a student profile is refused', async () => {
    Student.findOne.mockReturnValue({ select: () => ({ lean: () => Promise.resolve(null) }) });
    expect((await run({ id: 'u1' })).status).toHaveBeenCalledWith(403);
  });

  test('only an ACCEPTED plan of that student is looked up', async () => {
    const studentId = new mongoose.Types.ObjectId();
    Student.findOne.mockReturnValue({ select: () => ({ lean: () => Promise.resolve({ _id: studentId }) }) });
    GraduationPlan.findOne.mockReturnValue(chainResolving({ _id: VALID_ID, status: 'ACCEPTED' }));
    const res = await run({ id: 'u1' });
    expect(GraduationPlan.findOne).toHaveBeenCalledWith({ student: studentId, status: 'ACCEPTED' });
    expect(sent(res).data.status).toBe('ACCEPTED');
  });

  test('no accepted plan gives a successful null, never a 404', async () => {
    Student.findOne.mockReturnValue({ select: () => ({ lean: () => Promise.resolve({ _id: new mongoose.Types.ObjectId() }) }) });
    GraduationPlan.findOne.mockReturnValue(chainResolving(null));
    const res = await run({ id: 'u1' });
    expect(res.status).not.toHaveBeenCalledWith(404);
    expect(sent(res)).toMatchObject({ success: true, data: null });
  });
});

describe('Req 115 - getMyExitExamRequests', () => {
  const run = (user) => {
    const res = makeRes();
    return exitExamController.getMyExitExamRequests({ user }, res, next).then(() => res);
  };

  test('a user without a student profile is refused', async () => {
    Student.findOne.mockReturnValue({ select: () => ({ lean: () => Promise.resolve(null) }) });
    expect((await run({ id: 'u1' })).status).toHaveBeenCalledWith(403);
  });

  test('only that student\'s requests are fetched, newest first', async () => {
    const studentId = new mongoose.Types.ObjectId();
    Student.findOne.mockReturnValue({ select: () => ({ lean: () => Promise.resolve({ _id: studentId }) }) });
    const rows = [{ status: 'REJECTED' }, { status: 'PENDING' }];
    const chain = { populate: jest.fn(), sort: jest.fn() };
    chain.populate.mockReturnValue(chain);
    chain.sort.mockResolvedValue(rows);
    ExitExamRequest.find.mockReturnValue(chain);

    const res = await run({ id: 'u1' });
    expect(ExitExamRequest.find).toHaveBeenCalledWith({ student: studentId });
    expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(sent(res).data).toBe(rows);
  });
});
