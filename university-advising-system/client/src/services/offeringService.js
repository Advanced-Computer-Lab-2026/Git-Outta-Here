import api from './api';

export const offeringService = {
  getByTerm: async (termId) => (await api.get(`/offerings?termId=${termId}`)).data,
  getSlots: async (offeringId) => (await api.get(`/offerings/${offeringId}/slots`)).data,
};
