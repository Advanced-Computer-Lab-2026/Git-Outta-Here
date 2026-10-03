import api from './api';

export const profileService = {
  // Returns the envelope { success, message, data: { user } }.
  getMyProfile: async () => (await api.get('/profile/me')).data,
};