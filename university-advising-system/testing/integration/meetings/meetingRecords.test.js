// Requirements 154, 155: meeting records, history and follow-up actions
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');
const m = require('../../helpers/meetings');

const t = {};
beforeAll(async () => {
  await connect();
  for (const [key, account] of Object.entries({
    mina: A.advisorMina, mariam: A.advisorMariam, coordinator: A.coordinator, admin: A.admin, ahmed: A.ahmed, sara: A.sara,
  })) t[key] = await tokenFor(account.email);
});
beforeEach(async () => {
  await m.clearMeetings();
  await model('Notification').deleteMany({});
});
afterAll(disconnect);

const start = (id) => model('Meeting').updateOne({ _id: id }, { startsAt: new Date(Date.now() - 60000), endsAt: new Date(Date.now() + 60000) });
const save = (token, id, body) => api.put(`/api/meetings/${id}/record`, token, body);
const entry = {
  attendance: 'Attended', notes: 'Discussed the graduation plan.',
  followUps: [{ text: 'Send the course list', dueDate: m.futureDate(30) }],
};

describe('Req. 154 — recording a meeting', () => {
  test('TC-590: the host records attendance, notes and follow-up actions once the meeting has started', async () => {
    const { id } = await m.bookedMeeting(t);
    expect((await save(t.mina, id, entry)).status).toBe(409);
    await start(id);
    const res = await save(t.mina, id, entry);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ displayStatus: 'Attended', notes: entry.notes });
    expect(res.body.data.followUps[0]).toMatchObject({ text: 'Send the course list', status: 'Open' });
    expect(await model('Notification').countDocuments({ 'metadata.event': 'FOLLOW_UP' })).toBe(1);
  });

  test('TC-591: a no-show is recorded and an open follow-up can be edited later, but not marked by the record', async () => {
    const { id } = await m.bookedMeeting(t);
    await start(id);
    const first = await save(t.mina, id, { ...entry, attendance: 'No-show' });
    expect(first.body.data.displayStatus).toBe('No-show');
    const [followUp] = first.body.data.followUps;
    const second = await save(t.mina, id, { attendance: 'No-show', notes: '', followUps: [{ ...followUp, text: 'Send the final list', status: 'Completed' }] });
    expect(second.body.data.followUps).toEqual([{ ...followUp, text: 'Send the final list' }]);
    expect(await model('Notification').countDocuments({ 'metadata.event': 'FOLLOW_UP' })).toBe(1);
  });

  test('TC-592: only the host records, and invalid records and cancelled meetings are refused', async () => {
    const { id } = await m.bookedMeeting(t);
    await start(id);
    for (const token of [t.ahmed, t.coordinator, t.mariam]) expect((await save(token, id, entry)).status).toBe(403);
    expect((await save(t.mina, id, { attendance: 'Late' })).status).toBe(400);
    expect((await save(t.mina, id, { followUps: [{ text: '' }] })).status).toBe(400);
    expect((await save(t.mina, id, { followUps: [{ text: 'x', dueDate: 'tomorrow' }] })).status).toBe(400);
    await model('Meeting').updateOne({ _id: id }, { status: 'Cancelled' });
    expect((await save(t.mina, id, entry)).status).toBe(409);
  });

  test('TC-593: notes are seen by coordinators and the assigned advisor only', async () => {
    const { id } = await m.bookedMeeting(t);
    await start(id);
    await save(t.mina, id, entry);
    expect((await api.get(`/api/meetings/${id}`, t.coordinator)).body.data.notes).toBe(entry.notes);
    const student = await api.get(`/api/meetings/${id}`, t.ahmed);
    expect(student.body.data.notes).toBeUndefined();
    expect(JSON.stringify(student.body)).not.toContain(entry.notes);
    expect((await api.get(`/api/meetings/${id}`, t.mariam)).status).toBe(403);
    const all = await api.get('/api/meetings?scope=students', t.coordinator);
    expect(all.body.data.map((x) => x.id)).toContain(id);
    expect((await api.get('/api/meetings?scope=students', t.mina)).status).toBe(403);
  });

  test('TC-594: a coordinator records a meeting with an advisor', async () => {
    const slot = await m.slotFor(A.coordinator.email);
    const booked = await m.book(t.mina, slot, 'in_person', 'Workload');
    const { id } = booked.body.data;
    await start(id);
    expect((await save(t.mina, id, entry)).status).toBe(403);
    expect((await save(t.coordinator, id, entry)).status).toBe(200);
    const seen = await api.get(`/api/meetings/${id}`, t.mina);
    expect(seen.body.data.notes).toBe(entry.notes);
    expect(seen.body.data.followUps).toHaveLength(1);
  });
});

