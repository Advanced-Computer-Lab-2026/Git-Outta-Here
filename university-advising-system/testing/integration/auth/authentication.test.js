// Requirements 1-5: login, password reset, logout, profile, notifications
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor, util, knownBug, getApp, request } = require('../../helpers');

beforeAll(connect);
afterAll(disconnect);

const login = (email, password) => request(getApp()).post('/api/auth/login').send({ email, password });

describe('Req 1: log in', () => {
  test('TC-001: an active student logs in and receives a token and the STUDENT role', async () => {
    const res = await login(A.nadia.email, A.nadia.password);
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(JSON.stringify(res.body.data)).toMatch(/student/i);
  });

  test('TC-002: an active advisor logs in with a @guc.edu.eg email', async () => {
    const res = await login(A.advisorMina.email, A.advisorMina.password);
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
  });

  test('TC-003: a wrong password is rejected and no token is issued', async () => {
    const res = await login(A.ahmed.email, 'wrong-password');
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/invalid/i);
    expect(JSON.stringify(res.body)).not.toMatch(/token":"/);
  });

  test('TC-004: a non-GUC email is rejected by the domain rule', async () => {
    const res = await login('test@gmail.com', 'password123');
    expect(res.status).toBe(400);
  });

  test('TC-005: a deactivated student and a deactivated advisor cannot log in', async () => {
    const student = await login(A.inactiveStudent.email, A.inactiveStudent.password);
    expect(student.status).toBe(403);
    expect(student.body.message).toMatch(/deactivated|inactive/i);
    const advisor = await login(A.advisorInactive.email, A.advisorInactive.password);
    expect(advisor.status).toBe(403);
  });

  test('TC-006: there is no sign-up route', async () => {
    for (const url of ['/api/auth/register', '/api/auth/signup']) {
      const res = await request(getApp()).post(url).send({ email: 'new@student.guc.edu.eg', password: 'Password123!' });
      expect(res.status).toBe(404);
    }
  });

  test('TC-007: the role must match the email domain (student vs staff)', async () => {
    const { hashPassword } = util('password');
    const User = model('User');
    await User.create({ fullName: 'Mixed Up', email: 'mixed.up@student.guc.edu.eg', password: await hashPassword('Password123!'), role: 'ADVISOR', status: 'ACTIVE' });
    await User.create({ fullName: 'Mixed Two', email: 'mixed.two@guc.edu.eg', password: await hashPassword('Password123!'), role: 'STUDENT', status: 'ACTIVE' });
    expect((await login('mixed.up@student.guc.edu.eg', 'Password123!')).status).toBe(401);
    expect((await login('mixed.two@guc.edu.eg', 'Password123!')).status).toBe(401);
  });

  test('login without a password or with an empty body is a validation error', async () => {
    expect((await login(A.ahmed.email, '')).status).toBe(400);
    expect((await request(getApp()).post('/api/auth/login').send({})).status).toBe(400);
  });

  knownBug('BUG-001', 'TC-350: a token issued before deactivation stops working after deactivation', async () => {
    const token = await tokenFor(A.nadia.email);
    await model('User').updateOne({ email: A.nadia.email }, { status: 'INACTIVE' });
    const res = await api.get('/api/auth/me', token);
    expect([401, 403]).toContain(res.status);
  });
});

