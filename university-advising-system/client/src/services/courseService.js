import api from './api';

export const courseService = {
  getAll: async (params) => (await api.get('/courses', { params })).data,
  getById: async (id) => (await api.get(`/courses/${id}`)).data,
  importBatch: async (formData) => (await api.post('/courses/import', formData, { headers: { 'Content-Type': 'multipart/form-data' } })).data,
  createCourse: async (data) => (await api.post('/courses', data)).data,
  updateCourse: async (id, data) => (await api.put(`/courses/${id}`, data)).data,
  deleteCourse: async (id) => (await api.delete(`/courses/${id}`)).data,
};