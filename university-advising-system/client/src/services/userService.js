import api from './api';

export const userService = {
  getAll: async (params) => (await api.get('/users', { params })).data,
  getById: async (id) => (await api.get(`/users/${id}`)).data,
  create: async (data) => (await api.post('/users', data)).data,
  update: async (id, data) => (await api.put(`/users/${id}`, data)).data,
  delete: async (id) => (await api.delete(`/users/${id}`)).data,
};
