import api from './api';

export const advisorService = {
  getDashboard: async () => (await api.get('/advisors/dashboard')).data,
  getAdvisees: async () => (await api.get('/advisors/advisees')).data,
};
