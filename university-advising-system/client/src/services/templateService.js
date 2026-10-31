import api from './api';

export const templateService = {
  // Req. 28...coordinator creates a standard schedule template
  create: async ({ major, semester, studyGroup, term, slots }) =>
    (await api.post('/templates', { major, semester, studyGroup, term, slots })).data,

  // Req. 29...coordinator updates an existing template
  update: async (id, { major, semester, studyGroup, term, slots }) =>
    (await api.put(`/templates/${id}`, { major, semester, studyGroup, term, slots })).data,

  // supporting part: list existing templates so the coordinator can pick one to update (Req. 29)
  getAll: async () => (await api.get('/templates')).data,
  delete: async (id) => (await api.delete(`/templates/${id}`)).data,
};