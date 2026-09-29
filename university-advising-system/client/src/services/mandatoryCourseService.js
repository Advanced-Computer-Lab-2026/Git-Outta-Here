import api from './api';

export const mandatoryCourseService = {
  requestRemoval: async (data) => (await api.post('/mandatory-courses/removal-request', data)).data,
};
