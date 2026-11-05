import api from './api';

export const advisorService = {
  getDashboard: async () => (await api.get('/advisors/dashboard')).data,
  getAdvisees: async () => (await api.get('/advisors/advisees')).data,
  // Slot-change requests from the advisor's assigned advising students.
  // Unwraps the { success, message, data } envelope like the coordinator service.
  getSlotChangeRequests: async (params = {}) => {
    const { data } = await api.get('/slot-changes/advising-requests', { params });
    return Array.isArray(data?.data) ? data.data : [];
  },
};
