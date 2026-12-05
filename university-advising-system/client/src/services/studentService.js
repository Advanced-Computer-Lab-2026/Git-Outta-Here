import api from './api';

export const studentService = {
  getAll: async () => {
    const response = await api.get('/students');
    return response.data.data;
  },
  filter: async (filters) => {
    // Only send parameters that have a value to prevent backend 500 errors
    const params = Object.fromEntries(
      Object.entries(filters)
        .map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : value])
        .filter(([_, value]) => value !== '' && value !== null && value !== undefined)
    );
    const response = await api.get('/students/filter', { params });
    return response.data.data;
  },
  getAllAdvisors: async () => {
    const response = await api.get('/advisors');
    return response.data.data;
  },
  getStudentDetails: async (id) => {
    try {
      const response = await api.get(`/students/${id}`);
      return response.data.data;
    } catch (err) {
      // Advisors may not use the coordinator/administrator route; they open advising students here.
      if (err?.response?.status !== 403) throw err;
      const response = await api.get(`/advisors/students/${id}/profile`);
      return response.data.data;
    }
  },
   getAdvisingStatus: async (id) => {
    const response = await api.get(`/students/advising-details/${id}`);
    return response.data.data;
  },
  assignAdvisor: async (studentId, advisorId) => {
    const response = await api.patch(`/students/${studentId}/advisor`, { advisorId });
    return response.data.data;
  },
  
}; 
