import api from './api';

export const paymentService = {
  initiatePayment: async (data) => (await api.post('/payments/charge', data)).data,
  verifyPayment: async (paymentId) => (await api.get(`/payments/verify/${paymentId}`)).data,
};
