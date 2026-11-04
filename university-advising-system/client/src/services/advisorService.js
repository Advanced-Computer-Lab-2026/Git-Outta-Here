import api from './api';

export const advisorService = {
  getDashboard: async () => (await api.get('/advisors/dashboard')).data,
  getAdvisees: async () => (await api.get('/advisors/advisees')).data,
  // Slot-change requests from the advisor's assigned advising students.
  getSlotChangeRequests: async (params = {}) =>
    (await api.get('/slot-changes/advising-requests', { params })).data,
};
