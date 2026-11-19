import api from './api';

export const mandatoryCourseService = {
  requestRemoval: async (data) =>
    (await api.post('/mandatory-courses/removal-request', data)).data,

  // Coordinator: list/search/filter mandatory-course removal requests
  getMandatoryRemovalRequests: async (params = {}) => {
    const { data } = await api.get('/mandatory-courses/requests', { params });
    const payload = data?.data;
    if (Array.isArray(payload)) return { items: payload, total: payload.length };
    if (payload?.items) return payload;
    return { items: [], total: 0 };
  },

  // Coordinator: single request detail
  getMandatoryRemovalRequest: async (id) =>
    (await api.get(`/mandatory-courses/requests/${id}`)).data?.data,

  // Coordinator: approve/reject with note
  respondToMandatoryRemoval: async (id, payload) =>
    (await api.patch(`/mandatory-courses/requests/${id}/respond`, payload)).data?.data,

  // Advisor dropdown for the filter
  getAdvisors: async () => {
    const { data } = await api.get('/advisors');
    return Array.isArray(data?.data) ? data.data : [];
  },
};