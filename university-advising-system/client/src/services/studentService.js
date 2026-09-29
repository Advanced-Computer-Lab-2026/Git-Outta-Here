import api from './api';

export const studentService = {
  getProfile: async () => (await api.get('/students/profile')).data,
  getTranscript: async () => (await api.get('/students/transcript')).data,
  getAdviseeList: async (advisorId) => (await api.get(`/students/advisees/${advisorId}`)).data,
};
