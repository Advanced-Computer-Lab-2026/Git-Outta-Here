import api from './api';

export const advisorService = {
  getDashboard: async () => (await api.get('/advisors/dashboard')).data,
  getAdvisees: async () => (await api.get('/advisors/advisees')).data,
  
  // Slot-change requests
  getSlotChangeRequests: async (params = {}) => {
    const { data } = await api.get('/slot-changes/advising-requests', { params });
    return Array.isArray(data?.data) ? data.data : [];
  },

  // Full details of one request: current slot vs alternatives (capacity/clash).
  getSlotChangeRequestDetails: async (requestId) => {
    const { data } = await api.get(`/slot-changes/advising-requests/${requestId}`);
    return data?.data || null;
  },

  // Approve (with replacementSlotId) or reject, with an optional response note.
  decideSlotChangeRequest: async (requestId, { decision, responseNote, replacementSlotId }) => {
    const { data } = await api.post(`/slot-changes/advising-requests/${requestId}/decision`, {
      decision,
      responseNote,
      replacementSlotId,
    });
    return data?.data || null;
  },

  getAcademicTerms: async () => {
    const { data } = await api.get('/terms');
    return Array.isArray(data?.data) ? data.data : (data || []);
  },

  // Dedicated function for graduation plans and exit exam student selection dropdowns
  getAdvisorStudents: async () => {
    const { data } = await api.get('/advisors/advisor-students');
    return Array.isArray(data?.data) ? data.data : (data || []);
  },

  getCourses: async () => {
    const { data } = await api.get('/courses');
    return Array.isArray(data?.data) ? data.data : (data || []);
  },

  // Graduation Plans (Req 103-107)
  getGraduationPlans: async (params = {}) => {
    const { data } = await api.get('/graduation', { params });
    return Array.isArray(data?.data) ? data.data : (data || []);
  },
  createGraduationPlan: async (payload) => (await api.post('/graduation', payload)).data,
  updateGraduationPlan: async (id, payload) => (await api.put(`/graduation/${id}`, payload)).data,
  deleteGraduationPlan: async (id) => (await api.delete(`/graduation/${id}`)).data,
  submitGraduationPlan: async (id) => (await api.post(`/graduation/${id}/submit`)).data,

  // Add this inside advisorService in advisorService.js:
  getStudentTranscript: async (studentId) => {
    const { data } = await api.get(`/advisors/academic-history/${studentId}`);
    return Array.isArray(data?.data?.completedCourses) ? data.data.completedCourses : (data?.data || data || []);
  },

  getExtraHoursRequests: async (params = {}) => {
    const { data } = await api.get('/extra-hours', { params });
    return Array.isArray(data?.data) ? data.data : (data || []);
  },
  createExtraHoursRequest: async (payload) => {
    return (await api.post('/extra-hours', payload)).data;
  },

  // Exit Exam Requests (Req 108-109)
  getExitExamRequests: async () => {
    const { data } = await api.get('/exit-exams');
    return Array.isArray(data?.data) ? data.data : (data || []);
  },
  createExitExamRequest: async (payload) => (await api.post('/exit-exams', payload)).data,
  requestMandatoryCourseRemoval: async (studentId, payload) =>
  (await api.post(`/advisors/students/${studentId}/request-mandatory-course-removal`, payload)).data,
};