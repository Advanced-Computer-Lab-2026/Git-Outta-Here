jest.mock('../../server/models/ActivityLog', () => ({
  find: jest.fn(),
  findById: jest.fn(),
}));
jest.mock('../../server/models/Student', () => ({
  find: jest.fn(),
}));
jest.mock('../../server/models/ProcessedSchedule', () => ({
  find: jest.fn(),
}));
jest.mock('../../server/models/User', () => ({
  find: jest.fn(),
}));

const ActivityLog = require('../../server/models/ActivityLog');
const ProcessedSchedule = require('../../server/models/ProcessedSchedule');
const Student = require('../../server/models/Student');
const User = require('../../server/models/User');
const activityController = require('../../server/controllers/activityController');

function createResponse() {
  const response = {
    status: jest.fn(),
    json: jest.fn(),
  };
  response.status.mockReturnValue(response);
  response.json.mockReturnValue(response);
  return response;
}

function configureActivityLogFind(logs = []) {
  const query = {
    select: jest.fn().mockReturnThis(),
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockResolvedValue(logs),
  };
  ActivityLog.find.mockReturnValue(query);
  return query;
}

function configureActivityLogFindById(log) {
  const query = {
    populate: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(log),
  };
  ActivityLog.findById.mockReturnValue(query);
  return query;
}

function configureReferenceFind(model, records) {
  const query = {
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(records),
  };
  model.find.mockReturnValue(query);
  return query;
}

describe('schedule activity history query filters', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('TC-211: loads a single history record with its schedule snapshot', async () => {
    const activityId = '650000000000000000000001';
    const log = {
      _id: activityId,
      action: 'PROCESSED',
      scheduleSnapshot: { term: 'Winter 2026', slots: [{ courseCode: 'CSEN 101' }] },
    };
    const query = configureActivityLogFindById(log);
    const response = createResponse();

    await activityController.getById({ params: { activityId } }, response, jest.fn());

    expect(ActivityLog.findById).toHaveBeenCalledWith(activityId);
    expect(query.populate).toHaveBeenCalledTimes(2);
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ data: log }));
  });

  test('rejects invalid and missing history record IDs', async () => {
    const response = createResponse();
    const next = jest.fn();

    await activityController.getById({ params: { activityId: 'invalid' } }, response, next);
    expect(response.status).toHaveBeenCalledWith(400);
    expect(ActivityLog.findById).not.toHaveBeenCalled();

    response.status.mockClear();
    response.json.mockClear();
    configureActivityLogFindById(null);
    await activityController.getById({
      params: { activityId: '650000000000000000000001' },
    }, response, next);
    expect(response.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });

  test('uses a retained schedule when one matching version predates the history action', async () => {
    const activityId = '650000000000000000000001';
    const actionDate = new Date('2026-11-10T12:00:00.000Z');
    configureActivityLogFindById({
      _id: activityId,
      studentId: { _id: 'student-1' },
      scheduleVersion: 2,
      actionDate,
    });
    const query = { lean: jest.fn().mockResolvedValue([{
      term: 'Winter 2026',
      studyGroup: '1',
      slots: [{ courseCode: 'CSEN 101' }],
      updatedAt: new Date('2026-11-10T11:59:00.000Z'),
    }]) };
    ProcessedSchedule.find.mockReturnValue(query);
    const response = createResponse();

    await activityController.getById({ params: { activityId } }, response, jest.fn());

    expect(ProcessedSchedule.find).toHaveBeenCalledWith({
      student: 'student-1',
      version: 2,
    });
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        scheduleSnapshot: expect.objectContaining({
          term: 'Winter 2026',
          isFallback: true,
        }),
      }),
    }));
  });

  test('TC-212: applies action and inclusive-start/exclusive-end date boundaries', async () => {
    configureActivityLogFind([{ _id: 'history-1' }]);
    const response = createResponse();

    await activityController.getAll({
      query: {
        action: 'reopened',
        startDate: '2026-11-01T22:00:00.000Z',
        endDate: '2026-11-08T22:00:00.000Z',
      },
    }, response, jest.fn());

    expect(ActivityLog.find).toHaveBeenCalledWith({
      action: 'REOPENED',
      actionDate: {
        $gte: new Date('2026-11-01T22:00:00.000Z'),
        $lt: new Date('2026-11-08T22:00:00.000Z'),
      },
    });
    expect(response.status).toHaveBeenCalledWith(200);
  });

  test('TC-213, TC-341: searches student IDs and staff names or emails with literal partial matching', async () => {
    configureActivityLogFind([]);
    configureReferenceFind(Student, [{ _id: 'student-1' }]);
    configureReferenceFind(User, [{ _id: 'staff-1' }]);
    const response = createResponse();

    await activityController.getAll({ query: { search: 'mina.ab+' } }, response, jest.fn());

    const studentSearch = Student.find.mock.calls[0][0].studentId;
    const userSearch = User.find.mock.calls[0][0].$or;
    expect(studentSearch).toEqual(/mina\.ab\+/i);
    expect(userSearch[0].fullName).toEqual(/mina\.ab\+/i);
    expect(userSearch[1].email).toEqual(/mina\.ab\+/i);
    expect(ActivityLog.find).toHaveBeenCalledWith({
      $or: [
        { studentId: { $in: ['student-1'] } },
        { userId: { $in: ['staff-1'] } },
      ],
    });
    expect(response.status).toHaveBeenCalledWith(200);
  });

  test('rejects invalid actions and malformed or reversed date ranges', async () => {
    const response = createResponse();
    const next = jest.fn();

    await activityController.getAll({ query: { action: 'DELETED' } }, response, next);
    expect(response.status).toHaveBeenCalledWith(400);

    response.status.mockClear();
    response.json.mockClear();
    await activityController.getAll({
      query: {
        startDate: '2026-11-10T00:00:00.000Z',
        endDate: 'not-a-date',
      },
    }, response, next);
    expect(response.status).toHaveBeenCalledWith(400);

    response.status.mockClear();
    response.json.mockClear();
    await activityController.getAll({
      query: {
        startDate: '2026-11-12T00:00:00.000Z',
        endDate: '2026-11-10T00:00:00.000Z',
      },
    }, response, next);
    expect(response.status).toHaveBeenCalledWith(400);
    expect(ActivityLog.find).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
});