describe('Req. 155 — history and follow-up actions', () => {
  test('TC-595: a student sees their own past, upcoming and cancelled meetings', async () => {
    const past = await m.bookedMeeting(t);
    await start(past.id);
    const upcoming = await m.bookedMeeting(t, { startsIn: 12 * m.DAY });
    const cancelled = await m.bookedMeeting(t, { startsIn: 14 * m.DAY });
    await api.post(`/api/meetings/${cancelled.id}/cancel`, t.ahmed, {});
    const res = await api.get('/api/meetings', t.ahmed);
    const byId = Object.fromEntries(res.body.data.map((x) => [x.id, x.displayStatus]));
    expect(byId).toEqual({ [past.id]: 'Awaiting record', [upcoming.id]: 'Scheduled', [cancelled.id]: 'Cancelled' });
    expect((await api.get('/api/meetings', t.sara)).body.data).toHaveLength(0);
  });

  test('TC-596: a student sees the follow-up actions assigned to them and nobody else\'s', async () => {
    const { id } = await m.bookedMeeting(t);
    await start(id);
    await save(t.mina, id, entry);
    const mine = await api.get('/api/meetings/follow-ups', t.ahmed);
    expect(mine.body.data.assigned).toEqual([expect.objectContaining({ meetingId: id, text: 'Send the course list', dueDate: entry.followUps[0].dueDate, status: 'Open' })]);
    expect((await api.get('/api/meetings/follow-ups', t.sara)).body.data.assigned).toHaveLength(0);
    expect((await api.get('/api/meetings/follow-ups', t.admin)).status).toBe(403);
  });
});

describe('Reqs. 154, 151 — what can no longer be changed', () => {
  test('TC-616: a follow-up cannot get a due date in the past, but keeps one it already has', async () => {
    const { id } = await m.bookedMeeting(t);
    await start(id);
    const yesterday = new Date(Date.now() - 2 * m.DAY).toISOString().slice(0, 10);
    const past = { ...entry, followUps: [{ text: 'Too late', dueDate: yesterday }] };
    expect((await save(t.mina, id, past)).body.message).toMatch(/past/);
    const [followUp] = (await save(t.mina, id, entry)).body.data.followUps;
    const rejected = await api.post(`/api/meetings/${id}/follow-ups/${followUp.id}/review`, t.mina, { decision: 'reject', nextText: 'Again', nextDueDate: yesterday });
    expect(rejected.status).toBe(400);
    await model('Meeting').updateOne({ _id: id }, { $set: { 'followUps.0.dueDate': yesterday } });
    const again = await save(t.mina, id, { ...entry, notes: 'More', followUps: [{ ...followUp, dueDate: yesterday }] });
    expect(again.status).toBe(200);
  });

  test('TC-617: attendance cannot be changed or cleared once it is recorded', async () => {
    const { id } = await m.bookedMeeting(t);
    await start(id);
    expect((await save(t.mina, id, { ...entry, attendance: null })).status).toBe(200);
    expect((await save(t.mina, id, { ...entry, attendance: 'No-show' })).status).toBe(200);
    for (const attendance of ['Attended', null]) {
      expect((await save(t.mina, id, { ...entry, attendance })).status).toBe(409);
    }
    expect((await save(t.mina, id, { ...entry, attendance: 'No-show', notes: 'Called later' })).status).toBe(200);
  });

  test('TC-618: the list says which meetings can still be changed and to which mode', async () => {
    const upcoming = await m.bookedMeeting(t, { modes: ['in_person', 'online'], startsIn: 3 * m.DAY });
    const past = await m.bookedMeeting(t, { startsIn: 4 * m.DAY });
    await start(past.id);
    const rows = Object.fromEntries((await api.get('/api/meetings', t.ahmed)).body.data.map((x) => [x.id, x]));
    expect(rows[upcoming.id]).toMatchObject({ canChange: true, isHost: false, switchOption: { mode: 'online', available: false } });
    expect(rows[past.id]).toMatchObject({ canChange: false, switchOption: null });
  });
});
