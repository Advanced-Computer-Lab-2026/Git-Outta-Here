import api from './api';

export const authService = {
  login: async (email, password) => (await api.post('/auth/login', { email, password })).data,
  getCurrentUser: async () => (await api.get('/auth/me')).data,
  forgotPassword: async (email) => (await api.post('/auth/forgot-password', { email })).data,
  resetPassword: async (token, password) => (await api.post('/auth/reset-password', { token, password })).data,
};
