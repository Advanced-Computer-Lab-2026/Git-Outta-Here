import api from './api';

// Shared shape: every dashboard endpoint returns the response envelope
// { success, message, data }. These helpers unwrap `data` so callers get
// the array directly and don't have to remember the envelope shape.

export const coordinatorService = {
  /** Create a draft schedule for an advising student. */
  createDraftSchedule: async (studentId, term) => {
    const { data } = await api.post(`/advisors/students/${studentId}/create-draft-schedule`, { term });
    return data.data;
  },

  /** All advisor profiles, each with its `user` populated (name + email). */
  getAdvisors: async () => {
    const { data } = await api.get('/advisors');
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** Slot-change requests from ALL advising students (coordinator scope). */
  getSlotChangeRequests: async (params = {}) => {
    const { data } = await api.get('/slot-changes/advising-requests', { params });
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** Course catalog for the course filter dropdown. */
  getCourses: async () => {
    const { data } = await api.get('/courses');
    return Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
  },

  /** Full details of one slot-change request + slot alternatives. */
  getSlotChangeRequestDetails: async (requestId) => {
    const { data } = await api.get(`/slot-changes/advising-requests/${requestId}`);
    return data?.data || null;
  },

  /** Approve (with replacementSlotId) or reject, with an optional response note. */
  decideSlotChangeRequest: async (requestId, { decision, responseNote, replacementSlotId }) => {
    const { data } = await api.post(`/slot-changes/advising-requests/${requestId}/decision`, {
      decision,
      responseNote,
      replacementSlotId,
    });
    return data?.data || null;
  },

  async getExtraHoursRequests(params = {}) {
    const { data } = await api.get('/extra-hours', { params });
    return Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
  },
  async updateExtraHoursRequest(id, payload) {
    const { data } = await api.put(`/extra-hours/${id}`, payload);
    return data;
  },

  // Exit Exam Requests (Req. 109)
  async getExitExamRequests(params = {}) {
    const { data } = await api.get('/exit-exams', { params });
    return Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
  },
  async updateExitExamDecision(id, payload) {
    const { data } = await api.put(`/exit-exams/${id}/decision`, payload);
    return data;
  },

  /** Registered staff who do not yet have a User account. */
  getUnlinkedRegisteredStaff: async () => {
    const { data } = await api.get('/advisors/registered-staff');
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** All students, already joined with their user email and studentType. */
  getStudents: async () => {
    const { data } = await api.get('/students');
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** Create or reactivate an advisor by registered staff email. */
  addAdvisor: async (email) => (await api.post('/advisors', { email })).data,

  /** Soft-remove an advisor profile without deleting its history. */
  removeAdvisor: async (advisorId) => (await api.delete(`/advisors/${advisorId}`)).data,

  /** Look up an existing user before offering registered-staff enrollment. */
  lookupAdvisorUser: async (email) =>
    (await api.get('/advisors/lookup', { params: { email } })).data,
};

export default coordinatorService;