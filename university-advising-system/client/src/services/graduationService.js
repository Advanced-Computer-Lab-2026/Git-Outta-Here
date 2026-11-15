import api from './api';

export const graduationService = {
  getPlan: async () => (await api.get('/graduation/plan')).data,
  submitPlan: async (plan) => (await api.post('/graduation/plan', plan)).data,

  // Req. 110 / 111 / 112: submitted plans with status counts, paging, filters and search.
  //   params: { q, status, advisorId, from, to, page, limit }
  // Advisors get the plans they submitted; Coordinators get every submitted plan. Drafts are never included.
  getSubmittedPlans: async (params = {}, signal) => {
    const { data } = await api.get('/graduation/submitted', { params, signal });
    return data?.data;
  },

  // One plan with its courses (Advisor: own plans; Coordinator: submitted plans)
  getPlanById: async (id, signal) => {
    const { data } = await api.get(`/graduation/${id}`, { signal });
    return data?.data;
  }
};
