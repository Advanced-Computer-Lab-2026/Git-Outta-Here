import api from './api';

export const graduationService = {
  getPlan: async () => (await api.get('/graduation/plan')).data,
  submitPlan: async (plan) => (await api.post('/graduation/plan', plan)).data,
};
