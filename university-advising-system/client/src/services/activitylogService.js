import api from './api';

export const activitylogService = {
  // Get all activity logs (Global Activity Page)
  // Fulfills Req 123 (view all) & Req 124/125 filtering if you pass params later
  getAll: async () => {
    const response = await api.get('/activity');
    return response.data;
  },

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