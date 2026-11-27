// Requirements 63, 79: the advisor chooses how many credit hours the student takes, so mandatory courses
// left out of the draft are not validation issues
const { ACCOUNTS: A, model, api, connect, disconnect, tokenFor } = require('../../helpers');

let coordinator;
beforeAll(async () => {
  await connect();
  coordinator = await tokenFor(A.coordinator.email);
});
afterAll(disconnect);

test('TC-480: validation does not report mandatory courses that were left out of the draft', async () => {
  const term = await model('AcademicTerm').findOne({ status: 'ACTIVE' });
  const cands = (await api.get('/api/advisors/mandatory-candidates/64-10002', coordinator)).body.data;
  const listed = [...cands.mandatoryCandidates.failedCourses, ...cands.mandatoryCandidates.unattendedCourses];
  const student = await model('Student').findOne({ studentId: '64-10002' });
  const draft = await model('DraftSchedule').findOne({ student: student._id, term: term.name });
  const inDraft = new Set([...(draft?.courses || []).map((c) => c.courseCode), ...(draft?.slots || []).map((s) => s.courseCode)]);
  // The seed leaves some of Sara's mandatory courses out of her draft.
  expect(listed.some((c) => !inDraft.has(c.courseCode))).toBe(true);

  const res = await api.get(`/api/advisors/students/64-10002/draft/validate?term=${encodeURIComponent(term.name)}`, coordinator);
  expect(res.status).toBe(200);
  const types = (res.body.data.blockingIssues || []).map((i) => i.type);
  expect(types).not.toContain('MISSING_MANDATORY_COURSE');
});
