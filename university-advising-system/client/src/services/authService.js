import api from './api';

export const authService = {
  // Returns the full response envelope: { success, data: { token, user }, message }
  login: async (email, password) =>
    (await api.post('/auth/login', { email, password })).data,

  // Returns: { success, data: { user }, message }
  getCurrentUser: async () => (await api.get('/auth/me')).data,

  forgotPassword: async (email) =>
    (await api.post('/auth/forgot-password', { email })).data,

  resetPassword: async (email, token, newPassword) =>
    (await api.post('/auth/reset-password', { email, token, newPassword })).data,

  setupPassword: async (email, token, newPassword) =>
    (await api.post('/auth/setup-password', { email, token, newPassword })).data,

  logout: async () => (await api.post('/auth/logout')).data,
};