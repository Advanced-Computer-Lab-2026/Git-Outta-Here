import api from './api';

// Reqs. 156-177 — exam schedules (midterms and finals). Every call returns the `data` of the response.
const unwrap = (response) => response.data?.data;

export const examScheduleService = {
  getSlots: async () => unwrap(await api.get('/exam-schedules/slots')),

  // Staff get every schedule; students and advisors get the published ones.
  list: async () => unwrap(await api.get('/exam-schedules')),
  get: async (id, params) => unwrap(await api.get(`/exam-schedules/${id}`, { params })),
  create: async ({ type, startDate, endDate }) => unwrap(await api.post('/exam-schedules', { type, startDate, endDate })),

  // Coordinator: build the working copy.
  place: async (id, { courseCode, date, slot }) => unwrap(await api.put(`/exam-schedules/${id}/placements`, { courseCode, date, slot })),
  swap: async (id, { courseA, courseB }) => unwrap(await api.post(`/exam-schedules/${id}/swap`, { courseA, courseB })),
  clear: async (id, courseCode) => unwrap(await api.delete(`/exam-schedules/${id}/placements/${encodeURIComponent(courseCode)}`)),

  // Coordinator: versions, voting and decisions.
  publishDraft: async (id) => unwrap(await api.post(`/exam-schedules/${id}/publish-draft`)),
  publishFinal: async (id) => unwrap(await api.post(`/exam-schedules/${id}/publish-final`)),
  openVoting: async (id) => unwrap(await api.post(`/exam-schedules/${id}/voting/open`)),
  closeVoting: async (id) => unwrap(await api.post(`/exam-schedules/${id}/voting/close`)),
  decide: async (id, courseCode, { decision, note }) =>
    unwrap(await api.put(`/exam-schedules/${id}/decisions/${encodeURIComponent(courseCode)}`, { decision, note })),

  // Coordinator and Administrator: results and history.
  results: async (id) => unwrap(await api.get(`/exam-schedules/${id}/results`)),
  history: async (params) => unwrap(await api.get('/exam-schedules/history', { params })),

  // Student: the vote.
  vote: async (id, courses) => unwrap(await api.put(`/exam-schedules/${id}/vote`, { courses })),
  withdrawVote: async (id) => unwrap(await api.delete(`/exam-schedules/${id}/vote`)),
};

export default examScheduleService;
