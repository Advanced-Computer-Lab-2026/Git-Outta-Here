import api from './api';

export const offeringService = {
  getAll: async (params = {}) => {
    const { data } = await api.get('/offerings', { params });
    return data?.data !== undefined ? data.data : data;
  },
  getByTerm: async (termId, params = {}) => {
    const { data } = await api.get(`/offerings?termId=${termId}`, { params });
    return data?.data !== undefined ? data.data : data;
  },
  getSlots: async (offeringId) => {
    const { data } = await api.get(`/offerings/${offeringId}/slots`);
    return data?.data !== undefined ? data.data : data;
  },
  getById: async (id) => {
    const { data } = await api.get(`/offerings/${id}`);
    return data?.data !== undefined ? data.data : data;
  },
  create: async (data) => (await api.post('/offerings', data)).data,
  update: async (id, data) => (await api.put(`/offerings/${id}`, data)).data,
  delete: async (id) => (await api.delete(`/offerings/${id}`)).data,
  toggleStatus: async (id, status) => {
    try {
      return (await api.patch(`/offerings/${id}/publish`, { status })).data;
    } catch {
      return (await api.patch(`/offerings/${id}/publication`, { status })).data;
    }
  },
  createSlot: async (offeringId, slotData) => (await api.post(`/offerings/${offeringId}/slots`, slotData)).data,
  updateSlot: async (offeringId, slotId, slotData) => (await api.put(`/offerings/${offeringId}/slots/${slotId}`, slotData)).data,
  deleteSlot: async (offeringId, slotId) => (await api.delete(`/offerings/${offeringId}/slots/${slotId}`)).data,
  duplicate: async (data) => (await api.post('/offerings/duplicate', data)).data,
};
