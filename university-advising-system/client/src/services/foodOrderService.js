import api from './api';

export const foodOrderService = {
  getActiveOutlets: () => api.get('/food-orders/outlets'),
  createOrder: (payload) => api.post('/food-orders', payload),
  createCheckoutSession: (orderId, payload = {}) =>
    api.post(`/food-orders/${orderId}/checkout`, payload),
  confirmCheckoutSession: (sessionId) =>
    api.get(`/food-orders/checkout/${encodeURIComponent(sessionId)}/confirm`),
  getOutletMenu: (outletId) => api.get(`/food-orders/outlets/${outletId}/menu`),
};