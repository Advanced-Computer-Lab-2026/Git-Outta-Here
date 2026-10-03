import api from './api';

export const notificationService = {
  // baseURL in api.js already includes '/api', so we use relative paths here
  getAll: async () => (await api.get('/notifications')).data,
  markAsRead: async (id) => (await api.patch(`/notifications/${id}/read`)).data,
  markAllAsRead: async () => (await api.post('/notifications/read-all')).data,
};
