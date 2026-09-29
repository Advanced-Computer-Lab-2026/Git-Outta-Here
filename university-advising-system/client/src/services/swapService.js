import api from './api';

export const swapService = {
  createSwapRequest: async (data) => (await api.post('/swaps', data)).data,
  getPendingSwaps: async () => (await api.get('/swaps/pending')).data,
};
