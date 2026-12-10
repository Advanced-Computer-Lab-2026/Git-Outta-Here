// Requirements 184–188: submitting follow-up actions and reviewing them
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
const record = (token, id, followUps) => api.put(`/api/meetings/${id}/record`, token, { attendance: 'Attended', notes: '', followUps });
const submit = (token, id, followUpId, body = {}) => api.post(`/api/meetings/${id}/follow-ups/${followUpId}/submit`, token, body);
const review = (token, id, followUpId, body) => api.post(`/api/meetings/${id}/follow-ups/${followUpId}/review`, token, body);
const events = (event) => model('Notification').countDocuments({ 'metadata.event': event });
const list = async (token) => (await api.get('/api/meetings/follow-ups', token)).body.data;

/** Ahmed met Mina and got one action. */
async function assigned() {
  const { id } = await m.bookedMeeting(t);
  await start(id);
  const res = await record(t.mina, id, [{ text: 'Send the course list' }]);
  return { id, followUpId: res.body.data.followUps[0].id };
}

describe('Req. 184 — submitting a follow-up action', () => {
  test('TC-598: the student submits an open action with a note and it is Under Review', async () => {
    const { id, followUpId } = await assigned();
    const res = await submit(t.ahmed, id, followUpId, { note: 'Sent by email' });
    expect(res.status).toBe(200);
    expect(res.body.data.followUps[0]).toMatchObject({ status: 'Under Review', note: 'Sent by email' });
    expect(await events('FOLLOW_UP_SUBMITTED')).toBe(1);
    expect((await submit(t.ahmed, id, followUpId)).status).toBe(409);
  });

  test('TC-599: nobody else submits it, and the record can no longer change it', async () => {
    const { id, followUpId } = await assigned();
    for (const token of [t.mina, t.coordinator]) expect((await submit(token, id, followUpId)).status).toBe(403);
    expect((await submit(t.sara, id, followUpId)).status).toBe(403);
    expect((await submit(t.ahmed, id, followUpId, { note: 'x'.repeat(501) })).status).toBe(400);
    await submit(t.ahmed, id, followUpId);
    const res = await record(t.mina, id, []);
    expect(res.body.data.followUps).toEqual([expect.objectContaining({ id: followUpId, status: 'Under Review' })]);
  });
});

describe('Req. 185 — the follow-up actions to review', () => {
  test('TC-600: the advisor lists their students\' actions; the student sees only their own side', async () => {
    const { id, followUpId } = await assigned();
    await submit(t.ahmed, id, followUpId);
    expect((await list(t.mina)).toReview).toEqual([expect.objectContaining({ id: followUpId, status: 'Under Review', meetingId: id })]);
    expect((await list(t.mariam)).toReview).toHaveLength(0);
    expect(await list(t.ahmed)).toMatchObject({ toReview: [], assigned: [{ id: followUpId }] });
    expect((await list(t.coordinator)).toReview).toHaveLength(0);
    expect((await api.get('/api/meetings/follow-ups', t.admin)).status).toBe(403);
  });
});

