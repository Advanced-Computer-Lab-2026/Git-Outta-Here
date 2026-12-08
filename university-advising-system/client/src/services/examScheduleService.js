import api from './api';

// Reqs. 166-183 — exam schedules (midterms and finals). Every call returns the `data` of the response.
// An open vote also gets `votingEndsAt`: its deadline on this computer's clock, from the time the server says is left.
const stamp = (item) => (item && item.votingMsLeft != null ? { ...item, votingEndsAt: Date.now() + item.votingMsLeft } : item);
const unwrap = (response) => {
  const data = response.data?.data;
  return Array.isArray(data) ? data.map(stamp) : stamp(data);
};

export const examScheduleService = {
  getSlots: async () => unwrap(await api.get('/exam-schedules/slots')),

  // Staff get every schedule; students and advisors get the published ones.
  list: async () => unwrap(await api.get('/exam-schedules')),
  get: async (id, params) => unwrap(await api.get(`/exam-schedules/${id}`, { params })),
  minimumDays: async () => unwrap(await api.get('/exam-schedules/minimum-days')),
  create: async ({ type, startDate, endDate }) => unwrap(await api.post('/exam-schedules', { type, startDate, endDate })),

  // Coordinator: build the working copy.
  updatePeriod: async (id, { startDate, endDate }) => unwrap(await api.put(`/exam-schedules/${id}/period`, { startDate, endDate })),
  place: async (id, { courseCode, date, slot }) => unwrap(await api.put(`/exam-schedules/${id}/placements`, { courseCode, date, slot })),
  swap: async (id, courseA, courseB) => unwrap(await api.post(`/exam-schedules/${id}/swap`, { courseA, courseB })),
  suggest: async (id) => unwrap(await api.post(`/exam-schedules/${id}/suggest`)),
  clear: async (id, courseCode) => unwrap(await api.delete(`/exam-schedules/${id}/placements/${encodeURIComponent(courseCode)}`)),

  // Coordinator: versions and voting.
  // With `durationMinutes`, voting starts in the same step.
  publishDraft: async (id, durationMinutes) => unwrap(await api.post(`/exam-schedules/${id}/publish-draft`, { durationMinutes })),
  publishFinal: async (id) => unwrap(await api.post(`/exam-schedules/${id}/publish-final`)),
  // Voting closes by itself after `durationMinutes`.
  openVoting: async (id, durationMinutes) => unwrap(await api.post(`/exam-schedules/${id}/voting/open`, { durationMinutes })),

  // Coordinator and Administrator: results.
  results: async (id) => unwrap(await api.get(`/exam-schedules/${id}/results`)),

  // Student: the vote.
  // `swaps`: [{ courseA, courseB }], every pair the student asks for; an empty list withdraws the vote.
  vote: async (id, swaps) => unwrap(await api.put(`/exam-schedules/${id}/vote`, { swaps })),
};

export default examScheduleService;
