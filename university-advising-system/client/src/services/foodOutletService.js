import api from './api';

export const foodOutletService = {
  getAllAdmin: () => api.get('/food-orders/outlets/all'),
  create: (payload) => api.post('/food-orders/outlets', payload),
  update: (id, payload) => api.patch(`/food-orders/outlets/${id}`, payload),
  delete: (id) => api.delete(`/food-orders/outlets/${id}`),
};