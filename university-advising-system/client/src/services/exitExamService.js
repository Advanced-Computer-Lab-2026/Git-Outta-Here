import api from './api';

export const exitExamService = {
  register: async (data) => (await api.post('/exit-exams/register', data)).data,
  getStatus: async () => (await api.get('/exit-exams/status')).data,
};
