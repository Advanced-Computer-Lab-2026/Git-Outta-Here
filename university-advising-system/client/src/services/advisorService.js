// Requirements 70-82, 123: Advisor & Coordinator Advising Schedule Services
// Provides frontend API communication with backend advising draft schedule endpoints
import api from './api';

export const advisorService = {
  getDashboard: async () => (await api.get('/advisors/dashboard')).data,
  // Req. 50: every advising student, with the assigned advisor, workflow status, blocking step and last update.
  // Req. 53: one advising student's profile (any advisor may open any advising student).
  getAdvisingStudentProfile: async (studentId) =>
    (await api.get(`/advisors/students/${encodeURIComponent(studentId)}/profile`)).data?.data,
  getAdvisingStudents: async () => (await api.get('/advisors/advising-students')).data?.data || [],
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

  getCourses: async (params = {}) => {
    const { data } = await api.get('/courses', { params });
    return Array.isArray(data?.data) ? data.data : (data || []);
  },

  /** Every published course offering of every term, without slot conflicts (for the graduation plan builder). */
  getPublishedOfferings: async () => {
    const { data } = await api.get('/offerings', { params: { status: 'published', skipConflicts: 'true' } });
    return Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
  },

  /** Courses with published offerings in the current or active term (for slot change request filter). */
  getSlotChangeCourses: async () => {
    try {
      const { data } = await api.get('/courses', { params: { publishedInActiveTerm: 'true' } });
      const courses = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
      if (courses.length > 0) return courses;
    } catch {
      // Fall back to client-side extraction from published offerings in active term
    }
    return advisorService.getPublishedOfferingCourses();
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

  // Graduation Plans (Req 103-107)
  getGraduationPlans: async (params = {}) => {
    const { data } = await api.get('/graduation', { params });
    return Array.isArray(data?.data) ? data.data : (data || []);
  },
  createGraduationPlan: async (payload) => (await api.post('/graduation', payload)).data,
  updateGraduationPlan: async (id, payload) => (await api.put(`/graduation/${id}`, payload)).data,
  deleteGraduationPlan: async (id) => (await api.delete(`/graduation/${id}`)).data,
  submitGraduationPlan: async (id) => (await api.post(`/graduation/${id}/submit`)).data,

  /** Completed and current (in-progress) courses of a student, for the graduation plan builder. */
  getStudentCourseHistory: async (studentId) => {
    const { data } = await api.get(`/advisors/academic-history/${studentId}`);
    const body = data?.data || {};
    return {
      completedCourses: Array.isArray(body.completedCourses) ? body.completedCourses : [],
      currentCourses: Array.isArray(body.currentCourses) ? body.currentCourses : [],
    };
  },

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
  // Requirement 69: Coordinator removes a mandatory course directly ({ courseId, note? })
  removeMandatoryCourseDirectly: async (studentId, payload) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/remove-mandatory-course`, payload)).data,
  // Requirements 63, 69: Put a removed course back on the mandatory list ({ courseId })
  restoreMandatoryCourse: async (studentId, payload) =>
    (await api.post(`/advisors/students/${encodeURIComponent(studentId)}/restore-mandatory-course`, payload)).data,
  // Advising student profile (same payload as GET /students/:id); the route advisors may use
  getAdvisingStudentProfile: async (studentId) =>
    (await api.get(`/advisors/students/${encodeURIComponent(studentId)}/profile`)).data?.data,
  // Requirements 59, 60: Bachelor-project eligibility with reasons ({ eligible, reasons })
  getBachelorEligibility: async (studentId) =>
    (await api.get(`/advisors/students/${encodeURIComponent(studentId)}/bachelor-eligibility`)).data,
  // Requirement 60: Save the draft's bachelor decision ({ term, takeProject, projectTerm })
  saveBachelorDecision: async (studentId, payload) =>
    (await api.put(`/advisors/students/${encodeURIComponent(studentId)}/draft/bachelor-decision`, payload)).data,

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
  // options.withOfferings=false skips the term's offerings and slots (offeringsByCourse) in the response
  getDraftSchedule: async (studentId, term, { withOfferings = true } = {}) =>
    (await api.get(`/advisors/students/${encodeURIComponent(studentId)}/draft`, {
      params: { ...(term ? { term } : {}), ...(withOfferings ? {} : { offerings: 'false' }) },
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

  // Clear all slots of the draft at once (releases every seat)
  clearAssignedSlots: async (studentId, term) =>
    (await api.delete(`/advisors/students/${encodeURIComponent(studentId)}/draft/all-slots`, {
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
  
  getOrderHistory: async (params = {}) => {
    const { data } = await api.get('/food-orders/history', { params });
    return data?.data || { items: [], total: 0, page: 1, pageSize: 20, totalPages: 1 };
  },

  // getActiveOrder: async () => {
  //   const { data } = await api.get('/food-orders/active');
  //   return data?.data?.activeOrder || null;
  // },

  getOrder: async (orderId) => {
    const { data } = await api.get(`/food-orders/${encodeURIComponent(orderId)}`);
    return data?.data || null;
  },  

  cancelOrder: async (orderId, payload = {}) => {
    const { data } = await api.post(
      `/food-orders/${encodeURIComponent(orderId)}/cancel`,
      payload,
    );
    return data?.data || null;
  },
};


export default advisorService;