describe('Req 2: reset password with a one-time password', () => {
  const email = A.sara.email;
  const setOtp = async (otp, expiresInMs = 10 * 60 * 1000) => {
    const { hashPassword } = util('password');
    await model('User').updateOne({ email }, { passwordResetToken: await hashPassword(otp), passwordResetExpires: new Date(Date.now() + expiresInMs) });
  };
  const reset = (token, newPassword) => request(getApp()).post('/api/auth/reset-password').send({ email, token, newPassword });

  test('TC-008: forgot-password stores a hashed OTP and a valid OTP resets the password', async () => {
    const res = await request(getApp()).post('/api/auth/forgot-password').send({ email });
    expect(res.status).toBe(200);
    const stored = await model('User').findOne({ email }).select('+passwordResetToken +passwordResetExpires');
    expect(stored.passwordResetToken).toBeTruthy();
    expect(stored.passwordResetToken).not.toMatch(/^\d{6}$/);

    await setOtp('123456');
    const ok = await reset('123456', 'BrandNew#1');
    expect(ok.status).toBe(200);
    expect((await login(email, 'BrandNew#1')).status).toBe(200);
    expect((await login(email, A.sara.password)).status).toBe(401);
  });

  test('TC-009: an invalid or expired OTP is rejected and the password does not change', async () => {
    await setOtp('654321', -1000);
    expect([400, 401]).toContain((await reset('654321', 'Another#123')).status);
    await setOtp('654321');
    expect([400, 401]).toContain((await reset('000000', 'Another#123')).status);
    expect((await reset('1234', 'Another#123')).status).toBe(400);
    expect((await login(email, 'BrandNew#1')).status).toBe(200);
  });

  test('TC-010: an OTP cannot be used twice', async () => {
    await setOtp('111222');
    expect((await reset('111222', 'FirstUse#1')).status).toBe(200);
    expect([400, 401]).toContain((await reset('111222', 'SecondUse#1')).status);
  });

  test('TC-351: a new password that is too short is rejected and nothing changes', async () => {
    await setOtp('333444');
    expect((await reset('333444', '123')).status).toBe(400);
    expect((await reset('333444', 'LongEnough#1')).status).toBe(200);
  });

  test('TC-352: forgot-password for a non-GUC email is rejected and no OTP is created', async () => {
    const res = await request(getApp()).post('/api/auth/forgot-password').send({ email: 'attacker@gmail.com' });
    expect(res.status).toBe(400);
    expect(await model('User').countDocuments({ email: 'attacker@gmail.com' })).toBe(0);
  });

  test('forgot-password answers 200 for an unknown GUC email (no account enumeration)', async () => {
    const res = await request(getApp()).post('/api/auth/forgot-password').send({ email: 'nobody@student.guc.edu.eg' });
    expect(res.status).toBe(200);
  });
});

describe('Req 3: log out', () => {
  test('TC-011: logout with a valid token succeeds; without or with a bad token it is rejected', async () => {
    const token = await tokenFor(A.ahmed.email);
    expect((await api.post('/api/auth/logout', token)).status).toBe(200);
    expect((await api.post('/api/auth/logout')).status).toBe(401);
    expect((await api.post('/api/auth/logout', 'invalid-token-123')).status).toBe(401);
  });

  test('TC-012: protected endpoints reject a request that has no token (no cached access)', async () => {
    expect((await api.get('/api/auth/me')).status).toBe(401);
    expect((await api.get('/api/notifications')).status).toBe(401);
  });
});