describe('Reqs. 186–188 — reviewing', () => {
  test('TC-601: accepting completes the action, also straight from Open', async () => {
    const { id, followUpId } = await assigned();
    for (const token of [t.ahmed, t.mariam]) expect((await review(token, id, followUpId, { decision: 'accept' })).status).toBe(403);
    const res = await review(t.mina, id, followUpId, { decision: 'accept' });
    expect(res.body.data.followUps[0].status).toBe('Completed');
    expect(await events('FOLLOW_UP_REVIEWED')).toBe(1);
    expect((await review(t.mina, id, followUpId, { decision: 'accept' })).status).toBe(409);
  });

  test('TC-602: rejecting keeps the old action as Rejected and adds a new open one', async () => {
    const { id, followUpId } = await assigned();
    await submit(t.ahmed, id, followUpId);
    expect((await review(t.mina, id, followUpId, { decision: 'reject' })).status).toBe(400);
    const res = await review(t.mina, id, followUpId, { decision: 'reject', feedback: 'Two courses are missing', nextText: 'Send the full list', nextDueDate: m.futureDate(60) });
    expect(res.body.data.followUps).toEqual([
      expect.objectContaining({ id: followUpId, status: 'Rejected', feedback: 'Two courses are missing' }),
      expect.objectContaining({ text: 'Send the full list', dueDate: m.futureDate(60), status: 'Open' }),
    ]);
  });

  test('TC-609: an action not yet submitted can be rejected or taken to a meeting', async () => {
    const first = await assigned();
    const rejected = await review(t.mina, first.id, first.followUpId, { decision: 'reject', nextText: 'Send the full list' });
    expect(rejected.body.data.followUps.map((f) => f.status)).toEqual(['Rejected', 'Open']);
    const next = rejected.body.data.followUps[1].id;
    const asked = await review(t.mina, first.id, next, { decision: 'meeting' });
    expect(asked.body.data.followUps[1].status).toBe('Needs Meeting');
    expect((await review(t.mina, first.id, next, { decision: 'meeting' })).status).toBe(409);
    expect((await review(t.mina, first.id, first.followUpId, { decision: 'accept' })).status).toBe(409);
  });

  test('TC-603: booking the discussion asked for puts the action Under Review by itself', async () => {
    const { id, followUpId } = await assigned();
    await submit(t.ahmed, id, followUpId);
    const res = await review(t.mina, id, followUpId, { decision: 'meeting' });
    expect(res.body.data.followUps[0]).toMatchObject({ status: 'Needs Meeting', reviewerId: expect.any(String) });
    const next = await m.bookedMeeting(t, { startsIn: 12 * m.DAY });
    const expected = { status: 'Under Review', note: 'Required follow up meeting', linkedMeetingId: next.id, linkedMeetingAt: next.data.startsAt };
    expect((await list(t.ahmed)).assigned[0]).toMatchObject(expected);
    expect((await list(t.mina)).toReview[0]).toMatchObject(expected);
    expect((await review(t.mina, id, followUpId, { decision: 'accept' })).body.data.followUps[0].status).toBe('Completed');
  });

  test('TC-604: an advisor submits to the coordinator, who reviews', async () => {
    const slot = await m.slotFor(A.coordinator.email);
    const booked = await m.book(t.mina, slot);
    const { id } = booked.body.data;
    await start(id);
    const saved = await record(t.coordinator, id, [{ text: 'Share the probation cases' }]);
    const followUpId = saved.body.data.followUps[0].id;
    expect((await submit(t.mina, id, followUpId)).status).toBe(200);
    expect((await list(t.coordinator)).toReview).toEqual([expect.objectContaining({ id: followUpId, status: 'Under Review' })]);
    expect((await list(t.mina)).assigned).toHaveLength(1);
    expect((await review(t.coordinator, id, followUpId, { decision: 'accept' })).status).toBe(200);
  });

  test('TC-605: an action saved as Done before reviews existed reads as Completed', async () => {
    const { id, followUpId } = await assigned();
    await model('Meeting').updateOne({ _id: id }, { 'followUps.0.status': 'Done' });
    expect((await list(t.ahmed)).assigned[0]).toMatchObject({ id: followUpId, status: 'Completed' });
    expect((await submit(t.ahmed, id, followUpId)).status).toBe(409);
  });
});

describe('Req. 189 — leaving Needs Meeting', () => {
  /** An action the advisor wants to discuss. */
  async function toDiscuss() {
    const { id, followUpId } = await assigned();
    await submit(t.ahmed, id, followUpId);
    await review(t.mina, id, followUpId, { decision: 'meeting' });
    return { id, followUpId };
  }

  test('TC-606: cancelling the discussion asks for another', async () => {
    await toDiscuss();
    const next = await m.bookedMeeting(t, { startsIn: 12 * m.DAY });
    await api.post(`/api/meetings/${next.id}/cancel`, t.ahmed, {});
    expect((await list(t.ahmed)).assigned[0]).toMatchObject({ status: 'Needs Meeting', linkedMeetingId: null });
  });

  test('TC-608: moving the discussion to another open time keeps the action Under Review', async () => {
    await toDiscuss();
    const next = await m.bookedMeeting(t, { startsIn: 12 * m.DAY });
    const slot = await m.slotFor(A.advisorMina.email, { startsIn: 14 * m.DAY });
    const moved = await api.post(`/api/meetings/${next.id}/change-requests`, t.ahmed, { type: 'RESCHEDULE', slotId: String(slot._id) });
    expect(moved.status).toBeLessThan(300);
    expect((await list(t.ahmed)).assigned[0]).toMatchObject({
      status: 'Under Review', linkedMeetingId: next.id, linkedMeetingAt: slot.startsAt.toISOString(),
    });
  });

  test('TC-607: submitted as done without a meeting, a later cancellation changes nothing', async () => {
    const { id, followUpId } = await toDiscuss();
    expect((await submit(t.ahmed, id, followUpId, { note: 'Sorted it' })).body.data.followUps[0].status).toBe('Under Review');
    const later = await m.bookedMeeting(t, { startsIn: 14 * m.DAY });
    await api.post(`/api/meetings/${later.id}/cancel`, t.ahmed, {});
    expect((await list(t.ahmed)).assigned[0]).toMatchObject({ status: 'Under Review', linkedMeetingId: null });
  });
});
