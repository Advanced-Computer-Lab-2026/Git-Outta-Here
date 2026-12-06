// Requirements: 149–155 — office hours and meetings API

import api from './api';

const data = async (request) => {
  const response = await request;
  return response.data?.data ?? response.data;
};

export const meetingService = {
  getMySlots: () => data(api.get('/meetings/slots/mine')),
  publish: (form) => data(api.post('/meetings/slots', form)),
  updateSlot: (slotId, form) => data(api.patch(`/meetings/slots/${slotId}`, form)),
  withdrawSlot: (slotId) => data(api.delete(`/meetings/slots/${slotId}`)),
  getAvailableSlots: () => data(api.get('/meetings/slots/available')),
  book: (slotId, mode, reason) => data(api.post('/meetings', { slotId, mode, reason })),
  list: (scope = 'mine') => data(api.get('/meetings', { params: { scope } })),
  getOne: (meetingId) => data(api.get(`/meetings/${meetingId}`)),
  getFollowUps: () => data(api.get('/meetings/follow-ups')),
  cancel: (meetingId, reason) => data(api.post(`/meetings/${meetingId}/cancel`, { reason })),
  getRescheduleSlots: (meetingId) => data(api.get(`/meetings/${meetingId}/reschedule-slots`)),
  requestChange: (meetingId, change) => data(api.post(`/meetings/${meetingId}/change-requests`, change)),
  decideChange: (meetingId, decision, location) => data(api.post(`/meetings/${meetingId}/change-requests/decision`, { decision, location })),
  withdrawChange: (meetingId) => data(api.delete(`/meetings/${meetingId}/change-requests`)),
  saveRecord: (meetingId, record) => data(api.put(`/meetings/${meetingId}/record`, record)),
  getReminderPreferences: () => data(api.get('/meetings/reminder-preferences')),
  saveReminderPreferences: (minutes) => data(api.put('/meetings/reminder-preferences', { minutes })),
  downloadCalendarFile: (meetingId) => api.get(`/meetings/${meetingId}/calendar.ics`, { responseType: 'blob' }),
};
