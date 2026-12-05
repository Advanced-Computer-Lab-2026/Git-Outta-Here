// Builders for the office hour and meeting tests (Reqs. 149–155). Seeded accounts: Ahmed's advisor is Mina, Sara's is
// Mariam; Minerva is the coordinator.
const { ACCOUNTS: A, model, util, api } = require('./index');

const DAY = 24 * 60 * 60 * 1000;

/** A weekday date `offset` days ahead (never a Friday), as YYYY-MM-DD. */
function futureDate(offset = 10) {
  const date = new Date(Date.now() + offset * DAY);
  if (date.getUTCDay() === 5) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

const userOf = (email) => model('User').findOne({ email });

/** Removes every meeting, time and preference, including the seeded demo ones. */
async function clearMeetings() {
  await Promise.all(['Meeting', 'OfficeHourSlot', 'ReminderPreference', 'CalendarIntegration'].map((name) => model(name).deleteMany({})));
}

async function connectCalendar(email) {
  const user = await userOf(email);
  const { encrypt } = util('tokenCrypto');
  await model('CalendarIntegration').create({
    user: user._id, provider: 'google', status: 'CONNECTED', accessToken: encrypt('access'), refreshToken: encrypt('refresh'),
    tokenExpiresAt: new Date(Date.now() + 3600000),
  });
  return user;
}

/** A time stored directly, `startsIn` milliseconds from now (negative for one already past). */
async function slotFor(email, { startsIn = 10 * DAY, minutes = 30, modes = ['in_person'], location = 'C7.201', status = 'Open' } = {}) {
  const user = await userOf(email);
  const startsAt = new Date(Date.now() + startsIn);
  return model('OfficeHourSlot').create({
    host: user._id, hostRole: user.role, startsAt, endsAt: new Date(startsAt.getTime() + minutes * 60000), modes, location, status,
  });
}

const book = (token, slot, mode = 'in_person', reason = 'Course selection') =>
  api.post('/api/meetings', token, { slotId: String(slot._id), mode, reason });

/** Mina publishes a time and Ahmed books it. */
async function bookedMeeting(tokens, options = {}) {
  const slot = await slotFor(options.host || A.advisorMina.email, options);
  const res = await book(tokens.student || tokens.ahmed, slot, options.mode || 'in_person');
  if (res.status !== 201) throw new Error(`Booking failed: ${res.body.message}`);
  return { slot, id: res.body.data.id, data: res.body.data };
}

/** Stands in for Google: records every call and answers like the events API. */
function fakeGoogle() {
  const calls = [];
  let count = 0;
  const state = { fail: false };
  const spy = jest.spyOn(global, 'fetch').mockImplementation(async (url, options = {}) => {
    const method = options.method || 'GET';
    const body = options.body && String(options.body).startsWith('{') ? JSON.parse(options.body) : null;
    calls.push({ url: String(url), method, body });
    if (state.fail) return { ok: false, status: 500, text: async () => JSON.stringify({ error: { message: 'backend error' } }) };
    if (String(url).includes('oauth2.googleapis.com/token')) {
      const tokens = { access_token: 'access', refresh_token: 'refresh', expires_in: 3600 };
      return { ok: true, status: 200, text: async () => JSON.stringify(tokens) };
    }
    count += 1;
    const saved = { id: `evt-${count}` };
    if (body?.conferenceData?.createRequest) saved.hangoutLink = `https://meet.google.com/test-${count}`;
    return { ok: true, status: 200, text: async () => JSON.stringify(saved) };
  });
  return { calls, state, restore: () => spy.mockRestore() };
}

module.exports = { DAY, futureDate, userOf, clearMeetings, connectCalendar, slotFor, book, bookedMeeting, fakeGoogle };
