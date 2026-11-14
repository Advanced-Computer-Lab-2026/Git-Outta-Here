jest.mock('../models/AcademicTerm', () => ({ find: jest.fn() }));
jest.mock('../models/SlotChangeRequest', () => ({
  find: jest.fn(),
  findById: jest.fn(),
  updateMany: jest.fn(),
}));
jest.mock('../models/DraftSchedule', () => ({ find: jest.fn() }));
jest.mock('../models/ProcessedSchedule', () => ({ find: jest.fn() }));
jest.mock('../services/advisingService', () => ({ doSlotsOverlap: jest.fn() }));
jest.mock('../services/notificationService', () => ({ notifyStudent: jest.fn() }));
jest.mock('../services/notificationTemplates', () => ({}));

const AcademicTerm = require('../models/AcademicTerm');
const SlotChangeRequest = require('../models/SlotChangeRequest');
const DraftSchedule = require('../models/DraftSchedule');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const slotChangeRequestService = require('../services/slotChangeRequestService');
const { expirePastDeadlineRequests } = slotChangeRequestService;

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

  test('expires only requests associated with terms whose advising deadline passed', async () => {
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
      { $set: { status: 'Expired' } }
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

  test('blocks decisions after expiring the request', async () => {
    AcademicTerm.find.mockReturnValue(queryResult([
      { _id: 'term-winter-2025', name: 'Winter 2025' },
    ]));
    SlotChangeRequest.find.mockReturnValue(queryResult([
      { _id: 'request-1', student: 'student-1', term: 'Winter 2025' },
    ]));
    SlotChangeRequest.updateMany.mockResolvedValue({ modifiedCount: 1 });
    SlotChangeRequest.findById.mockResolvedValue({
      _id: 'request-1',
      status: 'Expired',
    });

    await expect(
      slotChangeRequestService.decideRequest('request-1', 'reject')
    ).rejects.toMatchObject({
      message: 'Request is already expired',
      statusCode: 400,
    });
  });
});
