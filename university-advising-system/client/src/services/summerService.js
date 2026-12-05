// Requirements: 129–138 — Summer term API

import api from './api';

const data = async (request) => {
  const response = await request;
  return response.data?.data ?? response.data;
};

export const summerService = {
  getCurrentTerm: () => data(api.get('/summer/terms/current')),
  getResults: (termId) => data(api.get(`/summer/terms/${termId}/results`)),
  finalizeOfferings: (termId) => data(api.post(`/summer/terms/${termId}/finalize`)),
  getBallot: () => data(api.get('/summer/voting')),
  castVote: (courseIds) => data(api.put('/summer/voting', { courseIds })),
  getOverview: () => data(api.get('/summer/courses')),
  register: (offeringId, { waitlist = false } = {}) => data(api.post('/summer/registrations', { offeringId, waitlist })),
  withdraw: (registrationId) => data(api.delete(`/summer/registrations/${registrationId}`)),
  getPayments: () => data(api.get('/summer/payments')),
  payWithWallet: (registrationId) => data(api.post(`/summer/registrations/${registrationId}/pay`)),
  createCheckout: (registrationId) => data(api.post(`/summer/registrations/${registrationId}/checkout`)),
  confirmCheckout: (sessionId) => data(api.get(`/summer/checkout/${encodeURIComponent(sessionId)}/confirm`)),
  requestCourse: (offeringId, reason) => data(api.post('/summer/requests', { offeringId, reason })),
  advisorDecision: (requestId, decision, note) => data(api.put(`/summer/requests/${requestId}/advisor-decision`, { decision, note })),
  getSchedules: () => data(api.get('/summer/schedules')),
  finalizeSchedule: (studentId) => data(api.post(`/summer/schedules/${studentId}/finalize`)),
};

export const errorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
