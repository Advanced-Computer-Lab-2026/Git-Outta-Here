// Requirements 70-82, 123: Advisor & Coordinator Advising Schedule Services
// Provides frontend API communication with backend advising draft schedule endpoints
import api from './api';

export const advisorService = {
  getDashboard: async () => (await api.get('/advisors/dashboard')).data,
  getAdvisees: async () => {
    try {
      const { data } = await api.get('/advisors/advisor-students');
      return Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
    } catch {
      try {
        const { data } = await api.get('/advisors/advisees');
        return Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
      } catch {
        return [];
      }
    }
  },
  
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
  withdrawExtraHoursRequest: async (id, reason) => {
    return (await api.put(`/extra-hours/${id}/withdraw`, { reason })).data;
  },

  // Exit Exam Requests (Req 108-109)
  getExitExamRequests: async () => {
    const { data } = await api.get('/exit-exams');
    return Array.isArray(data?.data) ? data.data : (data || []);
  },
  createExitExamRequest: async (payload) => (await api.post('/exit-exams', payload)).data,
  // Requirement 64: Request mandatory course removal
  requestMandatoryCourseRemoval: async (studentId, payload) =>
    (await api.post(`/advisors/students/${studentId}/request-mandatory-course-removal`, payload)).data,

  // ====================================================================================
  // Requirements 70-82, 123: Advising Schedule Services
  // ====================================================================================

  // Requirement 70: Browse eligible non-mandatory / elective courses for an advising student
  getEligibleCourses: async (studentId, term) =>
    (await api.get(`/advisors/students/${encodeURIComponent(studentId)}/eligible-courses`, {
      params: term ? { term } : {},
    })).data,

  // Requirement 73: Live credit-hour tracking (selected, allowed, extra, remaining)
  getCreditHoursSummary: async (studentId, term) =>
    (await api.get(`/advisors/students/${encodeURIComponent(studentId)}/credit-hours`, {
      params: term ? { term } : {},
    })).data,

  // Requirement 74: Retrieve draft schedule
  getDraftSchedule: async (studentId, term) =>
    (await api.get(`/advisors/students/${encodeURIComponent(studentId)}/draft`, {
      params: term ? { term } : {},
    })).data,

  // Draft initialization (Req 62)
  createDraftSchedule: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/create-draft-schedule`, data)).data,

  // Requirement 74: Save incomplete draft schedule and continue editing later
  saveDraftSchedule: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/draft/save`, data)).data,

  // Mandatory candidates (Req 63)
  getMandatoryCandidates: async (studentId) =>
    (await api.get(`/advisors/mandatory-candidates/${encodeURIComponent(studentId)}`)).data,

  // Scheduling Preferences (Req 62)
  getSchedulingPreferences: async (studentId) =>
    (await api.get(`/advisors/scheduling-preferences/${encodeURIComponent(studentId)}`)).data,

  addMandatoryCourses: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/add-mandatory-courses`, data)).data,

  addBachelorProject: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/add-bachelor-project`, data)).data,

  // Requirement 71: Add eligible non-mandatory course to draft schedule
  addEligibleCourse: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/draft/courses`, data)).data,
  addNonMandatoryCourse: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/draft/courses`, data)).data,

  // Requirement 72: Remove non-mandatory course from draft schedule (releasing seats)
  removeEligibleCourse: async (studentId, courseId, term) =>
    (await api.delete(`/advisors/students/${encodeURIComponent(studentId)}/draft/courses/${encodeURIComponent(courseId)}`, {
      params: term ? { term } : {},
    })).data,
  removeNonMandatoryCourse: async (studentId, courseId, term) =>
    (await api.delete(`/advisors/students/${encodeURIComponent(studentId)}/draft/courses/${encodeURIComponent(courseId)}`, {
      params: term ? { term } : {},
    })).data,

  // Requirement 75: Select a chosen course and view its available lecture, tutorial and lab slots with capacities
  getCourseAvailableSlots: async (studentId, courseId, term) =>
    (await api.get(`/advisors/courses/${encodeURIComponent(courseId)}/available-slots`, {
      params: term ? { term } : {},
    })).data,

  // Requirement 76: Assign student's lecture, tutorial and lab slots for a selected course
  assignCourseSlots: async (studentId, courseId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/draft/courses/${encodeURIComponent(courseId)}/slots`, data)).data,

  // Requirement 77: Change an assigned slot to another group/slot of matching component type
  changeAssignedSlot: async (studentId, data) =>
    (await api.put(`/advisors/students/${encodeURIComponent(studentId)}/draft/slots`, data)).data,

  // Requirement 78: Remove an assigned slot from draft schedule
  removeAssignedSlot: async (studentId, slotId, term) =>
    (await api.delete(`/advisors/students/${encodeURIComponent(studentId)}/draft/slots/${encodeURIComponent(slotId)}`, {
      params: term ? { term } : {},
    })).data,

  // Requirement 79: View pre-processing validation issues
  validateDraftSchedule: async (studentId, term) =>
    (await api.get(`/advisors/students/${encodeURIComponent(studentId)}/draft/validate`, {
      params: term ? { term } : {},
    })).data,

  // Requirement 80: Mark completed schedule as Ready for Student Review
  markScheduleReadyForReview: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/draft/ready-for-review`, data)).data,

  // Requirement 81: Process valid advising schedule
  processSchedule: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/draft/process`, data)).data,

  // Requirement 82: Reopen processed schedule with mandatory reason
  reopenSchedule: async (studentId, data) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/draft/reopen`, data)).data,

  // Requirement 123: View schedule processing and reopening history for a selected student
  getStudentActivityHistory: async (studentId) =>
    (await api.get(`/activity/student/${encodeURIComponent(studentId)}`)).data,
};

export default advisorService;
