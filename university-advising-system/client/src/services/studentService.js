import api from './api';

export const studentService = {
  getAll: async () => {
    const response = await api.get('/students');
    return response.data.data;
  },
  search: async (query) => {
    const response = await api.get('/students/search', { params: { query } });
    return response.data.data;
  },
  filter: async (filters) => {
    // Only send parameters that have a value to prevent backend 500 errors
    const params = Object.fromEntries(
      Object.entries(filters).filter(([_, value]) => value !== '')
    );
    const response = await api.get('/students/filter', { params });
    return response.data.data;
  },
  getAllAdvisors: async () => {
    const response = await api.get('/advisors');
    return response.data.data;
  },
  getStudentDetails: async (id) => {
    const response = await api.get(`/students/${id}`);
    return response.data.data;
  },
  assignAdvisor: async (studentId, advisorId) => {
    const response = await api.patch(`/students/${studentId}/advisor`, { advisorId });
    return response.data.data;
  },
};
