import api from './api';

export const slotChangeService = {
  requestChange: async (data) => (await api.post('/slot-changes', data)).data,
  getAll: async () => (await api.get('/slot-changes')).data,
};
