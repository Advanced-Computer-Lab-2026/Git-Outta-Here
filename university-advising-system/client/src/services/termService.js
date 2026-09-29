import api from './api';

export const termService = {
  getAll: async () => (await api.get('/terms')).data,
  getActive: async () => (await api.get('/terms/active')).data,
};
