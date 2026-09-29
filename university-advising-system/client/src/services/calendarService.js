import api from './api';

export const calendarService = {
  exportIcs: async (termId) => (await api.get(`/calendar/export?termId=${termId}`, { responseType: 'blob' })).data,
};
