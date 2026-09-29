import api from './api';

export const scheduleService = {
  getMySchedule: async (termId) => (await api.get(`/schedules/my?termId=${termId}`)).data,
  generateSchedule: async (data) => (await api.post('/schedules/generate', data)).data,
};
