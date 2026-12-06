import api from './api';

export const graduationService = {

  // Req. 110 / 111 / 112: submitted plans with status counts, paging, filters and search.
  //   params: { q, status, advisorId, from, to, page, limit }
  // Advisors get the plans they submitted; Coordinators get every submitted plan. Drafts are never included.
  getSubmittedPlans: async (params = {}, signal) => {
    const { data } = await api.get('/graduation/submitted', { params, signal });
    return data?.data;
  },

  // Req. 113: the Coordinator accepts or rejects a submitted plan. A response note is required.
  //   decision: 'ACCEPTED' | 'REJECTED'. A rejection returns the plan to its Advisor as a private draft.
  decidePlan: async (id, { decision, note }) => {
    const { data } = await api.put(`/graduation/${id}/decision`, { decision, note });
    return data?.data;
  },

  // Req. 114: the signed-in student's accepted plan, or null until the Coordinator accepts one
  getMyPlan: async (signal) => {
    const { data } = await api.get('/graduation/my-plan', { signal });
    return data?.data || null;
  },

  // Req. 115: the exit-exam requests submitted for the signed-in student, newest first
  getMyExitExamRequests: async (signal) => {
    const { data } = await api.get('/exit-exams/mine', { signal });
    return data?.data || [];
  },

  // Coordinator only: every rejection as a read-only record of the plan as it was rejected (the plan itself is the
  // Advisor's private draft again). Records look like plans, with isDecisionRecord: true and an id "<planId>-r<n>".
  getRejectedRecords: async (signal) => {
    const { data } = await api.get('/graduation/rejected', { signal });
    return data?.data;
  },
  getRejectedRecord: async (id, signal) => {
    const { data } = await api.get(`/graduation/rejected/${id}`, { signal });
    return data?.data;
  },

  // The offerings a plan may use in each term (Advisor): published, plus a Summer term's voting list
  getPlannableOfferings: async () => {
    const { data } = await api.get('/graduation/plannable-offerings');
    return data?.data || [];
  },

  // One plan with its courses (Advisor: own plans; Coordinator: submitted plans)
  getPlanById: async (id, signal) => {
    const { data } = await api.get(`/graduation/${id}`, { signal });
    return data?.data;
  }
};
