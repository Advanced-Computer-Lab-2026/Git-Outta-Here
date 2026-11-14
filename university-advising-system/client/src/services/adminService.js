import api from './api';

// Admin dashboard service – unwraps the { success, data } response
// envelope so callers receive bare arrays / objects directly.

export const adminService = {
  /** All students, each with studentType ('NORMAL' | 'ADVISING'). */
  getStudents: async () => {
    const { data } = await api.get('/students');
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** Courses, each with type ('CORE' | 'ELECTIVE' | 'HUMANITIES'). */
  getCourses: async ({ includeInactive = false } = {}) => {
    const { data } = await api.get('/courses', {
      params: includeInactive ? { includeInactive: true } : undefined,
    });
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** All academic terms. */
  getTerms: async () => {
    const { data } = await api.get('/terms');
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** All course offerings, each with status ('PUBLISHED' | 'DRAFT'). */
  getCourseOfferings: async (termId = null) => {
    const url = termId ? `/offerings?termId=${termId}` : '/offerings';
    const { data } = await api.get(url);
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** The currently active academic term, or null if none exists. */
  getCurrentTerm: async () => {
    const { data } = await api.get('/terms');
    const terms = Array.isArray(data?.data) ? data.data : [];
    // Pick the first term whose status is 'ACTIVE'; fall back to first term or null.
    return terms.find((t) => String(t.status).toUpperCase() === 'ACTIVE') ?? terms[0] ?? null;
  },
};

export default adminService;
