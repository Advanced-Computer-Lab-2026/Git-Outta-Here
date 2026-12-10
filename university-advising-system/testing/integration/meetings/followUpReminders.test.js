// Requirement 190: email and in-app reminders of follow-up actions
const { ACCOUNTS: A, model, service, api, connect, disconnect, tokenFor } = require('../../helpers');
const m = require('../../helpers/meetings');

const t = {};
beforeAll(async () => {
  await connect();
  for (const [key, account] of Object.entries({ mina: A.advisorMina, ahmed: A.ahmed })) t[key] = await tokenFor(account.email);
});
beforeEach(async () => {
  await m.clearMeetings();
  await model('Notification').deleteMany({});
});
afterAll(disconnect);

const jobs = (now) => service('meetingReminderService').runMeetingJobs(now);
const prefs = (token, body) => api.put('/api/meetings/reminder-preferences', token, body);
const read = async (token) => (await api.get('/api/meetings/reminder-preferences', token)).body.data;
const remindersTo = async (email) => model('Notification').countDocuments({ userId: (await m.userOf(email))._id, title: 'Follow-up reminder' });
const dateIn = (days) => new Date(Date.now() + days * m.DAY).toISOString().slice(0, 10);
/** Midday on that date: past the 9:00 reminder, wherever the university is. */
const midday = (days) => new Date(`${dateIn(days)}T12:00:00Z`);

/** Ahmed met Mina and got one action due in ten days. */
async function assigned(dueDate = dateIn(10)) {
  const { id } = await m.bookedMeeting(t);
  await model('Meeting').updateOne({ _id: id }, { startsAt: new Date(Date.now() - 60000), endsAt: new Date(Date.now() + 60000) });
  const save = (followUps) => api.put(`/api/meetings/${id}/record`, t.mina, { attendance: 'Attended', notes: '', followUps });
  const res = await save([{ text: 'Send the course list', dueDate }]);
  return { id, followUpId: res.body.data.followUps[0].id, save };
}

describe('Req. 190 — follow-up reminders', () => {
  test('TC-610: the default is one day before, and each kind is saved on its own', async () => {
    expect(await read(t.ahmed)).toMatchObject({ minutes: [1440, 60], followUpDays: [1] });
    expect((await prefs(t.ahmed, { followUpDays: [3, 7, 3] })).body.data).toMatchObject({ minutes: [1440, 60], followUpDays: [7, 3] });
    expect((await prefs(t.ahmed, { minutes: [60] })).body.data).toMatchObject({ minutes: [60], followUpDays: [7, 3] });
    for (const followUpDays of [[0], [31], [1.5], ['1'], [1, 2, 3, 4, 5, 6], 'soon']) {
      expect((await prefs(t.ahmed, { followUpDays })).status).toBe(400);
    }
  });

  test('TC-614: the chosen hour and minute decide when it is sent', async () => {
    expect((await read(t.ahmed)).followUpTime).toBe('09:00');
    for (const followUpTime of ['9:00', '24:00', '10:60', 900]) {
      expect((await prefs(t.ahmed, { followUpTime })).status).toBe(400);
    }
    expect((await prefs(t.ahmed, { followUpTime: '18:30' })).body.data).toMatchObject({ followUpTime: '18:30', minutes: [1440, 60], followUpDays: [1] });
    await assigned();
    const { localToUtc } = service('calendarService');
    const [year, month, day] = dateIn(9).split('-').map(Number);
    const zone = service('meetingRules').TIMEZONE;
    expect((await jobs(localToUtc(zone, year, month - 1, day, 18, 29))).followUpReminders).toBe(0);
    expect((await jobs(localToUtc(zone, year, month - 1, day, 18, 31))).followUpReminders).toBe(1);
  });

  test('TC-611: the person assigned is reminded once, also after the record is saved again', async () => {
    const { followUpId, save } = await assigned();
    expect((await jobs()).followUpReminders).toBe(0);
    expect((await jobs(midday(9))).followUpReminders).toBe(1);
    await save([{ id: followUpId, text: 'Send the course list', dueDate: dateIn(10) }]);
    expect((await jobs(midday(9))).followUpReminders).toBe(0);
    expect(await remindersTo(A.ahmed.email)).toBe(1);
    expect(await remindersTo(A.advisorMina.email)).toBe(0);
  });

  test('TC-612: a submitted action reminds the reviewer, and a settled one nobody', async () => {
    const { id, followUpId } = await assigned();
    await api.post(`/api/meetings/${id}/follow-ups/${followUpId}/submit`, t.ahmed, {});
    expect((await jobs(midday(9))).followUpReminders).toBe(1);
    expect(await remindersTo(A.advisorMina.email)).toBe(1);
    expect(await remindersTo(A.ahmed.email)).toBe(0);
    await model('Meeting').updateOne({ _id: id }, { 'followUps.0.status': 'Completed', 'followUps.0.reminders': [] });
    expect((await jobs(midday(9))).followUpReminders).toBe(0);
  });

  test('TC-613: chosen days are honoured, and none, no due date or a past one sends nothing', async () => {
    await prefs(t.ahmed, { followUpDays: [5] });
    await assigned();
    expect((await jobs(midday(5))).followUpReminders).toBe(1);
    await m.clearMeetings();
    await prefs(t.ahmed, { followUpDays: [] });
    await assigned();
    expect((await jobs(midday(9))).followUpReminders).toBe(0);
    await m.clearMeetings();
    await assigned(null);
    expect((await jobs(midday(9))).followUpReminders).toBe(0);
    await m.clearMeetings();
    await assigned(dateIn(10));
    expect((await jobs(midday(11))).followUpReminders).toBe(0);
  });
});
