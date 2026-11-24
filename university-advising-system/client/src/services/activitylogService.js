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

  // Req. 123 for the advising student: their own history, and one of its entries with the schedule at that time.
  getMyHistory: async () => (await api.get('/activity/my-history')).data,
  getMyHistoryEntry: async (activityId) => (await api.get(`/activity/my-history/${encodeURIComponent(activityId)}`)).data,

  // Get logs for a specific student (Student Advising Details Page)
  getByStudentId: async (studentId) => {
    const response = await api.get(`/activity/student/${studentId}`);
    return response.data;
  },

  // Create a log (System / Manual testing)
  create: async (logData) => {
    // logData should look like: { studentId, action, scheduleVersion, reopeningReason }
    const response = await api.post('/activity', logData);
    return response.data;
  }
};

export default activitylogService;