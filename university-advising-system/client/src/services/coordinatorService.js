import api from './api';

// Shared shape: every dashboard endpoint returns the response envelope
// { success, message, data }. These helpers unwrap `data` so callers get
// the array directly and don't have to remember the envelope shape.

export const coordinatorService = {
  /** All advisor profiles, each with its `user` populated (name + email). */
  getAdvisors: async () => {
    const { data } = await api.get('/advisors');
    return Array.isArray(data?.data) ? data.data : [];
  },

  /** All students, already joined with their user email and studentType. */
  getStudents: async () => {
    const { data } = await api.get('/students');
    return Array.isArray(data?.data) ? data.data : [];
  },
};

export default coordinatorService;