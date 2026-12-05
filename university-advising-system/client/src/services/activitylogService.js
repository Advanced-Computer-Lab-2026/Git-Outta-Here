import api from './api';

export const activitylogService = {
  // Get schedule activity history with optional server-side filters.
  getAll: async (params = {}) => {
    const response = await api.get('/activity', { params });
    return response.data;
  },

  getById: async (activityId) => {
    const response = await api.get(`/activity/${encodeURIComponent(activityId)}`);
    return response.data;
  },

  // Get logs for a specific student (Student Advising Details Page)
  getByStudentId: async (studentId) => {
    const response = await api.get(`/activity/student/${studentId}`);
    return response.data;
  }
};

export default activitylogService;