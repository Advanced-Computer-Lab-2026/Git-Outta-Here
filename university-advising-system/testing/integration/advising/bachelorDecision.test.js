// Requirements 59, 60: bachelor-project eligibility reasons and the draft's bachelor decision
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let coordinator; let sara;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
  sara = await tokenFor(A.sara.email);
});
afterAll(disconnect);

const eligibility = (studentId, token = coordinator) => api.get(`/api/advisors/students/${studentId}/bachelor-eligibility`, token);
const decide = (studentId, body, token = coordinator) => api.put(`/api/advisors/students/${studentId}/draft/bachelor-decision`, token, body);
const makeDraft = async (studentId) => {
  const student = await model('Student').findOne({ studentId });
  await model('DraftSchedule').deleteMany({ student: student._id });
  return model('DraftSchedule').create({ student: student._id, term: 'Winter 2026', courses: [], slots: [], status: 'Draft' });
};

describe('Req 59: bachelor-project eligibility with reasons', () => {
  test('TC-475: an eligible student has no reasons; an ineligible one gets the reasons', async () => {
    const ok = await eligibility('58-10010');
    expect(ok.status).toBe(200);
    expect(ok.body.data).toEqual({ eligible: true, reasons: [] });

    for (const id of ['67-10001', '58-10101']) {
      const res = await eligibility(id);
      expect(res.status).toBe(200);
      expect(res.body.data.eligible).toBe(false);
      expect(res.body.data.reasons.length).toBeGreaterThan(0);
    }
    expect((await eligibility('99-99999')).status).toBe(404);
    expect([401, 403]).toContain((await eligibility('58-10010', sara)).status);
  });
});

describe('Req 60: the bachelor decision is saved on the draft', () => {
  test('TC-476: the project and its term are saved, and can be turned off again', async () => {
    await makeDraft('58-10010');
    const res = await decide('58-10010', { term: 'Winter 2026', takeProject: true, projectTerm: 'Spring 2027' });
    expect(res.status).toBe(200);
    expect(res.body.data.takeProject).toBe(true);
    expect(res.body.data.projectTerm).toBe('Spring 2027');
    const student = await model('Student').findOne({ studentId: '58-10010' });
    let draft = await model('DraftSchedule').findOne({ student: student._id, term: 'Winter 2026' });
    expect(draft.bachelorDecision.takeProject).toBe(true);
    expect(draft.bachelorDecision.decidedAt).toBeTruthy();

    expect((await decide('58-10010', { term: 'Winter 2026', takeProject: false })).status).toBe(200);
    draft = await model('DraftSchedule').findOne({ student: student._id, term: 'Winter 2026' });
    expect(draft.bachelorDecision.takeProject).toBe(false);
    expect(draft.bachelorDecision.projectTerm).toBeNull();
  });

  test('TC-476: an ineligible student, a Summer term, a missing draft or a missing flag are refused', async () => {
    await makeDraft('67-10001');
    expect((await decide('67-10001', { term: 'Winter 2026', takeProject: true, projectTerm: 'Winter 2026' })).status).toBe(403);
    expect((await decide('58-10010', { term: 'Winter 2026', takeProject: true, projectTerm: 'Summer 2026' })).status).toBe(400);
    expect((await decide('58-10010', { term: 'Winter 2026' })).status).toBe(400);
    expect((await decide('58-10010', { term: 'Spring 2099', takeProject: false })).status).toBe(404);
    expect([401, 403]).toContain((await decide('58-10010', { term: 'Winter 2026', takeProject: false }, sara)).status);
  });
});
