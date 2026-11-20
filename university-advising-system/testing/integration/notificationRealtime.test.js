const http = require('http');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const config = require('../../server/config/env');
const app = require('../../server/server');
const Student = require('../../server/models/Student');
const User = require('../../server/models/User');
const Notification = require('../../server/models/Notification');
const notificationService = require('../../server/services/notificationService');
const { initRealtime, closeRealtime } = require('../../server/socket');

let ioClient = null;
try {
  ({ io: ioClient } = require('socket.io-client'));
} catch {
  ioClient = null;
}

const TEST_TAG = 'req117-test';

let advisingStudent = null;
let normalStudent = null;
let advisingUser = null;
let normalUser = null;
let advisingToken = null;
let normalToken = null;

jest.setTimeout(30000);

beforeAll(async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(config.MONGO_URI);
  }

  advisingStudent = await Student.findOne({ studentType: 'ADVISING' }).populate('user', '_id email');
  normalStudent = await Student.findOne({ studentType: 'NORMAL' }).populate('user', '_id email');

  advisingUser = advisingStudent?.user;
  normalUser = normalStudent?.user;

  if (advisingUser) {
    advisingToken = jwt.sign({ id: advisingUser._id, role: 'STUDENT' }, config.JWT_SECRET);
  }
  if (normalUser) {
    normalToken = jwt.sign({ id: normalUser._id, role: 'STUDENT' }, config.JWT_SECRET);
  }

  await Notification.deleteMany({ 'metadata.tag': TEST_TAG });
});

afterAll(async () => {
  await Notification.deleteMany({ 'metadata.tag': TEST_TAG });
  closeRealtime();
  await mongoose.disconnect();
});

describe('Req. 117 — notification service', () => {
  test('TC-205: creates a notification for an advising student', async () => {
    if (!advisingStudent) return;

    const created = await notificationService.notifyStudent(advisingStudent, {
      type: 'SLOT_CHANGE',
      title: 'Slot-change request approved',
      message: 'Your request was approved.',
      metadata: { tag: TEST_TAG, event: 'APPROVED' },
    });

    expect(created).toBeTruthy();
    expect(String(created.userId)).toBe(String(advisingUser._id));
  });

  test('TC-329: refuses whole-group swap notifications for advising students', async () => {
    if (!advisingStudent) return;

    const before = await Notification.countDocuments({ userId: advisingUser._id });

    const created = await notificationService.notifyStudent(advisingStudent, {
      type: 'SWAP_REQUEST',
      title: 'Swap',
      message: 'Should be dropped.',
      metadata: { tag: TEST_TAG, event: 'OPEN' },
    });

    expect(created).toBeNull();
    expect(await Notification.countDocuments({ userId: advisingUser._id })).toBe(before);
  });

  test('TC-328: refuses advising-only notifications for normal students', async () => {
    if (!normalStudent) return;

    const created = await notificationService.notifyStudent(normalStudent, {
      type: 'SLOT_CHANGE',
      title: 'Slot change',
      message: 'Should be dropped.',
      metadata: { tag: TEST_TAG, event: 'APPROVED' },
    });

    expect(created).toBeNull();
  });

  test('filters by type and clamps the limit', async () => {
    if (!advisingStudent) return;

    await Notification.create({
      userId: advisingUser._id,
      type: 'SCHEDULE',
      title: 'Schedule processed',
      message: 'Done.',
      metadata: { tag: TEST_TAG, event: 'PROCESSED' },
    });

    const typed = await notificationService.listForUser(advisingUser._id, { type: 'SCHEDULE' });
    expect(typed.every((item) => item.type === 'SCHEDULE')).toBe(true);

    const clamped = await notificationService.listForUser(advisingUser._id, { limit: 9999 });
    expect(clamped.length).toBeLessThanOrEqual(200);
  });
});

describe('Req. 117 — HTTP contract', () => {
  test('GET /api/notifications includes unreadCount and honours type', async () => {
    if (!advisingToken) return;

    const res = await request(app)
      .get('/api/notifications?type=SLOT_CHANGE')
      .set('Authorization', `Bearer ${advisingToken}`);

    expect(res.status).toBe(200);
    expect(typeof res.body.data.unreadCount).toBe('number');
    for (const notification of res.body.data.notifications) {
      expect(notification.type).toBe('SLOT_CHANGE');
    }
  });

  test('X-09: another user cannot read the notification list of someone else', async () => {
    if (!normalToken) return;

    const res = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${normalToken}`);

    expect(res.status).toBe(200);
    for (const notification of res.body.data.notifications) {
      expect(String(notification.userId)).toBe(String(normalUser._id));
    }
  });
});

(ioClient ? describe : describe.skip)('Req. 117 — Socket.IO delivery', () => {
  let httpServer = null;
  let port = null;
  let advisingSocket = null;
  let normalSocket = null;

  beforeAll(async () => {
    if (!advisingToken || !normalToken) return;

    httpServer = http.createServer(app);
    initRealtime(httpServer);
    await new Promise((resolve) => httpServer.listen(0, resolve));
    port = httpServer.address().port;

    const connect = (token) => new Promise((resolve, reject) => {
      const socket = ioClient(`http://localhost:${port}`, {
        auth: { token },
        transports: ['websocket'],
      });
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', reject);
    });

    advisingSocket = await connect(advisingToken);
    normalSocket = await connect(normalToken);
  });

  afterAll(async () => {
    advisingSocket?.close();
    normalSocket?.close();
    closeRealtime();
    if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  });

  test('rejects a socket without a token', async () => {
    if (!port) return;

    await expect(new Promise((resolve, reject) => {
      const socket = ioClient(`http://localhost:${port}`, { transports: ['websocket'] });
      socket.on('connect', () => {
        socket.close();
        resolve('connected');
      });
      socket.on('connect_error', (err) => {
        socket.close();
        reject(err);
      });
    })).rejects.toThrow(/Authentication required|Invalid/);
  });

  test('X-09: delivers notification:new only to the recipient', async () => {
    if (!advisingSocket || !normalSocket) return;

    const received = new Promise((resolve) => {
      advisingSocket.once('notification:new', resolve);
    });

    let leaked = false;
    const onNormal = () => { leaked = true; };
    normalSocket.on('notification:new', onNormal);

    await notificationService.notify({
      userId: advisingUser._id,
      type: 'SCHEDULE',
      title: 'Socket delivery',
      message: 'Delivered live.',
      metadata: { tag: TEST_TAG, event: 'PROCESSED' },
    });

    const payload = await received;
    expect(payload.title).toBe('Socket delivery');

    await new Promise((resolve) => setTimeout(resolve, 200));
    normalSocket.off('notification:new', onNormal);
    expect(leaked).toBe(false);
  });
});
