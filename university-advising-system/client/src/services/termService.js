import api from './api';

export const termService = {
  getAll: async () => (await api.get('/terms')).data,
  getActive: async () => (await api.get('/terms/active')).data,
  createTerm: async (data) => (await api.post('/terms', data)).data,
  updateTerm: async (id, data) => (await api.put(`/terms/${id}`, data)).data,
  deleteTerm: async (id) => (await api.delete(`/terms/${id}`)).data,
};
