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

  /** Course catalog for the course filter dropdown: only courses with published offerings in current/active term. */
  getCourses: async (params = {}) => {
    try {
      const { data } = await api.get('/courses', { params: { publishedInActiveTerm: 'true', ...params } });
      const courses = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
      if (courses.length > 0) return courses;
    } catch {
      // Fall back to client-side extraction from published offerings in active term
    }
    return coordinatorService.getPublishedOfferingCourses();
  },

  /** Courses with published offerings in the current or active term (for slot change request filter). */
  getSlotChangeCourses: async () => {
    return coordinatorService.getCourses();
  },

  /** Fallback resolver: fetches active term(s) and published offerings to derive courses. */
  getPublishedOfferingCourses: async () => {
    try {
      const [termsRes, offeringsRes] = await Promise.all([
        api.get('/terms'),
        api.get('/offerings', { params: { status: 'published' } }),
      ]);
      const terms = Array.isArray(termsRes?.data?.data) ? termsRes.data.data : (Array.isArray(termsRes?.data) ? termsRes.data : []);
      const offerings = Array.isArray(offeringsRes?.data?.data) ? offeringsRes.data.data : (Array.isArray(offeringsRes?.data) ? offeringsRes.data : []);

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const activeTerms = terms.filter((t) => {
        const isStatusActive = String(t.status).toUpperCase() === 'ACTIVE';
        let isDateActive = false;
        if (t.termStart && t.termEnd) {
          const start = new Date(t.termStart);
          start.setHours(0, 0, 0, 0);
          const end = new Date(t.termEnd);
          end.setHours(23, 59, 59, 999);
          isDateActive = today >= start && today <= end;
        }
        return isStatusActive || isDateActive;
      });

      const targetTerms = activeTerms.length > 0 ? activeTerms : (terms.length > 0 ? [terms[0]] : []);
      const activeTermIds = new Set(targetTerms.map((t) => String(t._id)));
      const activeTermNames = new Set(targetTerms.map((t) => String(t.name || '').trim().toLowerCase()));

      const seen = new Set();
      const result = [];

      for (const off of offerings) {
        if (off.publicationStatus && off.publicationStatus !== 'published') continue;
        const termId = String(off.term?._id || off.term || '');
        const termName = String(off.term?.name || '').trim().toLowerCase();
        if (!activeTermIds.has(termId) && !activeTermNames.has(termName)) continue;

        const courseObj = off.course || {};
        const code = courseObj.courseCode || off.courseCode;
        if (!code) continue;
        const norm = code.trim().toUpperCase();
        if (!seen.has(norm)) {
          seen.add(norm);
          result.push({
            _id: courseObj._id || off._id,
            courseCode: code.trim(),
            courseName: courseObj.courseName || off.courseName || '',
          });
        }
      }
      return result;
    } catch {
      return [];
    }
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

  /**
   * Req. 122: everything the Pending Work page needs. The student list is required; every other source can
   * fail on its own, so the page still shows what loaded and names what did not (`failed`).
   */
  getPendingWork: async () => {
    const list = (res) => {
      const payload = res?.data?.data ?? res?.data;
      return Array.isArray(payload) ? payload : (Array.isArray(payload?.items) ? payload.items : []);
    };
    const students = await coordinatorService.getStudents();
    const sources = [
      ['slot change requests', () => api.get('/slot-changes/advising-requests')],
      ['extra hours requests', () => api.get('/extra-hours')],
      ['course removal requests', () => api.get('/mandatory-courses/requests')],
      ['exit exam requests', () => api.get('/exit-exams')],
      ['graduation plans', () => api.get('/graduation/submitted', { params: { status: 'SUBMITTED', limit: 100 } })],
    ];
    const results = await Promise.allSettled(sources.map(([, load]) => load()));
    const failed = [];
    const [slotChanges, extraHours, removals, exitExams, plans] = results.map((result, index) => {
      if (result.status === 'fulfilled') return result.value;
      failed.push(sources[index][0]);
      return null;
    });
    return {
      students,
      slotChanges: list(slotChanges),
      extraHours: list(extraHours),
      removals: list(removals),
      exitExams: list(exitExams),
      plans: Array.isArray(plans?.data?.data?.items) ? plans.data.data.items : [],
      failed,
    };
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