describe('Req 4: view my profile', () => {
  test('TC-013: a student sees name, email, role, student ID, type, major, semester, standing, advisor and schedule status', async () => {
    const res = await api.get('/api/auth/me', await tokenFor(A.ahmed.email));
    expect(res.status).toBe(200);
    const p = res.body.data.user;
    expect(p.name).toBe('Ahmed Mohamed Ali');
    expect(p.email).toBe(A.ahmed.email);
    expect(p.role).toBe('student');
    expect(p.studentId).toBe('64-10001');
    expect(p.studentType).toBe('ADVISING');
    expect(p.major).toBe('CS');
    expect(p.currentSemester).toBe(3);
    expect(p.academicStanding).toBe('GOOD_ACADEMIC_STANDING');
    expect(p.advisor).toEqual({ name: 'Mina Abdelmassih', email: A.advisorMina.email });
    expect(p.scheduleStatus).toBe('Processed');
  });

  test('TC-014: an advisor sees name, email and role only (no student fields)', async () => {
    const res = await api.get('/api/auth/me', await tokenFor(A.advisorMina.email));
    const p = res.body.data.user;
    expect(p.name).toBe('Mina Abdelmassih');
    expect(p.role).toBe('advisor');
    expect(p.email).toBe(A.advisorMina.email);
    expect(p.studentId).toBeUndefined();
    expect(p.major).toBeUndefined();
  });

  test('TC-013: a normal student with no schedule has a null schedule status', async () => {
    const res = await api.get('/api/auth/me', await tokenFor('rania.mostafa@student.guc.edu.eg'));
    const p = res.body.data.user;
    expect(p.scheduleStatus).toBeNull();
    expect(p.advisor).toBeNull();
  });

  test('TC-015: no endpoint returns another user profile - /me is always the token owner and /:id returns no profile data', async () => {
    const other = await model('User').findOne({ email: A.sara.email });
    const token = await tokenFor(A.ahmed.email);
    const me = await api.get('/api/auth/me', token);
    expect(me.body.data.user.email).toBe(A.ahmed.email);
    const byId = await api.get(`/api/auth/${other._id}`, token);
    expect(JSON.stringify(byId.body)).not.toContain(A.sara.email);
    expect(JSON.stringify(byId.body)).not.toContain('Sara');
  });
});

describe('Req 5: notifications', () => {
  const make = async (email, n) => {
    const user = await model('User').findOne({ email });
    const Notification = model('Notification');
    const docs = [];
    for (let i = 0; i < n; i++) docs.push(await Notification.create({ userId: user._id, title: `T${i}`, message: `M${i}`, type: 'SCHEDULE' }));
    return docs;
  };

  test('TC-016: opening notifications lists them and marking one as read persists', async () => {
    const token = await tokenFor(A.ahmed.email);
    const [first] = await make(A.ahmed.email, 2);
    const list = await api.get('/api/notifications', token);
    expect(list.status).toBe(200);
    const before = JSON.stringify(list.body).match(/"isRead":false/g).length;
    expect((await api.patch(`/api/notifications/${first._id}/read`, token)).status).toBe(200);
    const after = await api.get('/api/notifications', token);
    expect(JSON.stringify(after.body).match(/"isRead":false/g).length).toBe(before - 1);
  });

  test('TC-348: the read state is still read after a new login', async () => {
    const [n] = await make(A.youssef.email, 1);
    await api.patch(`/api/notifications/${n._id}/read`, await tokenFor(A.youssef.email));
    const again = await login(A.youssef.email, A.youssef.password);
    const list = await api.get('/api/notifications', again.body.data.token);
    const mine = JSON.parse(JSON.stringify(list.body.data.notifications || list.body.data)).find((x) => x._id === String(n._id));
    expect(mine.isRead).toBe(true);
  });

  test('TC-353: a user cannot mark another user\'s notification as read', async () => {
    const [n] = await make(A.sara.email, 1);
    const res = await api.patch(`/api/notifications/${n._id}/read`, await tokenFor(A.ahmed.email));
    expect([403, 404]).toContain(res.status);
    expect((await model('Notification').findById(n._id)).isRead).toBe(false);
  });

  test('TC-354: mark all as read clears every unread notification', async () => {
    await make(A.salma.email, 3);
    const token = await tokenFor(A.salma.email);
    expect((await api.post('/api/notifications/read-all', token)).status).toBe(200);
    const user = await model('User').findOne({ email: A.salma.email });
    expect(await model('Notification').countDocuments({ userId: user._id, isRead: false })).toBe(0);
  });

  test('a user only ever sees their own notifications', async () => {
    await make(A.sara.email, 1);
    const list = await api.get('/api/notifications', await tokenFor(A.ahmed.email));
    const user = await model('User').findOne({ email: A.sara.email });
    expect(JSON.stringify(list.body)).not.toContain(String(user._id));
  });
});
