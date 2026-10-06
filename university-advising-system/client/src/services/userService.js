import api from './api';

export const userService = {
  getAllUsers: async () => {
    const response = await api.get('/users');
    return response.data.data;
  },
  updateUserStatus: async (id, status) => {
    const response = await api.put('/users/status', { id, status });
    return response.data.data;
  }
};
