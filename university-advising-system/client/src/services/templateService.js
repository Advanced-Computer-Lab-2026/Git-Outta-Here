import api from './api';

export const templateService = {
  // Req. 28...coordinator creates a standard schedule template
  create: async ({ major, semester, studyGroup, term, slots }) =>
    (await api.post('/templates', { major, semester, studyGroup, term, slots })).data,

  // Req. 29...coordinator updates an existing template
  update: async (id, { major, semester, studyGroup, term, slots }) =>
    (await api.put(`/templates/${id}`, { major, semester, studyGroup, term, slots })).data,

  // supporting part: list existing templates so the coordinator can pick one to update (Req. 29)
  getAll: async (params) => (await api.get('/templates', { params })).data,

  // Assign students to a template
  getStudents: async (id) => (await api.get(`/templates/${id}/students`)).data,
  assign: async (id, count) => (await api.post(`/templates/${id}/assign`, { count })).data,
  assignStudent: async (id, studentId) =>
    (await api.post(`/templates/${id}/assign`, { studentIds: [studentId] })).data,
  unassign: async (id, count) => (await api.post(`/templates/${id}/unassign`, { count })).data,
  removeStudent: async (id, studentId) => (await api.delete(`/templates/${id}/students/${studentId}`)).data,
  moveStudent: async (id, studentId, toTemplateId) =>
    (await api.post(`/templates/${id}/move`, { studentId, toTemplateId })).data,
};
