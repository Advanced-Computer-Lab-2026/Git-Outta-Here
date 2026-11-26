jest.mock('../../server/models/AcademicTerm', () => ({ find: jest.fn() }));
jest.mock('../../server/models/SlotChangeRequest', () => ({
  find: jest.fn(),
  findById: jest.fn(),
  updateMany: jest.fn(),
}));
jest.mock('../../server/models/DraftSchedule', () => ({ find: jest.fn() }));
jest.mock('../../server/models/ProcessedSchedule', () => ({ find: jest.fn() }));
jest.mock('../../server/services/advisingService', () => ({ doSlotsOverlap: jest.fn(), refreshWorkflowStatus: jest.fn() }));
jest.mock('../../server/services/notificationService', () => ({ notifyStudent: jest.fn() }));
jest.mock('../../server/services/notificationTemplates', () => ({}));

const AcademicTerm = require('../../server/models/AcademicTerm');
const SlotChangeRequest = require('../../server/models/SlotChangeRequest');
const DraftSchedule = require('../../server/models/DraftSchedule');
const ProcessedSchedule = require('../../server/models/ProcessedSchedule');
const slotChangeService = require('../../server/services/slotChangeService');
const { expirePastDeadlineRequests } = slotChangeService;

function queryResult(value) {
  const query = {
    select: jest.fn(),
    sort: jest.fn(),
    lean: jest.fn().mockResolvedValue(value),
  };
  query.select.mockReturnValue(query);
  query.sort.mockReturnValue(query);
  return query;
}

describe('expirePastDeadlineRequests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('TC-219: expires only requests associated with terms whose advising deadline passed', async () => {
    const now = new Date('2026-11-14T14:00:00.000Z');
    AcademicTerm.find.mockReturnValue(queryResult([
      { _id: 'term-winter-2025', name: 'Winter 2025' },
    ]));
    SlotChangeRequest.find.mockReturnValue(queryResult([
      { _id: 'request-saved-term', student: 'student-1', term: 'Winter 2025' },
      { _id: 'request-legacy-term', student: 'student-2' },
      { _id: 'request-current-term', student: 'student-3', term: 'Spring 2026' },
    ]));
    DraftSchedule.find.mockReturnValue(queryResult([
      { student: 'student-2', term: 'Winter 2025' },
    ]));
    ProcessedSchedule.find.mockReturnValue(queryResult([]));
    SlotChangeRequest.updateMany.mockResolvedValue({ modifiedCount: 2 });

    await expect(expirePastDeadlineRequests(now)).resolves.toBe(2);

    expect(AcademicTerm.find).toHaveBeenCalledWith({
      advisingDeadline: { $lte: now },
    });
    expect(SlotChangeRequest.updateMany).toHaveBeenCalledWith(
      {
        _id: { $in: ['request-saved-term', 'request-legacy-term'] },
        status: 'Pending',
      },
      { $set: { status: 'Rejected', advisorResponse: 'Expired: advising deadline passed' } }
    );
  });

  test('does not update requests when no advising deadlines have passed', async () => {
    AcademicTerm.find.mockReturnValue(queryResult([]));
    SlotChangeRequest.find.mockReturnValue(queryResult([
      { _id: 'request-1', student: 'student-1', term: 'Winter 2026' },
    ]));

    await expect(expirePastDeadlineRequests(new Date('2026-11-14T14:00:00.000Z'))).resolves.toBe(0);

    expect(SlotChangeRequest.updateMany).not.toHaveBeenCalled();
    expect(DraftSchedule.find).not.toHaveBeenCalled();
  });

  test('the list starts the check in the background at most once a minute', async () => {
    AcademicTerm.find.mockReturnValue(queryResult([]));
    SlotChangeRequest.find.mockReturnValue(queryResult([]));
    const start = Date.now();

    await expect(slotChangeService.expirePastDeadlineRequestsInBackground(start)).resolves.toBe(0);
    expect(slotChangeService.expirePastDeadlineRequestsInBackground(start + 59000)).toBeNull();
    await expect(slotChangeService.expirePastDeadlineRequestsInBackground(start + 61000)).resolves.toBe(0);

    expect(AcademicTerm.find).toHaveBeenCalledTimes(2);
  });

  test('blocks decisions after an expired request was auto-rejected', async () => {
    AcademicTerm.find.mockReturnValue(queryResult([
      { _id: 'term-winter-2025', name: 'Winter 2025' },
    ]));
    SlotChangeRequest.find.mockReturnValue(queryResult([
      { _id: 'request-1', student: 'student-1', term: 'Winter 2025' },
    ]));
    SlotChangeRequest.updateMany.mockResolvedValue({ modifiedCount: 1 });
    SlotChangeRequest.findById.mockResolvedValue({
      _id: 'request-1',
      status: 'Rejected',
    });

    await expect(
      slotChangeService.decideRequest('request-1', 'reject')
    ).rejects.toMatchObject({
      message: 'Request is already rejected',
      statusCode: 400,
    });
  });
});
